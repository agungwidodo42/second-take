// Second Take — local server.
// Streams breathing / pulse from the Presage SmartSpectra Node SDK to the
// browser over Server-Sent Events. Without an API key (or with ?sim=1 in the
// page URL) it streams a clearly labeled simulation instead, so the UI can
// be rehearsed anywhere. Simulation never replaces live proof.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('./public/', import.meta.url));
const PORT = Number(process.env.PORT || 4173);
const apiKey = (process.env.SMARTSPECTRA_API_KEY || '').trim();
const hasKey = apiKey.length > 0 && apiKey !== 'ISI_API_KEY_DISINI';

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };

// ---------- shared state ----------
let latest = { breathing: null, pulse: null, hint: '', mode: hasKey ? 'live' : 'simulation' };
const clients = new Set();

function broadcast(event, data) {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of clients) res.write(payload);
}

// ---------- simulation ----------
// A repeating 45s arc: calm -> rushed -> recovery, so a rehearsal visibly
// triggers the slow-down and breathing-pause behaviour.
const simStart = Date.now();
function simSample() {
  const t = ((Date.now() - simStart) / 1000) % 45;
  let breathing, pulse, phase;
  if (t < 15) { phase = 'calm'; breathing = 12; pulse = 72; }
  else if (t < 22) { phase = 'rising'; const k = (t - 15) / 7; breathing = 12 + 11 * k; pulse = 72 + 26 * k; }
  else if (t < 32) { phase = 'rushed'; breathing = 23; pulse = 98; }
  else if (t < 40) { phase = 'recovering'; const k = (t - 32) / 8; breathing = 23 - 10 * k; pulse = 98 - 24 * k; }
  else { phase = 'calm'; breathing = 12.5; pulse = 73; }
  const wobble = Math.sin(Date.now() / 900) * 0.6;
  return {
    breathing: +(breathing + wobble).toFixed(1),
    pulse: +(pulse + wobble * 2).toFixed(1),
    hint: `Simulation phase: ${phase}`,
    mode: 'simulation',
    ts: Date.now(),
  };
}
setInterval(() => {
  if ([...clients].some((c) => c.sim)) {
    const s = simSample();
    for (const res of clients) if (res.sim) res.write(`event: metrics\ndata: ${JSON.stringify(s)}\n\n`);
  }
}, 1000);

// ---------- live SmartSpectra ----------
let sdk = null;
let sdkStarting = null;
function lastValue(list) {
  if (!Array.isArray(list) || list.length === 0) return null;
  const item = list[list.length - 1];
  if (typeof item === 'number') return item;
  return item?.value ?? item?.rate ?? item?.bpm ?? null;
}
async function startSdk() {
  if (sdk || sdkStarting) return sdkStarting;
  sdkStarting = (async () => {
    const { SmartSpectraSDK, CameraSelection, breathingMetrics, cardioMetrics, decodeMetrics } =
      await import('@smartspectra/node-sdk');
    sdk = new SmartSpectraSDK({ apiKey, requestedMetrics: [...breathingMetrics, ...cardioMetrics] });
    sdk.on('validationStatus', (code, _ts, hint) => {
      latest.hint = hint || '';
      broadcast('status', { hint: latest.hint, mode: 'live' });
    });
    sdk.on('processingStatus', (status) => broadcast('status', { processing: status, mode: 'live' }));
    sdk.on('error', (code, message, retryable) => {
      console.error('SmartSpectra error:', code, message, 'retryable=', retryable);
      broadcast('status', { error: `${code}: ${message}`, mode: 'live' });
    });
    sdk.on('metrics', (buf) => {
      const metrics = decodeMetrics(buf);
      const breathing = lastValue(metrics.breathing?.rate);
      const pulse = lastValue(metrics.cardio?.pulseRate);
      if (breathing !== null) latest.breathing = +Number(breathing).toFixed(1);
      if (pulse !== null) latest.pulse = +Number(pulse).toFixed(1);
      latest.mode = 'live';
      const sample = { ...latest, ts: Date.now() };
      for (const res of clients) if (!res.sim) res.write(`event: metrics\ndata: ${JSON.stringify(sample)}\n\n`);
    });
    const cameras = SmartSpectraSDK.availableCameras();
    console.log('Cameras detected:', cameras.length);
    if (cameras.length > 0) sdk.useCamera(CameraSelection.byId(cameras[0].id), { width: 1280, height: 720 });
    else sdk.useCamera(CameraSelection.default);
    sdk.start();
    console.log('SmartSpectra live measurement started.');
  })().catch((err) => {
    console.error('Could not start SmartSpectra SDK:', err.message);
    broadcast('status', { error: `SDK start failed: ${err.message}`, mode: 'live' });
    sdk = null; sdkStarting = null;
  });
  return sdkStarting;
}

// ---------- HTTP ----------
const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);

  if (url.pathname === '/api/status') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ hasKey, mode: hasKey ? 'live' : 'simulation', latest }));
    return;
  }

  if (url.pathname === '/events') {
    const sim = url.searchParams.get('sim') === '1' || !hasKey;
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    res.sim = sim;
    clients.add(res);
    res.write(`event: status\ndata: ${JSON.stringify({ mode: sim ? 'simulation' : 'live', hasKey, hint: sim ? 'Simulation mode — no camera signal' : 'Starting camera…' })}\n\n`);
    if (sim) res.write(`event: metrics\ndata: ${JSON.stringify(simSample())}\n\n`);
    else startSdk();
    const keepAlive = setInterval(() => res.write(': ping\n\n'), 20000);
    req.on('close', () => { clearInterval(keepAlive); clients.delete(res); });
    return;
  }

  const path = url.pathname === '/' ? '/index.html' : url.pathname;
  const file = normalize(join(root, path));
  if (!file.startsWith(root)) { res.writeHead(403); res.end('Forbidden'); return; }
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not found');
  }
});

server.listen(PORT, () => {
  console.log(`Second Take running at http://localhost:${PORT}`);
  console.log(hasKey ? 'Mode: LIVE SmartSpectra (API key found in .env)' : 'Mode: SIMULATION (no API key — add one to .env for live camera signals)');
  console.log('Rehearsal with simulated signals: http://localhost:' + PORT + '/?sim=1');
});

process.on('SIGINT', async () => {
  try { if (sdk) { await sdk.stopAsync(); await sdk.destroy(); } } catch { /* already stopped */ }
  process.exit(0);
});

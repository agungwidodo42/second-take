// Simulation-mode end-to-end test. Requires playwright-core + a Chromium
// binary (CHROMIUM_PATH). Run: node tests/e2e.mjs
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const server = spawn('node', ['server.mjs'], { cwd: root, env: { ...process.env, PORT: '4179' } });
await new Promise(r => setTimeout(r, 1200));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 950 } });
const errors = [];
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', e => errors.push(e.message));
const results = [];
const check = (name, ok) => { results.push(`${ok ? 'PASS' : 'FAIL'} ${name}`); if (!ok) process.exitCode = 1; };

await page.goto('http://localhost:4179/?sim=1&fast=1', { waitUntil: 'networkidle' });
check('title', (await page.title()).includes('Second Take'));
check('consent visible first', await page.isVisible('#consent'));
check('start practise disabled before consent', await page.isDisabled('#consentBtn'));
await page.check('#consentCheck');
await page.click('#consentBtn');
await page.waitForTimeout(1500);
check('simulation badge labelled', (await page.textContent('#modeBadge')).includes('SIMULATION MODE'));
check('breathing value streaming', /\d/.test(await page.textContent('#breathingVal')));
check('pulse value streaming', /\d/.test(await page.textContent('#pulseVal')));

await page.fill('#script', 'Welcome everyone and thank you for joining today. This is the part where speakers usually rush. We slow down, breathe, and finish strong.');
await page.click('#calibrateBtn');
await page.waitForFunction(() => document.querySelector('#baselineInfo').textContent.includes('Baseline set'), null, { timeout: 8000 });
check('baseline calibrated', true);
check('start enabled after baseline', await page.isEnabled('#startBtn'));

await page.click('#startBtn');
await page.waitForTimeout(2500);
check('word highlighting advances', await page.locator('#prompter .w.done').count() > 2);
await page.screenshot({ path: new URL('./take-in-progress.png', import.meta.url).pathname });

// Wait for the simulated rushed phase to mark a segment / trigger pause,
// or finish the take manually after enough samples.
await page.waitForTimeout(6000);
await page.click('#endBtn');
await page.waitForSelector('#resultsCard:not(.hidden)', { timeout: 5000 });
check('take map rendered', (await page.textContent('#segments')).includes('Segment 1'));
check('take summary rendered', (await page.textContent('#takeSummary')).includes('simulation rehearsal'));
await page.screenshot({ path: new URL('./take-map.png', import.meta.url).pathname, fullPage: true });

// Second take -> comparison table
await page.click('#retakeBtn');
await page.waitForTimeout(2000);
await page.click('#endBtn');
await page.waitForFunction(() => document.querySelector('#comparison').textContent.includes('First take'), null, { timeout: 5000 });
check('first vs retake comparison', true);

check('zero console errors', errors.length === 0);
if (errors.length) console.log('Console errors:', errors);
console.log(results.join('\n'));
await browser.close();
server.kill();

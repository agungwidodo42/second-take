# Second Take — a teleprompter that listens to your breathing

**Second Take** is a speaking-practice teleprompter powered by the
[Presage SmartSpectra SDK](https://presagetech.com/smartspectra-sdk/).
Paste a script, calibrate your calm baseline, and read. While you speak, the
SDK measures your **breathing rate** and **pulse rate** from the camera. When
both climb well above *your own* baseline — the classic "I'm rushing" pattern —
the word highlight slows down. If the rush is sustained, Second Take inserts a
short breathing pause and marks that segment for a retake. At the end you get a
**take map**: every segment labelled STEADY or RETAKE with its average
breathing/pulse, plus a first-take vs retake comparison so you can see yourself
settle down across attempts.

Built for the Presage SmartSpectra SDK Challenge: Round Two
(Best Accessibility or Wellbeing Use).

## Why this, why now

Everyone who records video, presents, podcasts, or practises a second language
knows the feeling: halfway through a take you speed up, your breathing gets
shallow, and the delivery falls apart — but you only notice on playback.
Existing teleprompters scroll at a fixed speed and cannot tell. Second Take
closes the loop: the body signal *is* the control input, compared against a
personal baseline rather than any universal threshold, and the output is a
concrete artifact (which lines to retake) instead of a vitals dashboard.

## How it works

1. **Consent first.** A consent screen explains camera use and data handling
   before anything starts. No signal flows until the user agrees.
2. **Baseline calibration (12 s).** Sit comfortably and breathe normally.
   Breathing and pulse are averaged into a personal baseline.
3. **Adaptive teleprompter.** Words highlight at your chosen reading speed,
   multiplied by a pace factor derived from "pace pressure"
   (0.65 × breathing/baseline + 0.35 × pulse/baseline; breathing weighs more
   because pulse is a slower averaged signal).
   Pressure ≤ 1.12 → full speed · ≤ 1.30 → 0.8× · above → 0.62×.
4. **Breathing pause.** Sustained pressure above 1.30 for ~4 s triggers one
   guided breathing pause (max one per 12 s) and marks the segment rushed.
5. **Take map + comparison.** Per-segment averages, RETAKE recommendations,
   and first-vs-latest take comparison, stored in browser local storage.

Architecture: a zero-dependency Node server (`server.mjs`) runs the
SmartSpectra Node SDK, decodes breathing/cardio metrics, and streams them to
the browser over Server-Sent Events. The UI is a single static page
(`public/index.html`) — no build step.

## Simulation mode (clearly labelled)

With no API key configured, or with `?sim=1` in the URL, the server streams a
simulated 45-second calm → rushed → recovery arc so anyone can rehearse the
full flow without a camera. The page shows a large
**"SIMULATION MODE — rehearsal signals, not a live measurement"** badge, and
takes recorded in simulation are labelled as such. Simulation exists for
rehearsal and judging convenience; it never replaces live SmartSpectra proof.

## Camera consent & data handling

- **Consent:** explicit opt-in screen before the camera signal is used;
  closing the page or stopping the server ends measurement immediately.
- **What is captured:** breathing rate and pulse rate numbers derived by the
  SmartSpectra SDK from camera frames. Second Take records and stores **no
  video and no audio**.
- **Where processing happens:** camera frames are processed by the
  SmartSpectra SDK running locally on the user's computer via the Node
  server. The SDK may send usage telemetry to Presage under Presage's terms;
  this app adds no analytics, trackers, or third-party calls of its own.
- **Storage:** take summaries (segment text, average breathing/pulse, rushed
  flags) are kept only in the browser's local storage on the user's machine.
  Clearing browser site data deletes them. Nothing is uploaded anywhere.
- **Sharing/retention/deletion:** nothing is shared with third parties by
  this app; retention is entirely under the user's control as described above.
- **No medical claims:** Second Take is a speaking-practice aid. It makes no
  diagnosis or treatment claims and never compares the user with medical
  thresholds — only with their own calm baseline. No covert monitoring: the
  live/simulation state is always visible on screen.

## Setup

Requirements: Node.js 20+ (24 LTS recommended), a webcam, and a free Presage
API key from the [developer portal](https://physiology.presagetech.com/)
(no credit card required for the free tier).

### Windows (double-click)

1. `1-INSTALL.bat` — installs dependencies (the SDK's native packages can be
   a few hundred MB; that is expected).
2. `2-ISI-API-KEY.bat` — opens `.env` in Notepad; replace the placeholder
   with your API key and save. Never commit `.env` (it is git-ignored).
3. `3-JALANKAN.bat` — starts the server and opens http://localhost:4173

### Any platform (terminal)

```bash
npm install
cp .env.example .env   # then put your key in .env
npm start              # http://localhost:4173  (live camera signal)
npm run sim            # same, but open /?sim=1 for labelled simulation
```

Good signal tips: face the camera, light from the front, sit still during
calibration ("Hold still and record" is the SDK's happy hint).

## Live verification

The entrant verified the live path on Windows with a real API key and webcam
before building the UI: breathing and pulse samples streamed continuously
(49 breathing samples, last 12.4/min; 214 pulse samples, last 78.2 bpm in the
recorded test), with the SDK validation hint "Hold still and record." In a
later live run the app showed the LIVE badge, set a baseline, and produced a
nine-segment take map. The demo video linked from the DEV submission is the
record of the live mode, calibration, and take map in action.

## Project structure

```
server.mjs          Node server: SmartSpectra SDK + SSE + static files
public/index.html   Consent, calibration, teleprompter, take map (single page)
1-INSTALL.bat       Windows: install dependencies
2-ISI-API-KEY.bat   Windows: create/edit .env with your API key
3-JALANKAN.bat      Windows: start server + open browser
.env.example        API key placeholder (copy to .env)
```

## License

MIT

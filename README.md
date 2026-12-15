# Momentum

A local-first personal workout coach. Open the app, press **Start**, and let it run the session: countdown, tempo metronome, rest, transitions, and the next recommended targets.

This is not a social fitness app. It is a training instrument for one person. The phone holds a copy and works offline. Signing in with tssamuel.com syncs that copy both ways: the iPhone app and momentum.tssamuel.com can edit programs, ask Gemini, and change routines, and the newer change wins.

---

## What it does

- Runs a prescribed workout with a pre-set countdown, tempo-cued reps, rest timers, and exercise transitions.
- Plays Web Audio cues (start, tick, phase beep, warning, set complete) and optional haptics.
- Shows today’s sets and reps for each exercise on Home before you tap Start.
- Lets you log actual reps, skip a set, reduce the target mid-set, and rate difficulty / RIR / form.
- Recommends the next session’s targets from a simple rep-range progression (hold, add a rep, or increase difficulty and reset toward the bottom of the range).
- Stores programs, sessions, personal records, and settings in IndexedDB via Dexie. Works fully offline after the first load.
- Keeps more than one program. A routine decides what is next: rotation, set weekdays, a shifting pattern, or a number of days per week. Home can start a different one.
- Times isometric holds (planks, hangs) with a countdown, including a short switch between sides.
- Runs loaded exercises two ways: tempo for accessories, or an open set where you log the reps and the rest timer follows.
- Includes a gym library (squat, bench, curl, and the rest) and ready-made Full Body, Push, Pull, and Legs programs.
- Shows a weekly streak, a 12-week calendar, volume, and how this session compared with the last one.
- Settings → Sample history draws a log from 15 Oct 2026 through 14 Dec 2026 on this device, using the current routine. Saved workouts, sync, backups, and Coach stay on the real log.
- Exports and imports a JSON backup from Settings.
- Exports a plain-text training log from Settings for pasting into ChatGPT or another model.
- Resumes an incomplete workout if you leave mid-session.
- Syncs each change with tssamuel.com after you sign in. A newer edit from the website or another phone replaces the older one. Settings can still replace either side outright.
- Reminds you on the iPhone at the time set on each routine. The website edits that time. A desktop browser does not ring after the tab closes.



### Screens


| Route    | Purpose                                                                        |
| -------- | ------------------------------------------------------------------------------ |
| Home     | Today’s routines, program picker, week streak, last session                    |
| Workout  | Full-screen runner (countdown, tempo or timed hold, rest, transition)          |
| Review   | Post-workout summary, set deltas, and apply-progression prompt                 |
| History  | Past sessions grouped by month, and per-session detail                         |
| Progress | Weekly volume, last-session comparison, trends, and personal records           |
| Program  | Several programs: order, duplicate, per-exercise steppers, and the gym library |
| Coach    | Draft a program, edit one exercise, or read recent sessions                    |
| Schedule | Routines: rotation, weekdays, shift, days per week, reminder time              |
| Settings | Account and sync, weekly goal, sound, appearance, sample history, JSON backup, AI training log |


---



## Default program

**Minimalist Strength** seeds on first launch:

1. L-Sit Chin-Up — 2×6–10, tempo 3-0-1-0, rest 150s
2. Pull-Up — 1×6–12, tempo 3-0-1-0, rest 150s
3. Weighted / Difficult Push-Up — 2×6–12, tempo 3-0-1-0, rest 120s
4. Pistol Squat — 2×5–8 per leg, tempo 3-1-1-0, rest 150s (right then left)

Tempo is written `eccentric-bottom-concentric-top` in seconds: **lower, pause at the bottom, lift, pause at the top**. Chin-up `3-0-1-0` is 3 seconds down, no pause, 1 second up, no hold at the top.

**Min / max** is the training range, not today’s count. The first session targets the midpoint (chin-up 6–10 starts at **2 × 8**). **RIR** is reps in reserve — how many more you could have done. Target 1–2 means stop 1 or 2 reps short of failure.

**Transition** is the countdown after an exercise ends, before the next exercise starts. Rest between sets of the same exercise is the separate rest timer.

You can rename the program, change any prescription, or add/remove exercises on the Program screen. Today’s targets can be edited there too.

**Library** on the Program screen lists gym exercises with a preset for sets, rep range, rest, tempo, and starting load. Barbell and machine compounds are open sets: the app shows the load, you log the reps, then rest starts. Curls, raises, dumbbell accessories, and bodyweight stay on the tempo metronome. Switch either way on the exercise. Full Body, Push, Pull, and Legs add a whole program beside this one. Settings chooses pounds or kilograms for exercises you add after that; each exercise keeps its own unit. The load step is what Review adds or removes when you leave the rep range.

### Progression (rep-range)

After each exercise, Momentum looks at completed reps, RIR, difficulty, and form:

- **Hold** the current resistance if the set was too hard, RIR was 0, form was poor, you missed the minimum, you reduced the target, or performance dropped sharply from last time.
- **Add 1 rep** to any set that hit its target, up to `maxReps`.
- **Increase the load** when every set hits `maxReps` with acceptable effort and the exercise has a numeric load. Review offers the current load plus the load step (5 lb or 2.5 kg by default) and resets targets toward the bottom of the range. Too hard, a missed minimum, or poor form can offer one step less. Bodyweight with no number still suggests a harder label, such as `+5 lb`.

Unilateral work (pistol squat) uses the weaker-leg rep count for progression.

---



## Stack


| Layer          | Choice                                                 |
| -------------- | ------------------------------------------------------ |
| UI             | React 19, TypeScript, Vite 7, Tailwind CSS 4           |
| Routing        | React Router 7                                         |
| Storage        | Dexie.js / IndexedDB (`momentum` database)             |
| Audio          | Web Audio API (`src/audio-engine`)                     |
| Timing         | Wall-clock scheduler (`src/timing-engine`)             |
| Workout state  | Deterministic engine (`src/workout-engine`)            |
| Native shell   | Capacitor 8 (`appId`: `com.momentum.workout`)          |
| Native plugins | App, Filesystem, Haptics, Local Notifications, Share   |
| Sync server    | Flask on `127.0.0.1:5141` (`server/`), SQLite          |


Platform adapters in `src/platform/` keep the workout engine independent of the host. On the web they use Vibration, Wake Lock, and the Notifications API. Inside a Capacitor shell they call native haptics and local notifications when available.

**Browser / web limits:** iOS Safari suspends `AudioContext` and throttles timers when the screen is locked or the tab is backgrounded. During a set, keep the phone face-up. Wake Lock is used when the browser supports it. On the iPhone app, Keep awake disables the idle timer for the whole workout, so the screen stays on with your hands off the phone. Locking it yourself, or leaving the app, still pauses an active set. Rest timers catch up from wall-clock time when you return. Native background audio is not implemented yet (`src/platform/background.ts`).

---



## Prerequisites

Install these on the Mac you will use to develop and to put the app on a phone.

### Required for local development (browser)

- **Node.js 22 or newer** ([nodejs.org](https://nodejs.org/) or `brew install node`). Confirm with `node --version`.
- **npm** (ships with Node). Confirm with `npm --version`.
- A current browser (Chrome, Safari, or Firefox).



### Required to put it on an iPhone

You are on macOS, so this is the main path.

- A Mac (iOS apps cannot be compiled on Windows/Linux).
- **Xcode 26 or newer** from the Mac App Store. Capacitor 8 will not build with older Xcode.
- **Xcode Command Line Tools:**
  ```bash
  xcode-select --install
  xcode-select -p
  # expect: /Applications/Xcode.app/Contents/Developer
  ```
- A free **Apple ID** (the paid Apple Developer Program is only required if you want App Store / TestFlight or installs that last longer than 7 days).
- A USB cable (or a paired Wi-Fi connection after the first USB pairing).
- The iPhone unlocked, with a passcode, and **Developer Mode** enabled (iOS 16+).

CocoaPods is optional. Capacitor 8 defaults to Swift Package Manager.

### Required to put it on an Android phone

- **Android Studio 2025.2.1 or newer** ([developer.android.com/studio](https://developer.android.com/studio)).
- An Android SDK platform (API 24 or newer; latest stable is fine).
- USB debugging enabled on the phone.

---



## 1. Set up the project on your computer

From the repo root:

```bash
npm install
npm test
npm run dev
```

Vite prints a local URL, usually `http://localhost:5173`. Open it. The first visit seeds Minimalist Strength and default settings.

Useful scripts:


| Command              | What it does                                                   |
| -------------------- | -------------------------------------------------------------- |
| `npm run dev`        | Dev server with hot reload                                     |
| `npm test`           | Vitest once (engines, progression, repository, cues, tempo)    |
| `npm run test:watch` | Vitest in watch mode                                           |
| `npm run build`      | Typecheck and production bundle into `dist/`                   |
| `npm run preview`    | Serve the production bundle locally                            |
| `npm run cap:sync`   | Build, then copy `dist/` into native projects (`npx cap sync`) |
| `npm run ios:ipa`    | Mac only. Unsigned iPhone IPA at `build/Momentum.ipa` for the Pi |
| `npm run ios:setup`  | Mac only. Install the Pi resign service and hand it the IPA, pairing, and Apple ID |


The app does not call a server. After the first load, start a workout, log sets, and compute progression with no network.

### First-run check in the browser

1. Home should show **Minimalist Strength**, exercise/set/time estimates, and **Start workout**.
2. Open **Settings** and tap a Test Cue (`start`, `tick`, `warning`, `set complete`). You should hear a tone after that tap — the first user gesture unlocks Web Audio.
3. Open **Program** and confirm the four default exercises. Change is optional.
4. Start a short workout, pause from **Controls**, leave the page, and confirm the resume prompt when you come back.

If tests fail, fix that before packaging for a phone. The workout engine and progression math are covered by `npm test`.

---



## 2. Using the app

1. **Start workout** on Home. That tap also unlocks audio.
2. A 3-2-1 countdown runs, then the metronome drives each tempo phase (**Lower / Pause / Lift / Hold**).
3. Follow the current rep. When the set ends, confirm or edit completed reps from **Controls** if needed.
4. Rate the exercise when prompted (too easy / good / hard / too hard, RIR 0–3+, optional poor form). That rating feeds next-session targets.
5. Rest and transition rings count down. On the iPhone app the screen stays on for the workout when Keep awake is on. If you lock it yourself or leave the app during rest, the timer catches up when you return.
6. Review applies or shows the next targets. History and Progress update after a completed session.

**Controls** (workout sheet): pause, skip set, reduce target, finish early, or abort. An incomplete session can be resumed or discarded from the Home overlay.

---



## 3. Put it on your phone

Pick one path. For daily training on an iPhone, use **Path A** (native Capacitor app). Use **Path B** for Android. Use **Path C** only for a quick Safari try — it will not keep a reliable metronome if the screen locks.

The repo includes the `ios/` native project. After web changes, run `npm run cap:sync` and run the app from Xcode again. Once the Pi is refreshing the signature (A7), ship those changes with `npm run ios:ipa` instead of another Xcode Run. Add Android later with `npx cap add android` if you need it.

### Path A — iPhone (recommended)

This installs Momentum as a real app icon on the home screen, with native haptics and local notifications when the plugins are available.

#### A1. Install the iOS platform (once)

From the repo root, after `npm install`:

```bash
npm install @capacitor/ios
npx cap add ios
npm run cap:sync
```

That creates `ios/`, copies the production web build from `dist/` into the native project, and links `@capacitor/haptics` and `@capacitor/local-notifications`.

If `npx cap add ios` complains that `dist/` is missing, run `npm run build` first, then add the platform again.

#### A2. Open the Xcode project

```bash
npx cap open ios
```

Xcode should open the **App** workspace. In the left sidebar, click the blue **App** project, then the **App** target.

#### A3. Sign the app with your Apple ID

1. In Xcode, open **Xcode → Settings → Accounts** and add your Apple ID if it is not already there.
2. Select the **App** target → **Signing & Capabilities**.
3. Check **Automatically manage signing**.
4. Under **Team**, choose **Your Name (Personal Team)**.
5. Confirm **Bundle Identifier** is `com.momentum.workout`. If Xcode says the id is taken on that team, append your initials, for example `com.momentum.workout.yourname`, and keep `capacitor.config.ts` `appId` in sync before the next `npx cap sync`.

A free Apple ID is enough to run on your own iPhone. The install expires after **7 days**. Xcode Run refreshes it. After the one-time pairing in A7, the Pi refreshes it on the home Wi-Fi. A paid Apple Developer Program membership ($99/year) is what you need for TestFlight, the App Store, or long-lived device installs.

#### A4. Prepare the iPhone

1. Unlock the phone and plug it into the Mac with USB. Trust this computer if iOS asks.
2. On the iPhone go to **Settings → Privacy & Security → Developer Mode** and turn it on. The phone restarts. Confirm **Enable** and enter your passcode.
3. If Xcode still does not see the device: unlock it, open Finder, select the iPhone, and wait until it appears in Xcode’s device list.

Optional later: in Finder, enable **Show this iPhone when on Wi-Fi** so you can deploy without the cable.

#### A5. Run on the device

In Xcode’s toolbar:

1. Choose your **iPhone** as the run destination (not a Simulator), next to the App scheme.
2. Press the **Play** button (or **Product → Run**, ⌘R).
3. Wait for the build, install, and launch.

The first time, iOS may refuse to open the app until you trust the developer certificate:

1. On the iPhone: **Settings → General → VPN & Device Management** (wording varies by iOS version).
2. Tap your Apple ID / developer certificate.
3. Trust it.
4. Re-open **Momentum** from the home screen.

You now have a home-screen app. Data lives in that app’s WebView storage, not in Safari. Clearing Safari history will not delete it. Deleting the app will.

#### A6. iPhone Simulator (optional)

To try the UI without a device, pick an iPhone simulator in Xcode and press Play. Audio and haptics are weaker in the simulator than on hardware. Always do one real-device workout before you rely on it.

#### A7. Let the Pi refresh the 7-day signature

Follow [deploy/ios-resign/SETUP.md](deploy/ios-resign/SETUP.md). The iPhone plugs into the Mac once. It never plugs into the Pi. Leave the Momentum icon in place, and leave the phone unlocked on the Pi's home Wi-Fi for the install.

---



### Path B — Android phone

```bash
npm install @capacitor/android
npx cap add android
npm run cap:sync
npx cap open android
```

Then:

1. On the phone: **Settings → About phone** and tap **Build number** seven times to enable developer options.
2. **Settings → Developer options → USB debugging** on. Connect USB and allow debugging.
3. In Android Studio, pick the device in the run dropdown and press **Run**.

Alternatively, from the repo root:

```bash
npx cap run android
```

and choose the device when prompted.

---



### Path C — Add to Home Screen (Safari / Chrome, no Xcode)

Use this only to click through the UI on a phone. It is still a browser tab. iOS will suspend audio when the screen locks.

1. On your Mac, start the dev server on the LAN:
  ```bash
   npm run dev -- --host
  ```
2. Note the Network URL Vite prints, for example `http://192.168.1.20:5173`. Your phone and Mac must be on the same Wi-Fi. macOS may ask you to allow incoming connections — allow it.
3. On the **iPhone**, open that URL in **Safari**.
4. Share → **Add to Home Screen**. Name it Momentum.
5. On **Android**, open the URL in Chrome → menu → **Add to Home screen** / **Install app**.

`http://192.168.x.x` is not a secure context, so Wake Lock and web notifications may be unavailable. For a daily driver, use Path A or B.

To serve the production build instead of the dev server:

```bash
npm run build
npm run preview -- --host
```

---



## 4. Update the phone after you change code

Native projects do not watch `src/`. After any web change:

```bash
npm run cap:sync
```

Then run again from Xcode / Android Studio, or:

```bash
npx cap run ios
# or
npx cap run android
```

When the Pi is already installing on the phone, run `npm run ios:setup` again instead of another Xcode Run. The Mac signs it as `com.momentum.workout` and the Pi installs that over the existing app, so the workouts stay and iOS does not ask you to trust the developer again. When that free profile has less than two days left, the Pi signs a new one for the same app and leaves the trusted profile in place. The phone has to be unlocked on the home Wi-Fi. Settings → **Update now** starts that install. The Tailscale admin page can check the phone, install that build, and renew the signature from the Momentum card. The Pi updates that paired iPhone only. Another phone in the house is installed with Xcode Run, and that person signs into their own tssamuel.com account.

`cap:sync` rebuilds `dist/` and copies it into `ios/` and `android/`. Skipping it leaves the phone on the old bundle.

### Live reload while iterating on a device

To push JS/CSS changes to a USB-connected phone without a full native rebuild:

```bash
npx cap run ios --live-reload
```

or, after a normal install, temporarily point Capacitor at the Vite server by adding a `server` block to `capacitor.config.ts` (remove it before a “real” install):

```ts
server: {
  url: 'http://YOUR_MAC_LAN_IP:5173',
  cleartext: true,
},
```

The phone and Mac must share a network, and you must run `npm run dev -- --host`. This is for development only.

---



## 5. After install: first workout on the phone

1. Open **Momentum**. Allow notifications if you want rest-complete alerts (Settings → Notifications).
2. Settings: turn **Keep screen awake** on, pick a sound profile, and tap a test cue. Raise the hardware volume. On iPhone, the Silent switch mutes some system sounds but Web Audio should still play.
3. Start a workout and keep the phone face-up during sets. Confirm countdown, metronome, and rest ring on hardware — do not trust the simulator for this.
4. Complete or abort once so you know resume/discard and Review behave on the device.

If you used a free Apple ID, set a reminder to re-run from Xcode before day 7 or the icon will fail to launch until you refresh the signature.

---



## Project layout

```
src/
  audio-engine/      Web Audio cues and sound profiles
  components/        Shell, buttons, charts, workout chrome
  database/          Dexie schema, repository, seed program, JSON backup
  export/            Plain-text training log for another AI
  coach/             Coach request, reply schema, apply
  hooks/             Settings, prepared workout, runner, resume, reminders
  platform/          Haptics, wake lock, notifications, files, sign-in
  progression/       Rep-range algorithm and apply helpers
  preview/           Local sample history. Delete this folder and the screen hooks that import it.
  schedule/          Which program is due, and the next week of reminders
  screens/           Route-level UI
  sync/              Outbox, push, pull, restore, device token
  timing-engine/     Clock, cue list, scheduler, hold cues
  types/             Shared domain types
  utils/             Tempo, duration, ids, stats, streak, time
  workout-engine/    Session state machine and persistence
server/              Flask sync API, admin pages, and the optional web app host
deploy/              systemd unit, env example, Caddy snippet
capacitor.config.ts  appId com.momentum.workout, webDir dist
public/              PWA manifest and icon
requirements.txt     Server pins (Flask, gunicorn, pytest)
```

Native folders after you add platforms:

- `ios/` — Xcode project (commit this; `ios/App/Pods` and `ios/App/App/public` stay gitignored)
- `android/` — Android Studio project

---



## Data and privacy

- Database name: `momentum` (IndexedDB).
- Tables: programs, exercises, configurations, progression, sessions, sets, personal records, settings, routines.
- Sign in from Settings. Changes upload, and newer rows from the account download. Settings can still restore the server copy, or replace the server with this device.
- A JSON file from Settings → Export is the offline copy. Import replaces what is on the phone.
- Settings → Export for an AI writes a text log of programs, workouts, and records. Paste that file into ChatGPT. It is not a backup, and Import will not read it.
- Clearing site data, or deleting the app, removes that device. The account copy stays.
- Safari, the website, and the iPhone app do not share storage until you sign in on each one.

### Sync server

The API lives in this repo under `server/`. Gunicorn binds `127.0.0.1:5141`. Sign-in goes through login.tssamuel.com. The server exchanges the code on localhost, then gives the app a device token.

Local check, with no login service configured (a dev account is created on `/login`):

```bash
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
cd server && ../.venv/bin/pytest
cd server && ../.venv/bin/gunicorn -c gunicorn.conf.py wsgi:app
```

Production reads `/etc/momentum.env`. Copy `deploy/momentum.env.example`. Set `MOMENTUM_SECRET_KEY`, `LOGIN_CLIENT_SECRET`, and `MOMENTUM_ADMIN_EMAILS` (comma-separated tssamuel.com emails that may open `/admin`). `/me` stays the read-only log.

To serve the app on the site, build it and point the server at that folder:

```bash
npm run build
# copy dist/ to the path below, then restart the momentum unit
```

`MOMENTUM_WEB_DIST` is that folder (see `deploy/momentum.env.example`). Unset, `/` stays the short sign-in page and the read-only log. Set, `/`, Program, Coach, Schedule, and the other app routes serve `index.html`, and the log links back to that app. `/api`, `/login`, `/admin`, and `/me` stay on Flask. A signed-in browser gets a device token from `POST /api/web/token`. The iPhone app still uses its sign-in sheet.

The coach sends the program and recent sessions to `POST /platform/gemini` on `LOGIN_TOKEN_URL` (login.tssamuel.com on the Pi, loopback only). The Gemini key stays in login. `GEMINI_API_KEY` in this env is used only when `LOGIN_CLIENT_SECRET` is empty. Login has to grant Momentum Gemini; that grant is on in current login.

The iPhone sign-in sheet is `ios/App/App/WebAuthPlugin.swift`. The web app falls back to `/auth/callback`. Point the app at another server with `VITE_SYNC_URL` (default `https://momentum.tssamuel.com`).

pi-admin installs this app as the `momentum` unit. See vps-stack `PI.md` section 27.

---



## Troubleshooting


| Symptom                                     | What to try                                                                                          |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| No sound                                    | Rebuild the native app after this update. Raise ringer volume, tap a Settings test cue, and confirm Sounds is on. The Silent switch should no longer mute Web Audio. If the profile is Silent, tests still play a standard cue. |
| Screen sleeps during a set                  | On the phone, Keep awake must be on and the app must be a build that includes `KeepAwakePlugin`. The screen stays on until the workout ends. Locking it yourself still pauses the set. |
| Xcode: signing / team errors                | Add your Apple ID under Xcode → Settings → Accounts. Unique bundle id if the default is claimed.     |
| Xcode: device not eligible / Developer Mode | Settings → Privacy & Security → Developer Mode, restart, confirm.                                    |
| Untrusted developer                         | Settings → General → VPN & Device Management → Trust.                                                |
| `npx cap add ios` / sync fails              | `npm run build` so `dist/` exists. Node 22+. Xcode 26+.                                              |
| Stale UI on the phone                       | `npm run cap:sync`, then Run again.                                                                  |
| Free provisioning expired                   | [deploy/ios-resign/SETUP.md](deploy/ios-resign/SETUP.md). Phone unlocked on the Pi's home Wi-Fi. |
| Android device missing                      | USB debugging on, accept the RSA prompt, try another cable/port.                                     |
| Resume overlay after a crash                | Resume or Discard. Discard does not keep the partial session.                                        |


Official Capacitor references: [Environment setup](https://capacitorjs.com/docs/getting-started/environment-setup), [iOS](https://capacitorjs.com/docs/ios), [Android](https://capacitorjs.com/docs/android), `[cap run](https://capacitorjs.com/docs/cli/commands/run)`.

---



## Tests

```bash
npm test
```

Coverage includes the workout engine, progression rules, repository, cue list, tempo helpers, streaks, holds, backup, and sync. The server suite is `cd server && ../.venv/bin/pytest`. The Pi refresh decision is `python3 -m unittest discover -s deploy/ios-resign -p 'test_*.py'`. Run the suite that matches the code you changed before a device sync.
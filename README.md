# Daily Bible Reading & Tracker

A calm, fast, privacy-first **Daily Bible Reading & Tracker** built with **React, TypeScript, Tailwind CSS, Electron, and Capacitor**. Read, listen, highlight, journal, track your yearly pace, and manage household profiles across **Windows, Mac, Android, and Web**.

---

## Downloads (Windows, Mac & Android)

Download the installer for your device from the **[Releases](https://github.com/bambam1995/dailybiblereading/releases)** page:

| Platform | File |
| :--- | :--- |
| **Windows 10 / 11 (x64)** | `Daily-Bible-Reading-Setup-*-Windows.exe` |
| **Mac (Apple Silicon — M1/M2/M3/M4)** | `Daily-Bible-Reading-*-Mac-arm64.dmg` |
| **Mac (Intel)** | `Daily-Bible-Reading-*-Mac-x64.dmg` |
| **Android (APK)** | `Daily-Bible-Reading-Android.apk` |

---

## Features

- **Dark Mode & Light Mode**: High-contrast Dark Mode by default with one-tap Light Mode switching.
- **Yearly Progress Dashboard**: Editable start date, leap-year-accurate **Day Number**, **Days Left**, **Percent of Year** ring & bar, **Pace Indicator**, **Streak**, **Verse of the Day**, **365-Day Reading Heatmap**, and **Smart Catch-Up** (shift start date or rebalance remaining chapters).
- **7 Classic Reading Plans**:
  1. **Canonical** (Genesis–Revelation)
  2. **Blended OT + NT Daily**
  3. **M'Cheyne Classic** (4 daily tracks)
  4. **Chronological Bible in a Year** (all 1,189 chapters in historical order)
  5. **New Testament in 90 Days**
  6. **Psalms & Proverbs Monthly**
  7. **Custom / Free Reading**
- **All 66 Books Tracker**: Instant search & reference jump (`"John 3"`, `"Ps 23"`, `"1 John"`), filter tabs, tappable chapter grid drawer, per-chapter date read & note, and confirmed **Mark Entire Book Read** / **Reset Book** actions.
- **Distraction-Free Reader**:
  - **9 Translations**: `KJV`, `NKJV`, `ESV`, `CSB`, `NASB`, `BSB`, `WEB`, `ASV`, and `NET`.
  - **Compare Mode**: Side-by-side Split View or Verse-by-Verse comparison.
  - **Listen / Audio Mode**: Real **ESV Studio Audio** (with your own free ESV key) + Read-Aloud (TTS) with live verse highlighting, speed control (`0.75x–1.75x`), and Auto-Advance for every other translation.
  - **Study Tools**: Verse highlights, bookmarks, copy verse, **cross-references**, **Shareable Verse Card** PNG generator (with 3 calm themes), and personal reflections.
- **Study Hub**: Full-Bible keyword search, filterable Highlights & Bookmarks, Reflections journal, and a **Prayer Journal** (active & answered tracking).
- **Family / Household Profiles**: Keep independent reading plans, progress, notes, highlights, and prayers for multiple readers on one app or self-hosted server.
- **Backup & Restore**: Export and import progress anytime as **JSON** or **CSV**.

---

## Optional Translation API Keys (BYO Keys)

No API keys are bundled in this public repository — every user keeps their own data and keys strictly private.

- **KJV, BSB (2023), WEB, ASV, & NET**: Work **out of the box** with zero API keys (BSB, WEB, and ASV via `bible.helloao.org`; KJV via `bible-api.com` + bundled offline samples; NET via `labs.bible.org`).
- **ESV (+ Studio Audio & Search)**: Get a free personal key at https://api.esv.org/ and add `ESV_API_KEY` to `.env` or paste it in **Settings → Translations & API Configuration** (or use the 1-tap **Read on BibleGateway** button in the Reader).
- **NKJV, CSB, NASB (+ Search)**: Get a key at https://scripture.api.bible/ and add `API_BIBLE_KEY` (and optional Bible ID overrides) to `.env` or paste it in **Settings → Translations & API Configuration** (or use the 1-tap **Read on BibleGateway** button in the Reader).

Opened chapters are cached locally (`localStorage`, up to 120 chapters) so they load instantly and remain readable offline.

---

## Privacy & Data Storage

- **Desktop (Windows / Mac):** All data is stored locally in your OS app data directory (`File → Open Data Folder`).
- **Android / Web:** All data is stored locally on your device in `localStorage`. You can optionally enter a **Self-Hosted Sync Server URL** in **Settings** if you host your own Node.js instance.
- **No tracking, accounts, or analytics.**

---

## Running from Source & Self-Hosting

```bash
npm install
npm run build
npm start          # Serves app + API on http://localhost:4500
```

### Development
```bash
npm run dev        # Vite frontend with hot reload
npm run desktop    # Launch Electron desktop window
```

### Building Installers Locally
```bash
npm run build:win  # Windows NSIS installer in release/
npm run build:mac  # macOS DMG installers in release/
npm run cap:sync   # Sync web build to Android Capacitor project
```

### Optional `.env` Configuration (Self-Hosting)
Copy `.env.example` to `.env` and fill in any optional keys:

```env
PORT=4500
ESV_API_KEY=
API_BIBLE_KEY=
API_BIBLE_NKJV_ID=
API_BIBLE_CSB_ID=
API_BIBLE_NASB_ID=
API_BIBLE_BSB_ID=
API_BIBLE_WEB_ID=
API_BIBLE_ASV_ID=
API_BIBLE_KJV_ID=
```

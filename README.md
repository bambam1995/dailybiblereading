# Selah — Daily Bible Reading & Tracker

A calm, fast, privacy-first **Daily Bible Reading & Tracker** built with **React, TypeScript, Tailwind CSS, Electron, and Capacitor**. Read, listen, highlight, journal, track your yearly pace, and sync across **iPhone/iPad (PWA), Android, Windows, Mac, and Web**.

---

## Downloads & Instant iOS App

| Platform | How to Install |
| :--- | :--- |
| **iPhone / iPad (iOS — Free Instant App)** | Open **[bambam1995.github.io/dailybiblereading](https://bambam1995.github.io/dailybiblereading/)** in **Safari** → tap **Share** → **Add to Home Screen** |
| **Windows 10 / 11 (x64)** | `Daily-Bible-Reading-Setup-*-Windows.exe` from **[Releases](https://github.com/bambam1995/dailybiblereading/releases)** |
| **Mac (Apple Silicon — M1/M2/M3/M4)** | `Daily-Bible-Reading-*-Mac-arm64.dmg` from **[Releases](https://github.com/bambam1995/dailybiblereading/releases)** |
| **Mac (Intel)** | `Daily-Bible-Reading-*-Mac-x64.dmg` from **[Releases](https://github.com/bambam1995/dailybiblereading/releases)** |
| **Android (APK)** | `Daily-Bible-Reading-Android.apk` from **[Releases](https://github.com/bambam1995/dailybiblereading/releases)** |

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
  - **5 Built-In Zero-Setup Translations**: `KJV`, `BSB` (Berean Standard Bible, 2023), `WEB` (World English Bible), `ASV` (American Standard Version), and `NET` (New English Translation) — ready to read immediately with no API keys or accounts.
  - **Red Letter Edition**: Words of Jesus highlighted in crimson in `KJV`, `BSB`, and `WEB` (toggleable in the Reader font menu and Settings).
  - **Compare Mode**: Side-by-side Split View or Verse-by-Verse comparison between any two translations.
  - **Listen / Audio Mode**: Read-Aloud (TTS) with live verse highlighting, speed control (`0.75x–1.75x`), and Auto-Advance.
  - **Study Tools**: **Strong’s Hebrew & Greek Word Study & Lexicon** (inline clickable words in `KJV` & `ASV`, per-verse Word Study drawer in *every* translation), verse highlights, bookmarks, copy verse, **cross-references**, **Shareable Verse Card** PNG generator (with 3 calm themes), and personal reflections.
- **Optional Google Sign-In Cloud Sync**: Keep reading progress, notes, highlights, and prayers synced across phone, tablet, and desktop via Firebase Auth + Cloud Firestore.
- **Study Hub**: Zero-key full-Bible keyword search, **Strong’s Lexicon lookup** (by number like `G26`/`H7462` or English keyword), filterable Highlights & Bookmarks, Reflections journal, and a **Prayer Journal** (active & answered tracking).
- **Family / Household Profiles**: Keep independent reading plans, progress, notes, highlights, and prayers for multiple readers on one app or self-hosted server.
- **Backup & Restore**: Export and import progress anytime as **JSON** or **CSV**.

---

## Translations & Offline Reading

No API keys or sign-ups are required — all 5 public/open translations work **out of the box**:

- **BSB (Berean Standard Bible, 2023)**, **WEB (World English Bible)**, and **ASV (American Standard Version)** via `bible.helloao.org`.
- **KJV (King James Version)** via `bible.helloao.org` / `bible-api.com` plus bundled offline sample passages.
- **NET (New English Translation)** via `labs.bible.org`.
- **Full-Bible Keyword Search** & **Strong’s Hebrew/Greek Concordance & Lexicon (BDB / Thayer)** via `bolls.life` (no API key required).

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
Copy `.env.example` to `.env` if you want to customize the server port or unlock additional licensed translations on your own private self-hosted Node.js server (never commit `.env`):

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

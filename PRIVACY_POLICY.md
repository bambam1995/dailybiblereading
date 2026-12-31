# Privacy Policy — Selah: Daily Bible Tracker

**Effective Date:** December 31, 2026  
**App Package:** `com.selahbible.tracker`  
**Repository:** https://github.com/bambam1995/dailybiblereading

## Summary

**Selah: Daily Bible Tracker** is a free, ad-free, open-source Bible reading tracker and study app. **We do not sell, rent, or share your personal data with advertisers or data brokers.**

## Data Stored on Your Device (Default)

By default, all app data stays strictly on your device (using local app storage):

- Reading plan selection, start date, and completed chapters
- Personal reflections, chapter notes, verse highlights, and bookmarks
- Prayer journal entries
- Reader preferences (translation, font, size, theme)
- Cached Scripture chapters and Strong's lexicon definitions for offline reading

## Optional Google Sign-In & Cloud Sync

If you choose to tap **Sign in with Google** inside **Settings → Cloud Sync**, the app uses **Google Firebase Authentication** and **Cloud Firestore** (project `selah-bible-tracker`) to keep your progress synced across your devices:

- **Account info accessed:** Firebase User ID (`uid`), display name, email address, and profile photo (used solely to authenticate and display your account inside Settings).
- **Synced data:** Reading plan preferences (never API keys), completed chapters, chapter notes/reflections, verse highlights/bookmarks, prayer journal entries, and last opened chapter.
- **Strict privacy rules:** Firestore Security Rules restrict every document strictly to its authenticated owner (`request.auth.uid == userId`). No other user can read or modify your data.
- **Self-hosted option:** If you instead enter a custom **self-hosted sync server URL** in Settings, your data is sent only to the private server address you enter.

## No Ads or Analytics

- No advertisements or ad SDKs.
- No third-party analytics, behavioral tracking, or location tracking.

## Network Requests

When you load uncached Bible chapters, run keyword searches, look up Strong's Hebrew & Greek definitions, or check for app updates (web/desktop), the app makes standard read-only HTTPS requests to public Scripture/lexicon services or GitHub Releases:

- `bible.helloao.org` (BSB, WEB, ASV, KJV chapter text)
- `bible-api.com` (KJV fallback)
- `labs.bible.org` (NET chapter text)
- `bolls.life` (keyword search, Strong's-tagged KJV/ASV, and BDB/Thayer lexicon)
- `api.github.com` (optional web/desktop update check; native Google Play installs update through Google Play)

## Deleting Your Data

- **Local data:** Use **Settings → Reset Profile**, **Settings → Clear Cache**, or uninstall the app.
- **Cloud data:** Use **Settings → Cloud Sync → Delete Cloud Copy** to permanently delete your Firestore cloud record and sign out immediately (local data on your device stays intact).

## Contact

If you have questions about this privacy policy or data deletion requests, please open an issue at:  
https://github.com/bambam1995/dailybiblereading/issues

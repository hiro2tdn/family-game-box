# Installing the web app (home screen) and the privacy policy

The site is an installable web app: on Android (Chrome: "Add to Home screen") and iPhone (Safari: Share → "Add to Home Screen") it gets an icon and opens full screen. Browsers keep working as before.

Decided 2026-12: no store apps for now. An Android app (Trusted Web Activity in `android/`) was made in PR #270 and removed again; it can be brought back from that PR if a Play Store release is decided. For both stores the way would be Capacitor (the same web app inside an Android and an iOS shell); the App Store would need the web files inside the app, which clashes with the room server's version check (`docs/spec/online.md` 2.3), so that would need rework first.

## Files (in `public/`)

- `manifest.webmanifest`: name 「ファミリーゲームボックス」, short name 「ゲームボックス」, full screen (`standalone`), portrait, colors `#e9f1fb`, icons. Linked from `index.html` (with `apple-touch-icon` for iPhone). No service worker (the app needs the network anyway, and a cache could keep an old version)
- `icons/`: app icons, made by `node scripts/icons.mjs` from the family dog picture `src/characters/mugio.svg` (unchanged). Run it again after changing the picture
- `privacy.html`: the privacy policy (linked at the bottom of the top screen as 「プライバシーポリシー」). Keep it true to what the app does: no accounts, ads or analytics; name/color/look/game/drawings shared only with the room and deleted with the room (2.5 in `docs/spec/online.md`); IP addresses for the rate limit and Cloudflare logs; the tilt sensor is used only on the phone; the microphone only in `pi` (its voice mode), through the browser's speech recognition (which may send the voice to Google or Apple; our server never gets it). Update its date when it changes

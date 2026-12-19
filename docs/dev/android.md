# Android app (Play Store) and installing the web app

Decided 2026-12: the web app stays the game (browsers keep working as before). For the Play Store there is a thin Android app in `android/` that opens the web app full screen (a Trusted Web Activity, `androidbrowserhelper`). It contains no games: updating the site updates the app too. People on the app and people in a browser play in the same rooms. No iOS app (iPhone users use the browser, and can add it to the home screen).

## Web app side (in `public/`)

- `manifest.webmanifest`: name 「ファミリーゲームボックス」, short name 「ゲームボックス」, full screen (`standalone`), portrait, colors `#dcedf8`, icons. Linked from `index.html` (with `apple-touch-icon` for iPhone's "Add to Home Screen"). No service worker (the app needs the network anyway, and a cache could keep an old version)
- `icons/`: app icons, made by `node scripts/icons.mjs` from the family dog picture `src/characters/mugio.svg` (unchanged; the script also writes the Android launcher icons, splash picture and `android/store/icon-512.png` for the Play Store listing). Run it again after changing the picture
- `privacy.html`: the privacy policy (needed for the Play Store; linked at the bottom of the top screen as 「プライバシーポリシー」). Keep it true to what the app does: no accounts, ads or analytics; name/color/game/drawings shared only with the room and deleted with the room (2.5 in `docs/spec/online.md`); IP addresses for the rate limit and Cloudflare logs; the tilt sensor is used only on the phone. Update its date when it changes
- `.well-known/assetlinks.json` (not yet): proves the site owns the app, so the app shows no address bar and invite links open in the app. It needs the SHA-256 fingerprint of the Play App Signing key, which exists only after the app is made in Play Console (step 4 below)

## Android project (`android/`)

- Package name `io.github.hiro2tdn.familygamebox` (permanent once published). Opens `https://family-game-box.hiro2tdn.workers.dev/`; links to that host (invite links `/?room=<code>`) open in the app
- `versionCode` / `versionName` in `android/app/build.gradle.kts`: raise both before each upload (Play refuses a versionCode it has seen). Only needed when the Android part changes (icons, name, URL); game updates need no new upload
- Built by GitHub Actions (`.github/workflows/android.yml`, check `android`): on PRs that change `android/`, on main, and by hand (Actions → Android → Run workflow). The bundle (`.aab`) is in the run's artifacts (`family-game-box-aab`). This cloud environment can't build it (no Android SDK)

## Steps to publish (the owner does these; Claude can't log in to Google or change repository settings)

1. Make a Google Play developer account (one-time fee, identity check). New personal accounts must run a closed test with testers for a set period before going public (check the current numbers in Play Console)
2. Make an upload key once, on a computer with Java: `keytool -genkeypair -v -keystore upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000`. Keep `upload.jks` and its passwords safe (never commit them; `android/.gitignore` ignores `*.jks`)
3. Add repository secrets (Settings → Secrets and variables → Actions): `ANDROID_KEYSTORE_BASE64` (`base64 -w0 upload.jks`), `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` (`upload`), `ANDROID_KEY_PASSWORD`. Then run the Android workflow by hand and download the signed `.aab`
4. In Play Console make the app, use Play App Signing, upload the `.aab` to a testing track. Copy the "App signing key certificate" SHA-256 fingerprint (Setup → App signing) and have Claude add `public/.well-known/assetlinks.json` with it (and the upload key's fingerprint)
5. Fill in the store listing (description, screenshots, feature graphic 1024×500, icon `android/store/icon-512.png`), the privacy policy URL `https://family-game-box.hiro2tdn.workers.dev/privacy.html`, the content rating questionnaire, data safety (data: name and app activity, shared only with the room, deleted with it; no ads), and the target audience (general audience, playable with family)

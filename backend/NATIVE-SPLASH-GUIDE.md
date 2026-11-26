# Fix the white screen at launch (Play Store app)

The white flash before the blue splash comes from the **Android wrapper**, not the website.
It is baked into the app package, so it needs one new build. The website side is already ready
(manifest background colour is #0e359e).

1. Open https://www.pwabuilder.com and enter `https://vaishnopearl.github.io`.
2. Press **Package for stores -> Android -> Google Play**.
3. In the options use exactly:
   - Package ID: `com.manasatech.vaishnopearl.maintenancetracker` (the new app) or the old one if you update that app
   - App version: next number (for example 1.0.1) and **App version code: higher than the last upload** (2, 3, ...)
   - Splash screen fade out: 300 ms
   - **Background color: #0e359e** and **Theme color: #0a3a9a**
   - Splash image: use the app icon (512x512)
   - Signing key: **Use mine** -> upload your existing upload keystore (never create a new one for an existing app)
4. Download, then upload the `.aab` in Play Console -> Testing/Production -> Create release.
5. After install, the first frame is the blue splash with the logo instead of white.

If the package ID changes, `.well-known/assetlinks.json` must contain the new SHA-256 fingerprint
(already added for the new package).

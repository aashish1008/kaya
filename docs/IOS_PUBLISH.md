> **Later, paid upgrade.** The current plan is the free PWA (docs/PWA_EDITION.md). Use this only if you decide to pay for the Apple Developer Program and build the native Expo version.

# Getting Kaya onto your iPhone (no Mac needed)

EAS Build compiles and signs the iOS app on Expo's Mac servers. EAS Submit uploads it to App Store Connect from Windows/WSL/Linux. You test on your real iPhone (the iOS Simulator only runs on macOS).

## Choose your route

| Route | Cost | Good for | Limits |
|---|---|---|---|
| **A. Expo Go** (dev only) | Free | Phases 0–7 while building | Only if Expo Go on the App Store supports your SDK version; no HealthKit/custom native code; not a real install |
| **B. TestFlight (recommended for a personal app)** | Apple Developer Program, ₹8,700/year in India (US$99) | Real app on your phone, auto-updates, up to 100 internal testers, no full App Review for internal testers | Each build expires after 90 days — rebuild/re-submit (one command) |
| **C. Public App Store** | Same membership | If you want anyone to download it | Full App Review; needs privacy policy URL, screenshots, support URL, health-data rules |

Start with A while building, move to B once phase 7 works. Only do C if you want it public.

## One-time setup
1. **Apple Developer Program** (individual). In India, enrolment is only through the **Apple Developer app** on iPhone/iPad. You need an Apple Account with two-factor authentication. Indian developers report payment problems; known workaround on the Apple forums is to add funds (₹8,700) to the Apple ID balance via Settings → your name → Media & Purchases → Add Funds, using the same Apple ID that's signed in on the iPhone, then retry.
2. **Expo account** at expo.dev (free tier is enough to start; builds queue longer on free).
3. In your project (WSL is fine):
   ```bash
   npm install -g eas-cli
   eas login
   eas build:configure        # creates/updates eas.json
   ```

## Development build on your iPhone (when Expo Go isn't enough)
```bash
eas device:create                          # registers your iPhone (opens a link on the phone)
eas build -p ios --profile development     # EAS asks to manage certificates: say yes, log in with Apple ID
```
Install from the link/QR, enable Developer Mode on the iPhone (Settings → Privacy & Security → Developer Mode), then `npx expo start --dev-client`.

## TestFlight (route B)
1. App Store Connect → Apps → + New App: name "Kaya" (pick a unique name if taken), bundle id `com.aashish.kaya`, SKU `kaya-001`.
2. Build and submit in one step:
   ```bash
   eas build -p ios --profile production --auto-submit
   ```
3. App Store Connect → TestFlight → add yourself as an internal tester → install the **TestFlight** app on the iPhone → install Kaya.
4. Updates: bump `expo.version` or let EAS auto-increment `buildNumber`, then run the same command. For JS-only changes you can use `eas update` (OTA) without a new build.
5. Every 90 days: run step 2 again (set a calendar reminder).

## Public App Store (route C) checklist
- Privacy policy URL (a simple GitHub Pages page: "all data stays on device, nothing collected").
- App Privacy questionnaire: Data Not Collected (if no analytics/network).
- Screenshots: 6.9" iPhone (export from the design canvas or from TestFlight screenshots).
- If you add HealthKit: usage descriptions in app.json, and don't store health data in iCloud Drive files you didn't disclose.
- Health/fitness copy must not claim medical outcomes. Keep the disclaimer.
- Review takes ~1–3 days typically; respond to any rejection notes in App Store Connect.

## Claude Code can drive this
With the Expo plugin installed (see README), ask Claude Code: *"Check my EAS build status and tell me why the last iOS build failed."* It can read EAS logs through the Expo MCP server. Never paste your Apple password into Claude Code; let EAS prompt you in your own terminal.

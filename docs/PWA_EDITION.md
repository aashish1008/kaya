# PWA edition — free, no laptop, installed from Safari

**Target:** an offline-first web app the user installs on iPhone via Safari → Share → Add to Home Screen. ₹0. Built by Claude Code on the web (claude.ai/code) from a GitHub repo, deployed automatically by GitHub Actions. The native Expo plan (`IOS_PUBLISH.md`) stays as a later, paid upgrade; all `src/domain` code is reused unchanged.

## Stack (PWA)
| Concern | Choice |
|---|---|
| Language | TypeScript (strict) |
| UI | React 19 + Vite, `react-router` (5 tabs as routes), CSS variables from DESIGN.md (no CSS framework needed) |
| Storage | **IndexedDB via Dexie** — same tables/fields as DATA_MODEL.md; `dexie-react-hooks` `useLiveQuery` for live UI |
| Offline | `vite-plugin-pwa` (Workbox): precache all assets; app works with zero network after first load |
| State | zustand for UI only |
| Charts/rings | hand-rolled SVG (as in mockups) |
| Icons | `lucide-react` |
| Dates | `date-fns` + `date-fns-tz`, behind `src/lib/clock.ts` (RELIABILITY.md §1) |
| Validation | `zod` |
| Tests | Vitest + Testing Library; **Playwright with WebKit, iPhone 15 viewport** for end-to-end (closest to iOS Safari) |
| Hosting | **GitHub Pages** via GitHub Actions on every push to `main` (free for public repos; the repo holds code only — personal data never leaves the phone). Private repo alternative: Cloudflare Pages free tier. |

## iPhone specifics Claude Code must handle
- `manifest.webmanifest`: name "Kaya", `display: "standalone"`, `start_url: "./"`, `scope: "./"` (GitHub Pages sub-path), theme/background `#0E0F11`, 180×180 `apple-touch-icon`, maskable 192/512 icons.
- `<meta name="apple-mobile-web-app-capable" content="yes">`, `apple-mobile-web-app-status-bar-style = black-translucent`, viewport `viewport-fit=cover`; pad with `env(safe-area-inset-*)` (top notch, bottom home bar under the tab bar).
- Detect not-installed (`!navigator.standalone` and not `display-mode: standalone`) → show a one-time "Add to Home Screen" guide (Share icon → Add to Home Screen). Data in plain Safari tabs is more likely to be cleared; the installed app keeps its own storage.
- Call `navigator.storage.persist()` on first launch and show the result in Settings → Storage.
- Inputs: `inputmode="decimal"` for kg/cm, font-size ≥ 16 px on inputs (prevents iOS zoom), 44 px touch targets, no hover-only UI.
- Rest timer: keep the screen awake during a workout with the **Screen Wake Lock API** (`navigator.wakeLock.request('screen')`), re-request on `visibilitychange`. Timer is computed from a stored end timestamp, never a running counter, so it's correct after the app is backgrounded. Play a short sound at 0 (after a user tap has unlocked audio). Note: iOS does not support `navigator.vibrate`.
- **Reminders:** scheduled notifications need a push server, which this free edition doesn't have. Settings shows "Set reminders in the iPhone Clock / Reminders app" with suggested times. (Upgrade path: native app.)
- Updates: service worker `registerType: 'prompt'` → banner "New version ready — Reload". Never reload mid-workout.

## Data safety in the browser (replaces RELIABILITY.md §2 storage details)
- Dexie transactions for every write; write-through on every tap; in-progress workout resumable (same rules).
- Schema versions via `db.version(n).stores(...).upgrade(...)`; before upgrading, snapshot all tables to a `backup_snapshots` table (keep last 3).
- **Backups leave the phone's browser storage only through you:** every Sunday (check-in day) the app shows "Back up now" → generates `kaya-YYYY-MM-DD.json` → iOS share sheet → **Save to Files → iCloud Drive/Kaya**. Settings shows "Last backup: 3 days ago" and turns amber after 8 days. Import restores from a file picked in Files.
- Progress photos: stored as compressed JPEG blobs in IndexedDB (long edge 1080 px, ~150 KB each); included in a separate "photos backup" zip so the JSON stays small.
- Never rely on `localStorage` for data (size limits, sync API).

## No-laptop workflow (all from iPhone)
1. **GitHub** (free account `aashish1008` is fine): in Safari, create a public repo `kaya`. Unzip `kaya-claude-code-kit.zip` in the Files app, then on github.com → Add file → Upload files → upload the `kaya` folder contents (include `.claude/`; if Files hides it, Claude Code can recreate it from this doc).
2. **Claude Code on the web:** open claude.ai/code (Safari or Claude app) → connect GitHub → choose `kaya` → run the phase prompts from `BUILD_PLAN.md` (PWA edition section). Each phase ends as a commit / pull request; merge it on GitHub.
3. **Deploy:** phase 0 adds `.github/workflows/deploy.yml` (build → upload Pages artifact → deploy). In repo Settings → Pages → Source: GitHub Actions. Site: `https://aashish1008.github.io/kaya/`.
4. **Install:** open that URL in **Safari** → Share → **Add to Home Screen** → open Kaya from the icon. Works offline from then on.
5. **Update:** merge a new phase → Actions redeploys in ~1 min → app shows "New version ready".

## What you give up vs the ₹8,700 native app
No Apple Health steps, no scheduled notifications, rest timer needs the screen on, storage is browser storage (hence the weekly backup habit), slightly less native feel. Everything else in PRD.md works.

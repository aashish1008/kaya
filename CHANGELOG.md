# Changelog

## Unreleased

## 0.1.0 (21/12/2026)

- Build kit: spec, design (27 screens + flow map), data, research, Claude Code setup
- App shell: React 19 + Vite + TypeScript (strict), served from `/kaya/`
- Five tabs (Today, Plan, Food, Progress, Me) with the mockup tab bar and safe-area padding; each tab shows a placeholder under its header
- Dark theme tokens from DESIGN.md; Inter and Space Grotesk self-hosted (no Google Fonts requests)
- Installable on iPhone: web manifest, app icons, apple-touch-icon and iOS standalone meta tags
- Works offline after first load (service worker precaches everything); "New version ready — Reload" banner, never reloads by itself
- One-time "Add to Home Screen" guide when opened in a Safari tab
- Asks the browser to keep app storage persistent on launch; result shown on the Me tab
- GitHub Actions: typecheck, lint, test and build on every pull request; deploy to GitHub Pages on merge to `main`

<!-- Add a "## x.y.z (DD/MM/YYYY)" section for each release, newest first. -->

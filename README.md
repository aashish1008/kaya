# Kaya — build kit for Claude Code (free iPhone edition)

Everything Claude Code needs to build your personal gym + nutrition app as a **free web app you install on your iPhone from Safari** (no App Store, no ₹8,700, no laptop): spec, 27 screen mockups, data model, formulas, training programs, food data, agents, slash commands and phase-by-phase prompts.

```
kaya/
├── CLAUDE.md                  ← Claude Code reads this every session (incl. Git workflow, same as orbit)
├── CHANGELOG.md               ← one bullet per change, DD/MM/YYYY releases
├── .gitattributes / .gitignore ← LF endings; never commit personal data or build output
├── .claude/
│   ├── settings.json          ← permissions
│   ├── agents/                ← fitness-domain-reviewer, ui-reviewer
│   └── commands/              ← /phase N, /check, /ship
├── docs/
│   ├── PWA_EDITION.md         ← free iPhone edition: stack, Safari specifics, storage, deploy  ← start here
│   ├── PRD.md                 ← every screen and feature
│   ├── DESIGN.md              ← colours, fonts, components
│   ├── screens/               ← all 27 screen mockups + app-flow.png
│   ├── DATA_MODEL.md          ← tables (IndexedDB/Dexie in this edition)
│   ├── ALGORITHMS.md          ← calories, macros, progression, plateau, level-up
│   ├── PROGRAM.md             ← beginner → intermediate → advanced workouts
│   ├── BUILD_PLAN.md          ← phases 0–9 with copy-paste prompts
│   ├── RELIABILITY.md         ← real calendar, crash-safe logging, validation, tests
│   ├── IOS_PUBLISH.md         ← later, paid: native app via TestFlight / App Store
│   └── RESEARCH.md            ← the evidence report behind every number
├── design/
│   ├── README.md              ← link to the live design canvas (Play / Export PNG·PDF)
│   └── source/                ← source of all 27 screens + flow map
└── data/
    ├── exercises.json         ← 70 exercises with easier/harder links
    ├── programs.json          ← beginner alternating weeks (full body / split, Mon–Sat), Upper/Lower, PPL
    └── foods.json             ← 32 Indian + gym foods (verified flag on each)
```

## Everything from your iPhone, free

**1. Put the kit on GitHub** (Safari)
- Sign in at github.com (your `aashish1008` account) → **New repository** → name `kaya`, **Public** (only code goes here; your gym data stays on your phone) → Create.
- In the **Files** app, tap `kaya-claude-code-kit.zip` to unzip it.
- On the repo page → **Add file → Upload files** → select everything inside the `kaya` folder → Commit.
  (If the hidden `.claude` folder doesn't upload, skip it; Claude Code works without it.)

**2. Build with Claude Code on the web**
- Open **claude.ai/code** (Safari or the Claude app) → connect GitHub → pick `kaya`.
- Paste the **Phase 0** prompt from `docs/BUILD_PLAN.md`. When it's done, merge its changes into `main` on GitHub.
- Turn on hosting once: repo **Settings → Pages → Source: GitHub Actions**.

**3. Install on your iPhone**
- Open `https://aashish1008.github.io/kaya/` in **Safari** → **Share** → **Add to Home Screen** → Add.
- Open **Kaya** from the Home Screen icon (not from Safari) — it runs full-screen and offline.

**4. Keep building**
- Run phases 1 → 9 the same way. Each merge redeploys in about a minute; the app shows "New version ready — Reload".

## Keep your data safe
Your data lives inside the Kaya app's storage on the iPhone. Every Sunday tap **Back up now → Save to Files → iCloud Drive**. If you ever delete the Home Screen icon or reset Safari data, restore from that file.

## Tips
- Ask for a plan before code on phases 1, 3 and 5 ("plan only first").
- If something drifts from the design: *"Use the ui-reviewer agent on the Food screen and fix the blockers."*
- If numbers look wrong: *"Run fitness-domain-reviewer on src/domain."*
- One phase per session; CLAUDE.md carries the context.
- Check the `verified: false` foods in `data/foods.json` against IFCT 2017 or USDA FoodData Central before trusting the food log.

## Limits of the free edition
No Apple Health steps, no scheduled notifications (use the iPhone Clock/Reminders app), rest timer keeps the screen on, and backups are manual (weekly reminder in the app). If you later want those, the native app path is in `docs/IOS_PUBLISH.md` (₹8,700/year) and reuses the same logic and data.

*Not medical advice. If you have a health condition, check the calorie and training targets with a doctor.*

# Design — Kaya

**Live, editable design canvas (all 27 iPhone screens + app flow map):**
https://claude.ai/artifact/8iXtTXv2FUwqSd2EySX9ao

- Press **Play** on any screen to tap through the prototype (Start workout → Finish → Save; + Add food → Portion → Add, etc.).
- **Share › Export** saves any screen (or all) as **PNG, PDF or HTML**. Drop PNGs into `docs/screens/` for sharper references.
- Figma: not connected. To get the screens into Figma, export PNG/PDF from the canvas and import, or connect the Figma connector in Claude and ask for it.

## What's in this folder
| Path | What |
|---|---|
| `../docs/screens/*.png` | Snapshots of every screen and the flow map (what Claude Code looks at) |
| `../docs/DESIGN.md` | Colour tokens, type scale, spacing, components |
| `source/*.dc.html` | Source of each canvas screen (HTML + inline styles). Exact colours, sizes and copy for Claude Code to copy from. They need the canvas runtime to render, so view them on the canvas link above. |
| `source/canvas.json` | Canvas layout (which screen is where) |
| `source/make_screens.py`, `make_flow.py`, `make_data.py` | Generators used to build the screens, flow map and `data/*.json` |

## Screens (27)
Main tabs: Today · Workout session · Weekly plan · Food log · Progress · Goals · All workouts
Flow map: App flow (tap → opens)
Sub-screens: Onboarding · Weigh-in sheet · Swap exercise sheet · Workout summary · Next session ready · Exercise detail · Replace exercise · Day detail · Add food · Portion · Added to meal · Saved meals · Create custom food · Add measurement · Measurement saved · Progress photos · Compare photos · Weekly check-in · New targets · Settings

Dates in the mockups are real: program start Mon 14/12/2026; "today" = Mon 21/12/2026 (week 2, split week, Chest + Triceps).

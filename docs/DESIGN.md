# Design system — Kaya

Reference mockups: every screen is in `docs/screens/01-…08-*.png` (from the "Kaya app screens" design canvas). Photos and Settings had small fixes after these images; the canvas is the latest. For sharper per-screen images, export each artboard from the canvas (Share › Export › PNG) into `docs/screens/`. Sample numbers in the mockups are placeholders, not targets. Navigation: `docs/screens/app-flow.png` shows every screen and what tap opens it (solid green border = designed, dashed = build from PRD.md in the same style).

Dark-first. One accent (lime). No gradients, no emoji, no left-border cards.

## Colour tokens (`src/theme/colors.ts`)
| Token | Hex | Use |
|---|---|---|
| bg | #0E0F11 | app background |
| surface | #17191D | cards |
| surface2 | #1A1D22 | chips, secondary buttons |
| field | #22262C | inputs, set cells |
| track | #2A2E35 | progress-bar tracks |
| border | #23262B | dividers, tab bar top line |
| tabBar | #131518 | tab bar |
| text | #F4F5F6 | primary text |
| textMuted | #A3A9B0 | secondary text (passes 4.5:1 on bg and surface) |
| accent | #C8F65A | primary actions, active tab, trend line |
| onAccent | #0E0F11 | text on accent |
| accentSoft | #1E2A12 | tip / hint cards |
| accentSoftText | #DCEFC0 | text on accentSoft |
| protein | #5AA9FF | |
| carbs | #FFA94D | |
| fat | #F27BBF | |
| fibre | #7EE2A8 | also "good change" |
| warn | #FFA94D | streak flame, gentle warnings |

## Type
- Headings / numbers: Space Grotesk 600–700 (`@expo-google-fonts/space-grotesk`)
- Body: Inter 400–700 (`@expo-google-fonts/inter`)
- Scale (pt): screen title 30/700, card title 26/700, big number 24–28/700, section 17/600, body 14–16, caption 12–13, tab label 11. Respect Dynamic Type (allowFontScaling, cap at 1.3×).

## Spacing & shape
- Screen padding 20; card padding 14–20; gaps 8 / 10 / 12 / 14 / 16.
- Radius: cards 20–24, inputs/buttons 12–14, chips 999.
- Buttons: height 48 primary, 52 for full-width bottom actions (onboarding mockup), 44 minimum anything tappable. Inputs 48 tall, radius 12.
- Inner cards (e.g. onboarding "Starting estimate"): radius 18, padding 14 × 16. Tokens in `src/theme/tokens.css` (`--button-height-lg`, `--field-height`, `--radius-card-xs`).

## Components (`src/components/`)
- `Card`, `StatTile` (label, value, unit, delta), `MacroBar` (name, current, target, colour), `CalorieRing` (svg, 112 pt), `SegmentedControl`, `SetRow` (set #, last time, kg field, reps field, done toggle), `RestTimer`, `HintCard` (accentSoft), `TrendChart` (v1.2.0: soft accent area under the line, raw dotted grey, accent trend line, larger accent markers for weeks/months, goal dashed blue labelled at its right end (a far-away goal is named under the chart instead), first/last date (month names on Month) and low/high value labels in muted 12 pt; only the selected marker shows over daily dots; at most 365 markers, the selected point white with an accent ring and a dashed guide; tap/drag, ←/→, Home/End to select; a readout line under it. Controls: metric tabs (lime), range 1M–All and Day/Week/Month as quiet segmented controls (white when selected) and a calendar icon button for Custom; a muted ⓘ How to read this beside the value), `ProgressGoal` (name, ETA, bar, sub-line), `TabBar` (5 tabs: Today, Plan, Food, Progress, Me; lucide icons home, dumbbell, utensils, trending-up, user).

## Motion
- Set-done tick: 150 ms scale. PR: subtle confetti-free highlight (accent border pulse once). Respect Reduce Motion.
- Haptics: light impact on set done, success notification on workout finish (`expo-haptics`).

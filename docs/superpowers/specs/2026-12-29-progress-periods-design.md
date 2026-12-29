# Progress: friendlier chart and trend periods — design (v1.2.0)

Date: 29/12/2026. Branch `feat/progress-trend-periods` (stacked on `feat/exercise-preview-sheet`, PR #31). User approved the design in conversation 29/12/2026.

## Intent
The Progress chart feels robotic and is confusing: two lines (daily dots and a smoothed trend), a big number that is the trend without saying so, terse "4 W / 12 W / All" buttons and a tiny legend. The user wants to read progress at a glance and to see trends per day, week and month over 1, 3, 6 months, a year, all time, or custom dates.

## Goals
- A plain-words summary above the chart, e.g. "Down 1.2 kg in the last 3 months · about 0.4 kg a week".
- Grouping **Day · Week · Month** and ranges **1M · 3M · 6M · 1Y · All · Custom**.
- Tap a point to read it ("Week of 21/12 · average 108.1 kg · 5 weigh-ins").
- A friendlier chart: filled area under the line, labelled axes (first/last date, low/high value), larger points for weeks/months.
- **How to read this**: a short explanation per metric, one tap away.
- Same controls on Weight, Waist, Body fat and Strength.

## Non-goals / anti-goals
- No new data or tables; no change to the trend maths (§4 EWMA), the ETA rule or body-fat formula.
- Never present a goal as a single date (ETA stays a range, §goals); never hide that body fat is an estimate.

## Approaches
1. **Group in pure domain code, redraw the chart (chosen).** `src/domain/progressSeries.ts` groups points into day/week/month buckets; `TrendChart` gains area, axes, selection. Testable, no data change.
2. Charting library. Rejected: CLAUDE.md stack says hand-rolled SVG charts; adds weight and an external dependency.
3. Separate screens per period. More taps; the user asked for options on the same view.

## Design
### Rules (ALGORITHMS §19 addendum)
- **Ranges** (inclusive of today): 1M = same day one calendar month ago + 1 day … today; 3M, 6M, 1Y likewise (months by calendar, day clamped to month length); All = everything; Custom = from–to dates chosen by the user (from ≤ to ≤ today; from not before the first data point is allowed but shows nothing earlier).
- **Grouping**: Day = each reading; Week = Monday–Sunday (program weeks start Monday); Month = calendar month. A bucket's value: weight, waist, body fat → mean of the readings in it; strength → best e1RM in it. A bucket shows its count (n readings). Partial first/last buckets are included and labelled by their start date.
- **Weight on Day**: daily dots + EWMA trend line as today; on Week/Month: the weekly/monthly average of weigh-ins as the line (no separate trend line), because averaging already smooths water swings.
- **Summary**: change = last − first value shown (trend on Day, bucket means on Week/Month), over the range; per week = change ÷ (days between first and last point ÷ 7) when ≥ 14 days apart, else no rate. Words: "Down/Up X kg in the last 3 months" (Custom: "between 01/10 and 28/12"); "about Y kg a week". Weight with a goal: "Goal 90 kg · about Jun–Aug 2027 at a steady pace" from the existing `weightGoalEta`. Body fat keeps "estimate ±3–4 %".
- **Defaults**: range 3M; changing the range picks a sensible grouping (1M→Day, 3M→Week, 6M→Week, 1Y→Month, All→Month, Custom→Day if ≤ 62 days, Week if ≤ 366, else Month); the user can still change grouping.

### Screen
- Under the metric tabs: a row of range chips (1M 3M 6M 1Y All Custom) and a segmented Day / Week / Month.
- Custom opens a sheet with two date fields (From, To) and Apply; the chip then reads "01/10–28/12".
- Card: summary sentence (bold change), then the value line "Trend weight (smoothed) 108.3 kg" (Week/Month: "Average this week …"), chart, readout of the selected point, legend in words, **How to read this** (sheet).
- Chart: SVG area under the line, line on top, points (visible for Week/Month, faint for Day raw), goal dashed line with label, x labels first/last date, y labels low/high. Tap/drag selects the nearest bucket; Left/Right keys move selection; a visually hidden list gives every bucket for screen readers.

## Calls made after the builder check (29/12/2026)
- **Weight, Day**: a bucket is one weigh-in day (n = weigh-ins that day, value = mean). The trend line still draws every day; tap/keys select weigh-in days; readout "21/12 · weighed 108.6 kg · trend 108.3 kg". The hidden list lists weigh-in days.
- **Summary is independent of grouping**: change = trend (weight) / reading (others) on the last reading day in the range − the first reading day in the range; per week = change ÷ (days between those two ÷ 7) when ≥ 14 days apart. Bucket points sit at the bucket start clamped to the range start; labels "Week of <Mon>" / "<Mon yyyy>".
- **Rates**: only Weight shows "about Y kg a week". Waist and Strength show the change only ("Down 2.0 cm", "Up 5 kg (best estimated 1RM)"); Body fat shows the change in whole % with "estimate", no rate.
- **Docs**: DESIGN.md's chart description is updated in this branch (area, axes, selection, period controls); ui-reviewer judges against DESIGN.md and this spec, not the old Progress mockup.

## Left to the builder
Component split, exact spacing and colours within DESIGN.md, animation (respect Reduce Motion), test layout. Screens pass ui-reviewer.

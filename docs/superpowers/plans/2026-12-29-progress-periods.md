# Progress periods Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Plain-words summary, Day/Week/Month grouping, 1M/3M/6M/1Y/All/Custom ranges, a friendlier selectable chart and "How to read this" on Progress.
**Spec:** `docs/superpowers/specs/2026-12-29-progress-periods-design.md` (incl. "Calls made after the builder check").

## Global Constraints
Hand-rolled SVG (no chart library); ≤ 365 points drawn; DD/MM dates; no emoji; 44 px targets; Reduce Motion respected; `src/domain` pure and fully tested; ETA stays a range (`weightGoalEta`); body fat always "estimate", whole %.

## Review Focus
1. Month ranges at month ends (31/03 − 1M → 01/03..31/03 clamping) and leap years.
2. A range with one reading or none: no rate, no crash, sensible empty text.
3. Weeks start Monday; a bucket split by the range start.
4. Strength aggregates with max, others with mean.
5. Screen reader: hidden bucket list and Left/Right selection.

### Task 1: `src/domain/progressSeries.ts`
**Produces:** `type Period = '1m'|'3m'|'6m'|'1y'|'all'|'custom'`; `type Grouping = 'day'|'week'|'month'`; `rangeFrom(period, today, custom?: {from,to}): {from: LocalDate|null; to: LocalDate}`; `defaultGrouping(period, custom?)`; `groupPoints(points: {date,value}[], g: Grouping, agg: 'mean'|'max', from: LocalDate|null): Bucket[]` with `Bucket = {start, date, value, n}` (date = start clamped to from); `summarize(points: {date,value}[], minDaysForRate = 14): {first, last, change, days, perWeek: number|null} | null`.
- [ ] Failing tests: 1M on 29/12/2026 → from 30/11; 1M on 31/03/2027 → from 01/03 (28 Feb clamp: 29/03 − 1M → 01/03? use addMonths with clamp; assert exact); 1Y; custom passes through; defaultGrouping table from the spec; week buckets Mon–Sun with mean and n; month buckets; max for strength; first bucket date clamped to from; summarize change/perWeek, < 14 days → perWeek null, 0/1 points → null.
- [ ] Implement, pass, commit `feat(domain): group progress by day, week or month over a range`.

### Task 2: `TrendChart` v2 (`src/components/TrendChart.tsx`)
**Produces:** props `{label, raw?, line, goal?, points?: ChartPoint[] (selectable buckets), selected?: number|null, onSelect?(i), unit, decimals}`; area under line, line, point markers, goal dashed line + label, x labels first/last date, y labels low/high; tap/drag → nearest point; Left/Right on the focused chart; visually hidden `<ul>` listing points.
- [ ] Failing tests (`src/components/TrendChart.test.tsx`): renders area path and axis labels (first/last DD/MM, low/high); clicking/keyboard ArrowRight calls onSelect with next index; hidden list has one item per point.
- [ ] Implement, pass, commit `feat(progress): friendlier chart with axes and point selection`.

### Task 3: Progress screen
Modify `src/features/progress/ProgressScreen.tsx`, `progressText.ts`, `progress.css`; tests `progress.test.tsx`.
- Range chips 1M 3M 6M 1Y All Custom (default 3M); segmented Day/Week/Month (auto from range, changeable); Custom sheet (From/To date inputs, Apply; chip shows "01/10–28/12").
- Summary sentence per metric (weight rate; others change only; body fat whole % "estimate"); value line ("Trend weight (smoothed)" / "Average, week of …"); readout of selected point (weight day: "21/12 · weighed 108.6 kg · trend 108.3 kg"; week: "Week of 21/12 · average 108.1 kg · 5 weigh-ins"); weight goal ETA range line; **How to read this** sheet per metric.
- [ ] Failing tests: default shows 3M + Week and a summary "Down … in the last 3 months · about … kg a week"; switching to 1M selects Day; Custom sheet applies dates and the chip shows them; tapping a point shows its readout; How to read this opens a dialog; body fat summary is whole % with "estimate"; existing tests updated from 4 W/12 W.
- [ ] Implement, pass, commit `feat(progress): trend periods, summary in words and how to read it`.

### Task 4: Docs, reviews, checks
ALGORITHMS §19 (replace the Ranges line), DESIGN.md chart, PRD Progress ranges, CHANGELOG; remove unused `PROGRESS_RANGE_DAYS`/`rangeStart` if no longer used. fitness-domain-reviewer (Task 1 + §19), ui-reviewer (screenshots 320/402), fresh branch review; full checks + e2e; PR into `release/1.2.0` stacked on #31.

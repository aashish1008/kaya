# Exercise preview Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Preview an exercise (figure + how-to) in a sheet from Add exercise and Replace, then pick it there.
**Spec:** `docs/superpowers/specs/2026-12-29-exercise-preview-design.md`

## Global Constraints
44 px targets, no emoji, fits 320–440 pt; the sheet behaves like ConfirmSheet (portal, `inert` on #root, Escape/backdrop close, focus to title and back); tests first.

## Review Focus
1. Picks made before opening a preview are still there after closing it.
2. VoiceOver: row button and Preview button have distinct names; the sheet is a modal dialog.
3. The 3D view loads lazily in the sheet like on Exercise detail (fallback figure first).

### Task 1: Shared figure + how-to (`src/features/exercise/ExerciseHowToView.tsx`)
Extract from `src/features/plan/ExerciseDetailScreen.tsx` the lazy 3D view (+ `ExerciseAnimation` fallback) and the How-to/cues block into `ExerciseHowToView({ exercise })`; Exercise detail uses it. Existing exercise tests stay green. Commit `refactor(plan): share the exercise figure and how-to`.

### Task 2: Preview sheet + Add exercise
Create `src/features/exercise/ExercisePreviewSheet.tsx` (`{exercise, actionLabel, actionPressed?, onAction, onClose}`); Add exercise rows become row + Preview button (`.food-pick`-style grid).
- [ ] Failing tests (`src/features/plan/editDay.test.tsx` area or new `exercisePreview.test.tsx`): Preview Cable fly opens a dialog named Cable fly with "How to"; **Pick this exercise** picks it (Add 1 exercise enabled) and closes; reopening shows **Picked · Remove**; a pick made before previewing is still picked after Close.
- [ ] Implement, pass, commit `feat(plan): preview an exercise before adding it`.

### Task 3: Replace screen
- [ ] Failing test: Replace → Preview a candidate → **Choose this one** selects it (radio checked) and closes.
- [ ] Implement, pass, commit `feat(plan): preview a replacement exercise`.

### Task 4: Docs, review, checks
CHANGELOG bullet; ui-reviewer with screenshots (320/402); full checks + e2e; push; PR into `release/1.2.0` stacked on #30.

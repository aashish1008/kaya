# Preview an exercise before adding it — short design (v1.2.0)

Date: 29/12/2026. Branch `feat/exercise-preview-sheet` (stacked on `feat/swap-workout-days`, PR #30).

**Intent:** on Add exercise (and Replace), see how an exercise is done before picking it, without losing the picks already made. User approved 29/12/2026.

**Approaches:** (1) a preview sheet over the list (chosen: picks stay, one place to look and pick); (2) open the full Exercise page (loses the picks held on the screen; shows plan-only buttons such as Replace).

**Design:**
- Each row on Add exercise and Replace gets a 44 px round **Preview** button (`aria-label="Preview <name>"`); tapping the row still picks it.
- The sheet shows name, muscles, the moving figure (same 3D view with the 2D fallback as Exercise detail) and the how-to (set up, steps, breathe, mistakes; short cues when no how-to).
- Bottom button: Add exercise → **Pick this exercise** / **Picked · Remove**; Replace → **Choose this one** (selects it; **Use this** on the screen still confirms, as today). Close keeps the picks. Escape and the backdrop close it; the screen behind is inert.
- The figure + how-to block is shared with Exercise detail (one component), so both stay the same.

**Left to the builder:** layout details; tests. Screens pass ui-reviewer.

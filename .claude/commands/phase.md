---
description: Run a build phase from docs/BUILD_PLAN.md (usage: /phase 4)
argument-hint: <phase number>
---
Open docs/BUILD_PLAN.md and find "Phase $ARGUMENTS" and its branch in the phase table. Re-read CLAUDE.md (including the Git workflow) and the docs that phase references.
1. Create the branch from the table off an up-to-date main (`git switch -c <branch>`). Never work on main.
2. List the files you will create or change and any open questions; wait for my OK if anything is ambiguous.
3. Implement in small Conventional Commits (one logical change each, imperative lowercase summary ≤ 72 chars, scope from CLAUDE.md, no AI attribution).
4. Run /check and the relevant reviewer agent (fitness-domain-reviewer for src/domain or data, ui-reviewer for screens); fix every BLOCKER.
5. Update CHANGELOG.md under "## Unreleased" (one bullet per user-visible change) and any docs whose behaviour changed; bump package.json to the version in the table (commit `chore(release): v<x.y.z>`).
6. Push the branch and open a pull request to main with a summary, a test checklist, and anything you could not test on a real iPhone. Then tell me to review and merge.

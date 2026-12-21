---
description: Prepare a release of the PWA (orbit-style release flow)
argument-hint: <x.y.z>
---
1. `git switch -c release/$ARGUMENTS` from an up-to-date main.
2. Run /check and `npx playwright test`. Stop if anything fails.
3. Bump package.json to $ARGUMENTS (Semantic Versioning: PATCH = fixes, MINOR = features, MAJOR = breaking storage/backup changes).
4. Move the "## Unreleased" bullets in CHANGELOG.md into a new "## $ARGUMENTS (DD/MM/YYYY)" section with today's date.
5. Commit `chore(release): v$ARGUMENTS` (no AI attribution), push, and open a pull request to main.
6. After I merge, give me the commands to tag main: `git tag -a v$ARGUMENTS -m "kaya v$ARGUMENTS"` and `git push origin v$ARGUMENTS`.

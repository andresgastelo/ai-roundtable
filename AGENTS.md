# Rules for every AI working on this project

This project is worked on by several AIs (Claude, ChatGPT/Codex, Gemini, and others) and by people.
Any of them must be able to stop at any moment and have another one pick up the work.
These rules apply to every AI, whichever tool you are running in.

## When you start
1. Read `HANDOFF.md` (the current state and the next steps).
2. Read the last few entries of `WORKLOG.md`.
3. Read `ENGINEERING_STANDARDS.md` and apply those 50 skills to everything you build. Update its status table when you change something.
4. Then do the work.

## While you work
- Log as you go, not only at the end. After each meaningful step, such as a change, a decision, a test or a blocker, add or update your entry in `WORKLOG.md`.
- Commit and push small, frequent commits, so nothing lives only on one machine or inside one AI's chat.
- Write for a reader who has never seen your chat. Spell out file names, commands and reasons. Never write "as discussed".

## Quality gate before every push
- `npm test` passes. Add a test for every new feature and every bug you fix.
- For a change users will notice: bump `version` in package.json (semantic versioning) and add a line to `CHANGELOG.md`.

## Programs omniAI works with
Add or change one only in worker/programs.js; the installer, Connect AIs and the Windows check in build.yml all read it.

## After every release (owner's rule)
Before telling the owner "ready for outside testing": hunt for bugs yourself (read the new code again as an attacker and as a beginner, use the app at random and at its limits, measure), find at least one thing to improve, fix it, and release that.

## Who may push
- In a user's project: only the user's own click in omniAI.
- omniAI's own code: the owner's click, or `worker/release.js` when the owner switched on "release the update by itself". Never weaken a check in `release.js`, `publish.js`, `operator.js` or `gitsafe.js` to get something through.

## Before you stop (or every ~30 minutes on long work)
1. Rewrite `HANDOFF.md` so it is true right now (template below).
2. Make sure your `WORKLOG.md` entry is complete.
3. Commit and push. Work that is not pushed is not handed off.

## WORKLOG.md entry format (newest at the bottom, never delete old entries)
```
## YYYY-MM-DD — <AI name / tool> — <one-line task>
- Asked: what the person asked for, in their words if short
- Did: what changed (files, commits)
- Verified: what was tested and how; what was NOT tested
- Open: unfinished items, blockers, questions for the person
```

## HANDOFF.md must always contain
- What the project is (2–3 lines)
- Current state: what works, what is untested, what is broken
- Next steps, in order
- How to run and test it
- Decisions already made, and why (so nobody redoes them)
- Where things live (repos, branches, key files)
- A "starter prompt" a person can paste into any AI to continue

## Never put in these files
API keys, passwords, tokens, or other secrets.


## Publishing a new version (when the user asks, e.g. from omniAI's "🧬 Improve omniAI")
1. Run `npm test`; everything must pass.
2. Raise `version` in package.json (for example 0.5.0 → 0.5.1) and add a `## <version> — <date>` section at the top of CHANGELOG.md in plain words.
3. Commit, then `git push` (omniAI saves each AI's changes as commits; the push uses the user's own GitHub sign-in).
4. Start the release: `gh workflow run publish.yml --repo andresgastelo/ai-roundtable --ref main` (needs the GitHub CLI signed in: `gh auth login`). It tests, builds and publishes.
5. Tell the user: when the workflow finishes (`gh run list --workflow publish.yml --limit 1`), click the version number at the top left of omniAI, then ⬆ Update now.
Never publish without the user asking. Never put keys or passwords in the repo.

## New or changed text on the screen
omniAI exists in English, Spanish and Chinese. After changing any text people see, run `node --expose-internals scripts/i18n-extract.js --missing es` (and `zh`) and add the translations to `public/lang/es.json` and `zh.json`. Text only AIs or code read goes in `scripts/i18n-skip.json`. Terms to keep: la IA / las IA, IA revisoras, Modo trabajo, Guía, Subir, Hazlo por mí; 工作模式, 执行者, 审查者, 推送, 简报, 帮我操作. `test/i18n.test.js` fails when one is missing. New safety words in `worker/operator.js` need all three languages.

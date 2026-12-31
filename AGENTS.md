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

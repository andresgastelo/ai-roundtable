# omniAI — work log

Append-only. Newest entries at the bottom. Format and rules: see `AGENTS.md`.

## 2026-12-30 — Claude (Claude Code, cloud) — build the app
- Asked: "an app that connects ChatGPT, Gemini and Claude, so when I talk to the AI, all AIs are aware of what I typed"
- Did: built a Node server with a single-page UI and shared transcript; "take turns" and "all at once" modes (commit d09c3b7). Created the private repo andresgastelo/ai-roundtable.
- Verified: context building with a unit check; UI in headless Chromium with stand-in replies. Not tested with real APIs (no keys).
- Open: none.

## 2026-12-30 — Claude — add Muse, rename to omniAI
- Asked: add Muse if possible; the app's name is omniAI.
- Did: added Muse through the Meta Model API (OpenAI-compatible, https://api.meta.ai/v1) (b1ac4f8); renamed the UI and docs to omniAI (db77409).
- Verified: UI test with four stand-in AIs, each seeing the earlier replies.
- Open: the Muse model ID needs confirming against the Meta dashboard.

## 2026-12-30 — Claude — use subscriptions instead of API keys
- Asked: "I don't want to use API keys, I want to use my accounts"
- Did: account mode that runs the official CLIs (claude / codex / gemini) signed in with the person's accounts (45561d7). README Option A explains the setup.
- Verified: stand-in CLIs got the full conversation. The real Claude CLI replied. Real codex and gemini, not signed in, gave clear errors.
- Open: first real run with the person's signed-in Codex and Gemini.

## 2026-12-31 — Claude — handoff system so any AI can continue
- Asked: log all work so that Gemini, ChatGPT or any AI can pick it up if Claude is unavailable.
- Did: added AGENTS.md (shared rules, read by Codex), GEMINI.md (read by Gemini CLI) and CLAUDE.md (read by Claude Code), all pointing to the same rules. Added HANDOFF.md (current state and a starter prompt) and this WORKLOG.md, backfilled from the git history.
- Verified: files committed and pushed to main.
- Open: none.

## 2026-12-31 — Claude — keep work in this repo; AIs talk to each other; Muse via account
- Asked: no API keys; one chat where all AIs (Claude, ChatGPT, Gemini, Muse) hear the user and communicate with each other; keep all work in the omniAI repo only.
- Did:
  - Reverted the handoff files I had briefly added to cabinas-strike, whose content is now identical to before.
  - Added "Then discuss" rounds (0–3) where the AIs reply to each other, plus a Stop button.
  - Added Muse through Muse Code, using a command set by the user (`MUSE_CLI_COMMAND`).
  - Updated README, .env.example and HANDOFF.
- Verified: headless browser with four stand-in CLIs. Each AI got the earlier replies in order, and the discussion round got the full history. Found and fixed a quote bug in the DISCUSS string, which had broken the page.
- Open:
  - Muse Code's real one-shot flag is unverified; its docs were blocked on this network.
  - No real signed-in run of Codex, Gemini or Muse yet.

## 2026-12-31 — Claude — package as a program to download
- Asked: "make this into an executable for me to run on my computer"; they can test after 5 p.m.
- Did:
  - Added build.js (Bun --compile) building Windows, Mac (Apple chip and Intel) and Linux programs.
  - server.js: the page is built in when packaged, .env is read next to the program, the browser opens automatically, a free port is picked, the console shows each AI's connection status, and common CLI folders are added to PATH.
  - Added START-HERE.txt and a GitHub Actions workflow that rebuilds and uploads the zips on every push.
  - Creating a GitHub Release was refused for this session type, so the zips were also sent to the person directly in the chat.
- Verified: the Linux program, run from its own folder with .env beside it, passed the browser test with stand-in AIs and returned a real Claude reply.
- Open: the Windows and Mac programs are untested on real machines, and unsigned (expect security warnings). The first Actions run needs checking.

## 2026-12-31 — Claude — sign-in screen and any combination of AIs
- Asked: anyone who downloads the app must be able to sign in with their own ChatGPT, Gemini, Claude and Muse accounts, and use any combination of them.
- Did:
  - Added a "Connect AIs" screen (status, Install, Sign in, Sign out, opened in a terminal window) with /api/setup endpoints.
  - The chosen AIs are remembered.
  - POSTs require the x-omniai header.
  - Updated START-HERE.txt and README, and rebuilt the programs.
- Verified (headless browser, real CLIs installed in the cloud box):
  - The statuses were correct: Claude connected, ChatGPT needs sign-in, Muse not installed.
  - The Sign in button responded.
  - Chatting with only Claude and ChatGPT asked only those two. The choice survived a reload. A POST without the header was refused.
  - Fixed a bug where the checkboxes reset to all AIs after closing the Connect screen.
- Open:
  - Terminal windows opening on real Windows and Mac is untested.
  - Muse sign-in status is unknown.

## 2026-12-31 — Claude — top-50 engineering skills applied; versioning and updates
- Asked: "make sure this app updates; look for the top 50 app development, app engineering, solutions architect skills, and apply them to yourself".
- Did:
  - ENGINEERING_STANDARDS.md: 50 skills, each with how it applies to omniAI and its status. AGENTS.md now requires every AI to apply them, with a quality gate (tests, semver, changelog).
  - Implemented the gaps: package.json (v0.2.0), the version in the UI and at /api/version, an update check at /api/update, CHANGELOG.md and ARCHITECTURE.md.
  - Hardening: request size limit, JSON validation (400), timeouts on API calls, a Host-header check against DNS rebinding, the omniAI.log troubleshooting log, and a history cap (MAX_HISTORY_ROUNDS=30).
  - Accessibility: aria-live on the chat log, labels on inputs.
  - Tests: 11 tests (test/), run in CI before the build; the Bun version is pinned in CI.
- Verified: `npm test` 11/11. One test failed at first because fetch() ignores a custom Host header; the test now uses http.get. The rebuilt Linux program was checked.
- Open:
  - Updates need a public release source (see HANDOFF).
  - Windows and Mac are still untested.
  - E2E browser tests are not in the repo yet; no formatter; programs unsigned.

## 2026-12-31 — Claude — updates, option A (public repo plus releases)
- Asked: the person chose option A (make the repo public, publish releases).
- Did:
  - Scanned the full git history before publishing: no keys, passwords or personal emails; all commits are authored as Claude <noreply@anthropic.com>.
  - Tried to make the repo public: refused for this session type ("Repository settings writes are not permitted"). The person does it in Settings.
  - Added .github/workflows/publish.yml, run by hand: tests, build, then publish a GitHub Release.
  - README: download from Releases; how to publish a new version.
- Verified: workflow YAML parses; the release-notes extraction was checked locally against CHANGELOG.md.
- Open: the person makes the repo public and runs "Publish release" for v0.2.0; then confirm the in-app update banner against a later version.

## 2026-12-31 — Claude — solution design, v0.3.0 features, redesign
- Asked:
  - Act as a top solutions engineer: design the solution, its features, challenges and mitigations, and implement them.
  - Then, along the way: let AIs listen without replying; add Antigravity, Codex and Claude Code; make it beautiful and easy to use.
- Did:
  - SOLUTION_DESIGN.md.
  - Built all P0 features: saved chats, Replies/Listening/Off per AI, @mentions, Combine answers, team instructions, retry, copy, export, response times, API retry with backoff, diagnostics, prompt-injection guard in the system prompt.
  - Added Antigravity as a fifth AI and opt-in Work mode.
  - Full visual redesign: welcome screen, team bar, sidebar, avatars, modern dialogs.
  - Version 0.3.0, CHANGELOG, README, standards and HANDOFF updated. CI now runs the browser tests.
- Verified:
  - 29/29 tests (unit, server with stand-in CLIs, and 9 browser tests).
  - Screenshots of welcome, chat, Connect AIs, Settings and Work mode checked visually.
  - Fixed along the way: the Off icon rendering, the team bar wrapping, `_italic_` text, and test selectors.
- Open:
  - Real `agy`, real Work-mode runs, and Windows/Mac are untested.
  - The update banner needs the repo public plus a release.

## 2026-12-31 — v0.4.0: accounts, creative tools, usage limits, easier install (Claude, cloud session)
- Asked:
  - Enterprise-ready polish; several accounts per AI (mine, my brother's, a company's).
  - Blender, Unreal Engine and Meshy integration so "make a game" makes assets and uses those tools.
  - Pause when a usage limit hits, keep everyone informed, resume by itself; option to buy more usage; double-click and it works.
- Did:
  - Extra accounts with separate sign-in folders (CLAUDE_CONFIG_DIR, CODEX_HOME, GEMINI_CLI_HOME), UI in Connect AIs, @name mentions.
  - Meshy (official CLI, browser sign-in, credit cap), Blender and Unreal detection, tool cards, Settings switches, tool instructions in the Work-mode prompt, Unreal option for team projects.
  - Usage-limit pause/resume/hand-off with notes to every AI; billing-page buttons (no card handling in omniAI, by design).
  - Install without Node.js (winget / private Node in ~/.omniAI); Claude via Anthropic's installer.
  - Version 0.4.0; CHANGELOG, README, START-HERE, HANDOFF, SOLUTION_DESIGN updated.
- Verified:
  - 48/48 tests: unit, server with stand-in CLIs (including Meshy and Blender stand-ins, limit errors and extra accounts), 14 browser tests.
  - The private Node install ran on a clean Linux home and installed the real Meshy CLI.
- Open: see HANDOFF "Next steps" item 0 (real-machine checks).

## 2026-12-31 — v0.5.0: first real Windows run, Gemini Neon, git collaboration, self-improvement, one-click update (Claude, cloud session)
- Asked (after testing on Windows): fix Gemini, add Gemini Neon (in both pickers), fix Claude/Muse linking, git collaboration among the AIs, talk to Antigravity and let it improve omniAI with ChatGPT and Muse giving feedback, an in-app update button, update the app through the app with its AIs, and AIs that proactively keep improving it.
- Did: see HANDOFF v0.5.0 and CHANGELOG 0.5.0. Repo made public by the person (via Muse); v0.4.0 published by the person's workflow run.
- Verified: 56/56 tests; Muse Code 1.5.5 commands checked on the real binary here; screenshots of Connect, pause, and the Improve banner.
- Open: Windows checks listed in HANDOFF item 0.

## 2026-12-31 — v0.5.1: Windows fixes from the second real run, free models, attachments, usage on hover (Claude, cloud session)
- Asked (screenshots from Windows): Muse "installed but can't sign in"; Claude only works with a paid plan, wants free models too; add images; then: upload files, see usage limits on hover; Blender and Unreal are installed but omniAI says install, make sure the AIs can use them. Also approved Projects mode phases A–E (drag to reorder, create the sandbox repo, verify on both cloud and PC).
- Found:
  - `loadSetup` badge bug: a stray `if (retired) … else 'Installed'` overrode every badge.
  - Muse's Windows installer (read from dev.meta.ai/install.ps1) installs `muse.cmd` in `%LOCALAPPDATA%\Programs\muse` and edits the *saved* user PATH, which omniAI (already running) never saw.
  - Windows paths with spaces (user names like "John Smith") were passed unquoted to Codex/Muse through cmd.exe.
- Did:
  - Fixed the badge chain, added Muse/Ollama install dirs to PATH and `refreshWinPath()` (reads HKCU/HKLM PATH via `reg query`) on every setup/providers check.
  - Ollama provider over its local HTTP API (`/api/tags`, `/api/chat`, images as base64), "Get a free model" = `ollama pull gemma3:4b`.
  - Attachments: `files[]` on /api/reply (limit 40 MB body, 8 files, 20 MB each), text inlined, images per app (`codex -i`, `muse --image`, Claude `--tools Read`, Gemini `--include-directories`, APIs natively), names sanitized, paths quoted on Windows.
  - `/api/usage?id=` with per-AI counters in `~/.omniAI/usage.json` and `muse usage` text; hover tooltip.
  - Blender/Unreal detection via LauncherInstalled.dat, Builds registry key, .blend file association, drives C–J, Steam, Store; `/api/tools/path` with a native folder picker (PowerShell / osascript / zenity) saved in `tool-paths.json`.
- Verified: 63/63 tests (new: attachments, usage, Blender location, Ollama with a stub server, Connect badges, 📎 in the browser, usage hover); screenshots of composer/tooltip and Connect checked.
- Not verified live: Ollama on a real PC, Muse sign-in on Windows, Blender/Unreal detection on the person's PC, image reading by each real app.

## 2026-12-31 — v0.6.0: Phase A (speaking order), files to the AIs that can read them, agentic chat (Claude, cloud session)
- Asked: approve Projects-mode phases A–E (drag to reorder; create the sandbox repo; verify on cloud and PC); "upload files and whichever AI can read it responds" (enterprise use); "chat agentic if the AIs allow it".
- Did:
  - Created private `andresgastelo/omniai-sandbox` (for Milestone 1 live checks).
  - Phase A: `DEFAULT_SPEAKING`, per-chat `order/rounds/consolidate/agentic`, `applyOrder/setOrder/moveMember`, drag + Alt+arrows, `ordered(ids)` per round (snapshot), `CONSOLIDATE` round (kind 'consolidate'), `retryOrContinue()` for interactive rounds.
  - Files: `omni.fileKind/canRead/READS` in lib.js; sendMessage routes non-text files to capable AIs; server `officeText()` (own zip reader `unzipEntries`, zip-bomb budget) for docx/xlsx/pptx/odt/ods/odp.
  - Agentic chat: `agentic: off|look|run` + `chatId` on /api/reply; chat folder `~/.omniAI/chat-files/<chatId>`; per-app flags (Claude tools list incl. WebSearch/WebFetch, Bash only at run; Codex workspace-write sandbox in the folder; Gemini auto_edit/yolo; agy skip-permissions only at run; Muse --workspace); `/api/chatfiles` lists/opens the folder.
- Verified: 68/68 tests (new: order/drag/keyboard/snapshot/sum-up, Retry/Continue, PDF routing, agentic flags, docx extraction, fileKind/canRead); screenshot checked.
- Honest limits: which formats each real app opens (READS) is from their docs, not yet tried live; Codex web search not enabled (flag unverified); agentic "run" is only sandboxed for Codex.

## 2026-12-31 — v0.7.0: Projects mode (phases B–D) (Claude, cloud session)
- Did:
  - Phase B: `worker/process.js` (no-shell spawn, cross-spawn style cmd.exe escaping for .cmd/.bat, `killTree` with taskkill /T or process groups, turn registry, `/api/turn`, `/api/turn/stop`, network replies abortable), reviewer 'read' access, `caps()` badges, `/api/workspace/test`.
  - Phase C: `worker/projects.js` (projects.json/tasks.json, worktrees under ~/.omniAI/worktrees, fetch base, `permissionFor` enforced in `taskTurn`, checkpoints/restore/squash, `runTests` with logs, Chat-Diff Fallback `proposePatch/applyPatch`, `aiEnv()` strips GitHub credentials from AI turns).
  - Phase D: `worker/publish.js` (target/approve/publish, approval bound to repo/base/branch/SHA, secret scan, `git push origin <sha>:refs/heads/<branch>`, `gh pr list/create` idempotent, compare URL without gh, no PR for non-GitHub remotes).
  - UI: 📁 Projects dialog, task bar (phases, implementer, tests, restore, checkpoint, patch box), diff dialog, Push / Open PR dialog; task chats route turns to /api/task/turn.
- Verified: 84/84 tests including Projects flow through the server and the real page with real git (local practice remote): two projects, single-driver implement, implementer swap revokes writes, read-only reviewers, squash, approval invalidation, secret block, exact push, retry.
- Not yet verified live with real accounts: the person will test on Windows (Antigravity on their own plan as implementer); cloud Codex/Muse sign-in codes were not approved yet.

## 2026-12-31 — v0.8.0: fixes from Muse's live Windows test (Claude, cloud session)
- Asked: fix the Critical/High/Medium items from Muse's v0.7.0 test report; workflow must work without Claude (no paid Claude plan); sign in to GitHub and make/update apps from omniAI; a full feature list.
- Live results recorded (the owner's Windows PC, v0.7.0, auto-updated from 0.5.0 via Update now): **ChatGPT ✓ live, Gemini ✓ live (through Antigravity), Antigravity ✓ live**; Claude not used (no paid plan, expected); Muse not signed in (needs a Meta Model API plan); Ollama not installed. Projects flow was **blocked** at "Get from GitHub" (gh not signed in, private sandbox repo).
- Did:
  - `projects.githubStatus()` (`gh api user`), `whyGithubRefused()` (no gh / not signed in / no access), `createGithubProject()` (`gh repo create <user>/<name> --private --add-readme`, then clone); TaskError carries `github: true`.
  - Routes `GET /api/github`, `POST /api/github/login` (terminal: `gh auth login --web` + `gh auth setup-git`; winget GitHub.cli on Windows, brew on Mac), `POST /api/projects/new`. Windows PATH extra: `%ProgramFiles%\GitHub CLI`.
  - `systemPrompt(me, present, instructions, { brief, turn })` + `appGuide(turn)`; `buildMessages(..., userName)` labels `[User: name]` and notes trimmed rounds; Windows agy trim keeps all instructions.
  - UI: GitHub row + New app in Projects; 📌 Brief dialog (chat.brief, sent as `brief`); Settings "Your name" (`round.by`, `userName`); live dots (`setLive`); `omni.isPass` + early stop; `signInSkip`; Gemini "Runs through Antigravity"; Antigravity connected after a reply (usage.json).
  - FEATURES.md.
- Verified: 94/94 tests (new: test/github.test.js with a stand-in gh, prompt/brief/name tests, isPass, browser tests for early stop, brief, name, live dots, sign-in skip, GitHub row).
- Not verified live: the GitHub sign-in window on Windows, New app, and the full Projects flow with ChatGPT/Gemini/Antigravity (next live check).

## 2026-12-31 — v0.8.1: fixes from the second live Windows test (Claude, cloud session)
- Live results (Muse, person's the test PC, v0.8.0): **ChatGPT ✓, Gemini ✓ (through Antigravity), Antigravity ✓**; Claude no (no paid plan, expected); Muse not signed in; Ollama not installed. Confirmed live: all-AI round with pinned brief and app awareness, PASS early stop, @mention + text attachment, 🤖 Agents making a file (verified on disk), Settings/your name, Copy diagnostics, Export, Improve omniAI dialog, Unreal detection (UE_5.9), Meshy ready. npm test on Windows: 67 pass, 27 skipped (shell-script stand-ins), 0 fail.
- Blocked live: everything GitHub/Projects (5.1–5.10), because Sign in to GitHub answered "not found" and Git/gh are not installed on that PC.
- Root cause: `/api/github/login` was inside the POST block that only matched `/api/projects/` and `/api/task/` → 404. The v0.8.0 browser test only checked the row, not the click.
- Did: route fixed; login installs Git.Git and GitHub.cli with winget when missing, sets PATH in that window, `gh auth login --web`, `gh auth setup-git`; UI polls /api/github every 5 s; `needGit()` in add/clone; PATH extra `%ProgramFiles%\Git\cmd`; `removeQuietly()` for temp folders (EBUSY); Blender: uninstall registry, App Paths, portable folders, winget install; Settings tool switches show "not set up"; Chat files without alert; export file name with date; `OMNI_NO_TERMINAL` for tests.
- Verified: 96/96 tests (new: Sign in route + click in the browser, no-Git messages).
- Not verified live: the Git/GitHub install window on Windows and the full Projects flow (next check).

## 2026-12-31 — Milestone 1 PASSED live; v0.8.2 (Claude, cloud session)
- Live results (Muse driving, person clicking; the test PC, Windows, v0.8.1 updated in-app from 0.8.0):
  - GitHub: Sign in to GitHub installed Git + GitHub app, signed in as andresgastelo.
  - Projects: Get from GitHub andresgastelo/omniai-sandbox ✓. Task 1 "Add hello.txt": Plan (PASS early stop) → Implement by **Antigravity** → Review by ChatGPT + Gemini on candidate 2efa449 → tests passed → approved exact SHA → pushed → **PR #1** https://github.com/andresgastelo/omniai-sandbox/pull/1. Task 2 "Add CONTRIBUTING.md": Implement by **Gemini** (via Antigravity) → Review by ChatGPT + Antigravity on fff2d52 → tests → **PR #2** https://github.com/andresgastelo/omniai-sandbox/pull/2. ✨ New app omniai-test-hello created (private) and listed.
  - Implementer swap ChatGPT/back worked. Export with date, Chat files "Empty so far", Settings "(not set up yet)" confirmed. No EBUSY / Failed to fetch.
  - AIs live: ChatGPT, Gemini (via Antigravity), Antigravity. Claude no (no paid plan), Muse no (no Meta plan), Ollama not installed. Meshy ready, Unreal UE_5.9 found; Blender not installed (winget install cancelled at the admin prompt, exit 1602).
- Issues seen: a reviewer hit a git "gitfile" error and "approval pending" for ~96 s before finishing; no swap message; Run tests without a command used an alert; Settings checkbox for missing tools still enabled.
- Did (v0.8.2): native reviewers get the diff in the message and are told not to run git; Codex reviewer `-c approval_policy="never"` (accepted by codex-cli 0.180 exec); swap note in chat + round notes; inline test-command prompt; tool switches disabled (choice kept).
- Verified: 96/96 tests.
- **Milestone 1 is complete. STOP: waiting for the person's OK before Milestone 2.**

## 2026-12-31 — v0.8.3: CRITICAL — updates could brick omniAI on Windows (Claude, cloud session)
- Found live ( the test PC, Windows 11): in-app update 0.8.1 → 0.8.2 replaced the program, then **Smart App Control blocked the new unsigned omniAI-windows.exe** ("could not verify its publisher"; no Allow button). omniAI was dead after updating. Muse's npm test on that PC: 69 pass / 0 fail / 27 skipped. The v0.8.2 retest (swap banner, review times, test-box highlight, Blender switch, Step 3 features, AI top 5) was blocked and is still unverified.
- AIs live in the last test: ChatGPT ✓, Gemini ✓ (via Antigravity), Antigravity ✓; Claude and Muse need sign-in (expected: no paid plans).
- Root cause: the old updater swapped the .exe first and only then started it; nothing checked that the new program could run, and nothing put the old one back.
- Did:
  - `--version` flag (prints and quits, before anything starts).
  - `installUpdate`: download → `probeVersion(fresh, latest)` (spawn `--version`, must print the expected version within 60 s) → only then rename exe→.old and new→exe. A failed probe returns 409 `{blocked:true}` with `SAC_HELP`, leaves files untouched, sets `lastUpdateError`.
  - `restartInto`: starts the new version with `OMNI_STRICT_PORT=1` on the same port and waits up to 45 s for `/api/version`; if it never answers, renames exe→.failed, .old→exe, and listens again with `lastUpdateError` ("went back to …").
  - `.old` is no longer deleted on start (backup until the next update).
  - Source installs (git checkout): Update now = `git pull --ff-only` + restart with the same node and arguments.
  - UI: `/api/update.lastError` shown as a banner with a link to README#smart-app-control.
  - START-HERE.txt / README: "Smart App Control" — run with Node.js (signed) from a git clone; desktop shortcut to node.exe.
  - Release checklist enforced in publish.yml: build (tests) → **windows-update-check** (windows-latest: build an old 0.0.1 copy and a never-starting copy with `OMNI_BUILD_VERSION` / `OMNI_BUILD_NOSTART`, then `node test/update-check.js`: fresh start, blocked update refused, good update on the same port with .old, rollback) → release. Test hooks: `OMNI_UPDATE_FEED`, `OMNI_BUILD_ONLY`, `OMNI_BUILD_OUT`.
- Verified: 97/97 tests; test/update-check.js passed all 4 checks with Linux builds in the cloud; the Windows run happens in the publish workflow.
- **Not done (needs the owner):** code signing. Options: Azure Artifact Signing (formerly Trusted Signing; Basic ≈ US$9.99/month, identity validation; individual eligibility has been limited to some countries) or SignPath Foundation (free for OSI-licensed open source; the repo has no LICENSE yet; certificate is issued to SignPath Foundation as publisher). Smart App Control allows apps signed by a CA in Microsoft's Trusted Root Program (RSA, not ECC). Not tested: Smart App Control itself (GitHub's Windows runners don't run it) — needs a Windows 11 PC with it on, after signing.

## 2026-12-31 — v0.8.4: GPL-3.0 license and free code signing prepared (Claude, cloud session)
- Asked: free code signing only ("i dont want to pay anything right now"); license chosen by the owner: **GPL-3.0**.
- Did: LICENSE (GPL-3.0 text from SPDX license-list-data), package.json `"license": "GPL-3.0-only"`, README License section, CODE_SIGNING_POLICY.md (what is signed, roles, approver = owner, privacy, SignPath attribution). publish.yml: `build` also uploads `windows-exe` (artifact id output); new `sign` job (signpath/github-action-submit-signing-request@v1) runs only when repo variable SIGNPATH_ORGANIZATION_ID is set; `windows-update-check` and `release` use the signed program when signing ran, check `Get-AuthenticodeSignature` is Valid, and run after a skipped `sign`.
- Not verified: the `sign` job itself (needs SignPath approval and settings). Workflow parses; the skipped path is exercised by this release.
- Owner's steps to finish: apply at SignPath Foundation; once approved, set repo variables SIGNPATH_ORGANIZATION_ID, SIGNPATH_PROJECT_SLUG, SIGNPATH_POLICY_SLUG and secret SIGNPATH_API_TOKEN; publish; test the signed .exe on the Windows 11 PC with Smart App Control on.

## 2026-12-31 — v0.8.5: open-source community setup (Claude, cloud session)
- Asked: make omniAI available to everyone, let people improve it and share back, help it become popular.
- Did: CONTRIBUTING.md, CODE_OF_CONDUCT.md (Contributor Covenant 2.1 from EthicalSource; contact = GitHub private report), SECURITY.md, .github/ISSUE_TEMPLATE (bug_report.yml, feature_request.yml, config.yml → Discussions + private security report), .github/pull_request_template.md, README front page (pitch, audiences, highlights, contribute, roadmap). `shareable()` masks home folder, user name and key-like strings in /api/diagnostics (test added).
- Could not do from this session (proxy refuses repo settings writes): repo description/topics, enabling Discussions, private vulnerability reporting. The owner does these in GitHub Settings (steps given in chat).

## 2026-12-31 — v0.8.6: Node.js install is the official Windows path; one-step signing (Claude, cloud session)
- Asked: SignPath applied (reply pending, don't wait). Make the Node.js install the official Windows path (one-click: Node if missing, omniAI, desktop shortcut, start, open browser; no unsigned exe as primary); keep the exe but label it; updates must never brick (keep old, roll back); SignPath behind secrets so turning it on is one step; root-cause the failed workflows of Dec 31 12:44 AM; ship v0.8.6.
- **Root cause of the failed runs at 26a04ec (Build + Publish release, both ~38 s, failed at "Run tests"):** `test/github.test.js` assumed the GitHub CLI (`gh`) was not installed, to test the "no gh" message. GitHub's ubuntu runners come with `gh`, so the real one was found and the expected "not installed" state never happened. Fixed in 8c41a7f (the test runs with an isolated PATH holding only git/sh/cat and a stand-in `gh` where needed); both workflows passed at 8c41a7f and every release since. No app code was wrong; nothing broken was published (the publish run stopped before building).
- Did:
  - `install/install.cmd` (winget OpenJS.NodeJS.LTS if node missing → curl install.js from main → node) and `install/install.js` (latest release zipball → `versions/<v>`, `current.txt`, `launch.js`, desktop + Start menu `omniAI.cmd`, start, open browser; rerun = repair). Root: `%LOCALAPPDATA%\omniAI` (Windows), `~/.local/share/omniAI` (others).
  - server.js: `INSTALL_ROOT` mode; `installVersion()` (unpack beside, probe `--version`, switch current.txt, `previous.txt`, rollback hook used by `restartInto`); already-running detection on the default port (opens it, no second copy on another port → no "missing chats"); old versions other than current/previous cleaned 60 s after start; `OMNI_START`; Windows unpacking uses `%SystemRoot%\System32\tar.exe` (Git Bash's GNU tar can't read zip and treats `C:` as a host).
  - `SAC_HELP` and the update-problem banner point to the one-line install.
  - publish.yml: `build` reports whether the SignPath secrets exist (`signing` output); `sign` runs only then (org id from secret, slugs default `omniAI` / `release-signing`, overridable by variables); new `windows-install-check` job (windows-latest, `node test/install-check.js`) required for `release`; release attaches `omniAI-install.cmd`; notes put the Node.js install first and label the exe "Smart App Control may block it".
  - README / START-HERE.txt / FEATURES / CODE_SIGNING_POLICY / ENGINEERING_STANDARDS / HANDOFF updated.
- Verified: npm test 98/98; `node test/install-check.js` 5/5 on Linux (fresh install + shortcut start, broken update refused, good update same port with data and old version kept, never-starting update rolled back). Windows run: in the publish workflow.
- **Not verifiable in CI:** Smart App Control (GitHub's Windows runners don't run it). Needs the person's Windows 11 PC with SAC on: fresh Node.js install, update, chats still there.

## 2026-12-31 — v0.8.7: code signing on/off switch (Claude, cloud session)
- Owner's standing order: ship small versions continuously; Node.js install stays the official Windows path until signing lands; SignPath wired behind secrets + a switch, disabled; on approval the owner adds the token, Claude flips the switch, the next release is signed, Smart App Control ON test (fresh + update), then the signed exe becomes the primary download.
- Workflows: all green before starting (last failures were 26a04ec, fixed in 8c41a7f).
- Did: `.github/signing.json` (`signing: false`, `signedExeIsPrimary: false`); `scripts/release-config.js` reads the switch and whether the two secrets exist (switch on + secrets missing stops the release); `scripts/release-notes.js` writes the notes (Node.js first + exe labelled, or signed exe first once `signedExeIsPrimary`); publish.yml uses both (`--notes-file`). CODE_SIGNING_POLICY.md has the 3 steps.
- Verified: `test/release-config.test.js` (6 tests: off even with secrets, on + secrets, on without secrets fails, switch file valid, both note orders, real CHANGELOG section); full suite below in the commit/report.

## 2026-12-31 — v0.8.8: installer and update check hardening (Claude, cloud session)
- v0.8.7 published (6065b87): build, windows-install-check, windows-update-check, release all ✓; sign skipped (switch off).
- Did: `latestRelease(apiUrl, pageUrl)` in server.js (exported) and `latestTag()` in install/install.js: on API 403/429 (anonymous limit 60/hour per IP) read the tag from the `github.com/<repo>/releases/latest` redirect (`redirect: 'manual'`), and build the fixed download URLs (`releases/download/<tag>/<asset>`, codeload zip). install.cmd: checks Node ≥ 18 (`node -e`), runs `winget install OpenJS.NodeJS.LTS` to update an older one, re-checks, clear message if still too old. publish.yml windows-install-check: new steps run the real one-line install with cmd on windows-latest (OMNI_NO_START, temp root/desktop) and start the installed launch.js and wait for /api/version to equal current.txt.
- Verified: npm test 107/107 (new test/release-feed.test.js: API ok, 403 → page redirect with download links, 404/429 with no tag → no release); install-check 5/5 on Linux. The old-Node path in install.cmd is not exercised in CI (the runner has Node 22).

## 2026-12-31 — v0.8.9: Smart App Control block screen again; enterprise path (Claude, cloud session)
- v0.8.8 published (eb2667c): all jobs ✓, real one-line install on windows-latest installed 0.8.7 and it answered.
- Reported (photo the test PC): double-clicking `Downloads\omniAI-windows\omniAI-windows.exe` → "Smart App Control blocked an app that may be unsafe". Folder also had omniAI-windows.exe.old and .v0.7.bak (the in-place exe install). Expected: the .exe is unsigned; SignPath is pending. Owner: hold signing, but needs something that runs today, enterprise-ready.
- Found: Microsoft's support page "Smart App Control has blocked an app with a dangerous file extension" lists .bat/.cmd from the internet as blocked, so the v0.8.6 advice "download omniAI-install.cmd and double-click it" could be blocked too. The pasted curl line is not affected (curl adds no Mark of the Web; cmd.exe, curl, node are signed).
- Did: release notes/README/START-HERE/FEATURES offer only the pasted line; omniAI-install.cmd no longer attached; Windows zip renamed `omniAI-windows-unsigned.zip` (unless signedExeIsPrimary); `SHA256SUMS.txt` attached; ENTERPRISE.md (Node.js deploy via Intune/ConfigMgr/GPO, silent, pinned, managed updates, network, hashes, App Control for Business hash rules); install.js `OMNI_INSTALL_VERSION`; server `OMNI_UPDATES=off` (no update offered, install route 403, app says "managed by your organization").
- Verified: test/managed.test.js, release-notes test (never offers the .cmd); totals in the release report.
- Not verifiable here: Smart App Control itself; the owner runs the pasted line on the PC.
- First v0.8.9 publish run (976a69a) stopped at windows-install-check, nothing published: the new pinned-install check used `findstr /x`, which does not match current.txt (no line ending). The pinned install itself worked (0.8.8 installed). Check now compares with PowerShell.

## 2026-12-31 — v0.8.10: fixes from Muse's v0.8.9 test with Smart App Control ON (Claude, cloud session)
- **Muse report (the test PC, Win 11 26H2 build 26300, SAC state 1 = On):** pasted-line install PASS with no SAC/SmartScreen prompt; 0.8.9 opened at localhost:3000; 5 chats survived; Desktop + Start menu omniAI.cmd; restart from shortcut PASS; ChatGPT/Gemini/Antigravity replied (3.4/7.1/5.6 s); update check "latest (0.8.9)"; v0.8.2 retest: swap note PASS, reviews no hang PASS, Run tests no pop-up PASS (highlight not verifiable by Muse), tool switches PASS. npm test in the installed copy: 108 / 38 pass / 1 fail / 69 skipped.
- Bugs taken now (Muse's P0): (1) start-up window + diagnostics used `modeOf` (app on PATH = "connected") while Connect AIs used the sign-in check → `aiStatus()` in public/lib.js, used by all three. (2) `creative tools` test not hermetic: Windows can't run the extension-less `blender` stand-in from PATH, so Blender was "not installed" → test sets BLENDER_PATH / MESHY_CLI to the stand-ins. (3) two desktop "omniAI" items (old hand-made omniAI.lnk + new omniAI.cmd) → installer moves omniAI.lnk/.url aside to `<root>/old-shortcuts`. (4) stale tab showed 0.8.1 → 15 s `/api/version` heartbeat banner (updated → Reload; unreachable → not running). Plus one-tab guard (BroadcastChannel; newest tab wins) because 4 omniAI tabs could overwrite each other's localStorage chats. Diagnostics: install method + last update result.
- Verified: npm test (see release report), e2e test for the tab guard, install-check with the old shortcut on Windows (publish workflow), start-up window wording checked locally.
- Next from the report (P1/P2, keep every feature): status truth done → Simple/Advanced density, one mode menu per AI, Conversation popover, Settings sections + sticky Save, Connect summary, in-app update panel instead of alert, Agents default visible as a chip, review count wording, 69 skipped tests on Windows (stand-ins are shell scripts).

## 2026-12-31 — v0.8.11: Codex and Claude Code compatibility (Claude, cloud session)
- Owner: wants Codex and Claude Code to work even though they can't test Claude yet (no paid Claude plan); include it and have Muse test everything.
- Checked against the newest apps from npm: Claude Code 2.1.358 and codex-cli 0.180.0 — every option callCli() passes exists (claude: -p, --output-format, --no-session-persistence, --strict-mcp-config, --permission-mode, --tools, --add-dir, --allowedTools, --model, --effort, auth login/logout/status; codex exec: --skip-git-repo-check, --ephemeral, -s, -o, -c, -C, -m, --effort, -i, login status). Codex marks -c/--config "Deprecated" (still works; reviewers use -c approval_policy="never").
- Live: one real message through omniAI's server to Claude Code 2.1.358 in the cloud container ("Reply with exactly: OMNI CLAUDE OK" → "OMNI CLAUDE OK"). Codex is live on the owner's PC (Muse v0.8.9 report).
- Did: test/cli-compat.js (reads --help; fails with the missing option names; checked it fails on a fake app); publish.yml runs it with the newest apps on ubuntu (build) and windows-latest (windows-install-check). Windows Claude install: PowerShell installer || npm package fallback.
- Not verifiable here: Claude Code sign-in/replies on the owner's PC (no plan).
- One full-suite run failed 1 test once while a live omniAI test server of mine was still running locally; 4 reruns 110/110. Treated as a local clash, watching for it.

## 2026-12-31 — v0.8.12: team icons (Claude, cloud session)
- Owner: replace the "Ge AG Cl Mu" badges with mock-up logos that look similar to the real ones. Did original icons instead (each AI's colour family + an original symbol), because close look-alikes of OpenAI/Google/Anthropic/Meta marks in a public app are a trademark risk; explained to the owner. `ICONS`, `iconSvg`, `avatarHtml` in index.html; gradients `--g-<id>`; extra-account letter badge `.acct`. Screenshots (team row, Connect AIs) sent to the owner.

## 2026-12-31 — v0.8.13: team panel on the right; reviewer bug in Implement (Claude, cloud session)
- Owner (photo, the test PC): in a sandbox task in Implement, ChatGPT/Gemini (role 🔍 Reviews) answered "Error: Only the implementer (Antigravity) works during Implement…". Cause: sendMessage() ran the general reviewRound() for 🔍 reviewers after the implementer's turn; the server (taskTurn) correctly refuses non-implementers during Implement. Fix: in a task, skip reviewRound(); during Implement add a note that they review at step 3. projects-e2e now sets Claude to 🔍 and asserts no error + the note.
- Owner: put "Your AI team" on the right instead of crowding the chat, with a clear button to put it away and bring it back. Did: `<aside id="teamPanel">` right panel (vertical list, model line shown, role buttons on their own row, vertical drag, Alt+↑/↓ besides ←/→), "Hide ⟩" + fixed right-edge tab "👥 Your AI team", remembered in localStorage `omniTeamPanel`; narrow screens (≤1100px) start hidden, panel overlays. Texts "at the top" updated. e2e test: panel on the right, hide, remembered after reload, bring back.
- Verified: npm test 111/111; screenshots sent to the owner.

## 2026-12-31 — v0.8.14: review integrity (Claude, cloud session)
- Source: Muse combined report (v0.8.11 + v0.8.13), top fixes 1–3: reviewers anchored on the first review (roundrobin let later reviewers see earlier same-round replies); header showed tests SHA a645de6 ≠ candidate a713b6b; Push available with 0 reviews.
- Did: blind reviews in task Review (parallel, note "🔒 Blind reviews"; discussion rounds after reveal them). tbShip label "(no reviews yet)" / "(N reviews)" + confirm at 0. squashForReview: if the tested commit's tree equals the new candidate's tree, tests.sha = candidate and tests.testedSha = original; otherwise the header says "Tests ran on an earlier version (…): run again". runTests now records dirty (was always false) and dirty runs are never carried over. tbCand "made at 3 Review" during Plan/Implement.
- Tests: projects.test.js asserts the carry-over (tree equality checked with git); projects-e2e asserts the candidate text, the Push label + confirm with 0 reviews, the blind note, and that all three reviewers saw the same number of earlier replies (checked the assertion fails with the old order: saw 1, 2, 3). npm test 111/111, e2e 28/28, projects-e2e pass.

## 2026-12-31 — v0.8.15: Muse report small fixes (Claude, cloud session)
- Did: Agents default Off on new chats (was copying settings.agentic); "Replying:" line lists 🔍 Reviewing and explains when nobody replies first; start-up console keeps "✓ Connected"; Copy diagnostics: Collecting… / ✓ Copied / not-answering, execCommand fallback; Ollama: live timer + "Loading <model> into memory" via ollamaTurns in /api/turn, coder model default, GPU-fallback warning from /api/ps (size_vram/size < 0.5), seat refresh after Check again.
- Tests: e2e (Agents default, Reviewing line, Copy feedback), server.test Ollama (coder default, live loading line during a 2.5 s reply, lastRun.gpu = 0 reported). npm test 112/112, e2e 30/30 incl. projects-e2e.
- Owner asked mid-work: build games and apps inside omniAI → planned as v0.8.16 (in-app Play over localhost, easier entry point).

## 2026-12-31 — v0.8.16: ▶ Play games and apps inside omniAI (Claude, cloud session)
- Owner: "I want to be able to build games and apps within this." Existing: 🚀 Build as a team (plan/build/review/fix) + "▶ Open it", which opened index.html as file:// in the default browser, where GLB models, ES modules and fetch() fail.
- Did: in-app ▶ Play window (iframe) served by omniAI over http://127.0.0.1 on a separate port (different origin: AI-written code can't send omniAI's x-omniai POSTs or read its API). Read-only GET/HEAD, random token per folder, realpath containment (symlinks out refused), dotfiles refused, no-store cache. Buttons on the team card, the Work mode bar and the task header. Renamed the button "🚀 Build a game or app".
- Tests: server.test (no index → clear message; index/GLB content types; .env, .git/config, traversal, symlink, unknown token → 404; POST → 405; separate port; stable link). e2e (module import works in the Play window, Reload picks up a change, Close blanks the frame). npm test 114/114, e2e 30/30, projects-e2e pass.

## 2026-12-31 — v0.8.17: command lines, Meshy account, own assets, self-improvement task (Claude, cloud session)
- Owner: "python / command line / PowerShell / bash / Blender / Unreal command friendly; connect my Meshy account or my own assets and build from that, or the AIs use my Meshy as they see fit." And: "update omniAI from within: Muse tests, report into omniAI, the AIs discuss, Antigravity implements the fixes."
- Checked the real Meshy CLI (@meshy-ai/cli 1.2.0 --help): tasks list, download <task-id> -o, balance get, make --max-credits/--dry-run, rigging, animations, retexture, global --workspace. Guide text uses only those.
- Did: command-line detection + guide; Meshy existing-models-first + free/ask spending; assets folder inventory (hidden files skipped, home/root refused); Blender --factory-startup --python-exit-code 1; Unreal UnrealEditor-Cmd + -unattended -nosplash -nullrhi; 🧬 Improve omniAI rebuilt on Projects (task, Antigravity implementer, brief with AGENTS/HANDOFF rules, ▶ Try this version isolated). Fixed Settings checkbox layout (.field > label overrode .radio). Replaced a real first name used as a placeholder/test name with "Sam".
- Tests: context (command lines found incl. Node/bash; guide text; assets inventory; Meshy list/download/ask), e2e (assets folder check + saved, refuses "/", Meshy mode saved), projects-e2e (Improve omniAI: task + Antigravity + brief + Plan discussion + Try runs the task's copy; checkout untouched). npm test 117/117, e2e 31/31, projects-e2e 2/2.

## 2026-12-31 — v0.8.18: user suggestions → AI team (Claude, cloud session)
- Owner: other users should be able to suggest features in omniAI; omniAI passes them to us; we apply them if they make sense.
- Design (free, no server, no tokens): the suggestion is a prefilled GitHub issue form the user submits with their own account (public, so others can 👍); the owner's 🧬 Improve omniAI lists open `enhancement` issues via the public API and starts a task from one. The issue text is untrusted, so it is prefilled in the input (owner reviews before sending) and framed as an idea to discuss, not instructions.
- Tests: projects-e2e (suggestions sorted by 👍, PRs excluded, Work on this → task title + prefilled text; Suggest dialog validates and builds the issues/new URL with only version/OS added). Live check: /api/suggestions against GitHub answered (0 open suggestions). npm test 118/118, e2e 31/31, projects-e2e 3/3.

## 2027-01-01 — v0.8.19: Muse v0.8.18 report fixes (Claude, cloud session)
- Muse report (the test PC, Brave, SAC on): main flows pass. Bugs: "Opened in your browser" false and Play "Open in browser" did nothing; Suggest prefilled only the title; blind banner not seen; raw plan JSON in chat; Export named after another chat; no lasting "Copied". Part 1B: team build ChatGPT + Antigravity worked (26 checks); parallel sandbox tasks kept separate; review count inflated after discussion.
- Causes: the server started the browser (`cmd /c start` cuts at "&" and can silently fail); GitHub issue-form field prefill not honoured; renderChat never drew round.notes; reviewsForCandidate counted messages.
- Fixed all of the above (see CHANGELOG). The failed runs on the Actions page are old (976a69a, 26a04ec, 460a20f), each followed by a green run; nothing is failing now.
- Owner: SignPath declined (visibility). Docs updated; switch stays off.
- Tests: lib (planForDisplay), projects-e2e (blind banner survives re-render, reviewer count label, Suggest body + template exists), context (desktop.ini skipped). npm test 119/119, e2e + projects-e2e 34/34.

## 2027-01-01 — v0.8.20: Codex seat, Ollama implements (Claude, cloud session)
- Owner: add Codex as its own implementer seat; four real implementers (Codex, Antigravity, Claude Code, Ollama); ChatGPT and Gemini review; Ollama must edit files too.
- Codex seat = built-in participant `chatgpt:codex` sharing the ChatGPT (Codex CLI) sign-in; "Codex" extra-account names get -2. modeOf handles seats.
- Ollama: no tool calling needed (works with any model): whole-file blocks, omniAI writes with path checks (worker/localedit.js), runs the user's test command (never an AI command), feeds failures back (max 3), summary lines appended to its reply. Reviewer path unchanged (reads the diff).
- Tests: localedit unit (blocks, fences, deletes; refuses ../, absolute, C:, .git, .env, keys, link out; context budget skips node_modules); projects (Ollama implementer: fails, gets test output, fixes, tests pass, refusals reported, checkpoint author "Ollama (omniAI)"; checkout untouched); server (Work-mode Ollama saves a file, num_ctx 16384; Codex seat answers as "Codex", name clash → -2); e2e (Codex seat Off, own icon, last). npm test 124/124, e2e 32/32, projects-e2e 3/3. Not live-tested: real Ollama on the test PC (no Ollama in the cloud container) and Codex seat with the real Codex app.

## 2027-01-01 — v0.8.21: ⚡ Parallel tasks (Claude, cloud session)
- Owner: four real implementers at the same time, each in its own branch and worktree, single writer per task, blind reviews, user-only Push.
- Built on existing per-task isolation: the new dialog creates up to 4 tasks, starts all implement turns at once, then runs blind reviews on each candidate. No push path added.
- Fixtures: the claude and agy stand-ins now write a file on EDIT when implementing (acceptEdits / "You are the IMPLEMENTER"), like codex.
- Test (projects-e2e): Codex seat, Antigravity, Claude and a stand-in Ollama server build at once. Each task's candidate changes only its own builder's file, with 4 separate branches and 2 blind reviews each. Nothing is pushed, and the Ollama task's chat shows "omniAI saved 1 file" and the blind banner. npm test 125/125, e2e 32/32, projects-e2e 4/4.
- Not live-tested: real Codex, Claude, Antigravity and Ollama building at once on the test PC (Muse to check).

## 2027-01-01 — v0.8.22: unified implementer contract, Ollama anchored edits, ✍ prompt, model lists (Claude, cloud session)
- Owner: implement the team's top 10. Plan is split into small releases: v0.8.22 unified runtime plus bounded repair loop (#1, #4); next the commit-bound verification gate and secret isolation (#2, #3); then verified project memory, handoff and branch sync (#5, #6); then outcomes, replay, convergent brief and budgets (#7, #9, #10). #8 (MCP hub) comes last.
- Owner, mid-turn: current model lists per plan; a custom prompt applied before each typed message.
- taskTurn: after a native implementer's checkpoint, runTests on that commit (bound to its SHA). On failure the output tail goes back to the same AI, at most `repairRoundsOf(t)` times (task setting 0–5, default 2). Stop is honoured via `stoppedTurns`. In tasks Ollama no longer runs its own tests (testCmd ''), so all implementers share one loop.
- localedit: <<<EDIT with SEARCH/REPLACE (each must match exactly once, otherwise the file is untouched and the numbered lines go back to the model); <<<READ path a-b>>> returns line-numbered text (max 400 lines); stripBlocks.
- Models: checked against Anthropic's model-config page (opus=Opus 5.6, sonnet=Sonnet 5.6, haiku=Haiku 5.5, fable=Fable 5.2) and web search for OpenAI Codex models (GPT-6.3 Astra, 6.2 Sol, 6.1 Terra, 6 Luna). OpenAI's and Google's own pages were not reachable from the cloud session, so the ChatGPT fallback slugs are from third-party guides. The app's own list (codex debug models / agy models / gemini --list-models) still wins. Antigravity fallback ids are unchanged; newer names (Helium, Hydrogen, Carbon) come from `agy models` on the PC.
- Tests: localedit anchors/reads, projects (Ollama READ + ambiguous anchor retried; any implementer fix rounds with repairRounds 1; Ollama test now through the shared loop, tests bound to HEAD), server (model names), lib (withPrompt/splitPrompt), e2e (✍ prompt per chat, folded bubble, Off), projects-e2e (project-wide prompt). npm test 130/130, e2e 33/33, projects-e2e 5/5.

## 2027-01-01 — v0.8.23: verification gate, secret isolation, command policy (Claude, cloud session)
- Top-10 #3: publish.gateOf(t) = passed | failed | not-run | no-tests, bound to candidateSha. approve() refuses failed/not-run unless `untested: true` (recorded on the approval); publish() re-checks. The ship dialog shows the gate, "▶ Run tests on this commit" and the override checkbox.
- Top-10 #2: process.scrubEnv() on every AI app run (run()) and every test run (runTestCommand, proj.runTests). It removes secret-looking names (TOKEN/SECRET/PASSWORD/API_KEY/…, AWS_/AZURE_/DATABASE_URL/…) but keeps AI sign-in settings (CLAUDE_CODE_*, CODEX_*, CLAUDE_CONFIG*, GEMINI_CLI*, OLLAMA_*, GH_CONFIG_DIR, GIT_CONFIG…). OMNI_PASS_ENV lets named variables through. commandPolicy() refuses test commands that push or call gh, publish, pipe internet scripts to a shell, rm -rf / or format, or use sudo/runas.
- Tests: projects (gate failed → refused, override recorded; a passing run carries over → approve without override; 7 refused commands, 1 allowed), localedit (scrubEnv), projects-e2e (ship dialog gate, run tests in dialog, approve). npm test 133/133, e2e 33/33, projects-e2e 6/6.

## 2027-01-01 — v0.8.24: verified memory, handoff, branch sync, recovery (Claude, cloud session)
- Top-10 #6: project.memory [{id,text,by,verified}] plus autoFacts(worktree) plus the last passing test command. memoryContext(t) is added to taskContext (verified only). proposeMemory() turns "MEMORY:" lines into unverified entries. Endpoints /api/project/memory{,/add,/set}; 🧠 Memory dialog.
- Top-10 #5: setImplementer records t.handoff. handoffNote() goes in the implementer's next turn, then is cleared. syncFromBase() fetches and does a `merge --no-ff` in the worktree; on conflict `merge --abort` and the files are named; baseSha is moved so the squash is against the new base. markRunning/clearRunning around implementer turns; recoverAfterRestart() at start checkpoints dirty worktrees and sets t.recovered.
- Fixtures: codex "SAY:" adds a reply line; the claude stand-in uses the last EDIT in the prompt (the handoff note contains the earlier one).
- Tests: projects (memory flow; handoff prompt and cleared; sync merges upstream, no-op when current, conflict refused with HEAD unchanged; review diff only the task files; server restart recovers unsaved work), projects-e2e (Memory dialog). npm test 138/138, e2e 33/33, projects-e2e 7/7.

## 2027-01-01 — v0.8.25: brief, outcomes, replay, budget, local-only (Claude, cloud session)
- Top-10 #7: BRIEF_STEP round (kind 'brief', one AI, round-robin) under roundTools, with 📌 pin / ✍ use buttons; the export labels it "Implementation brief".
- Top-10 #9: outcomes.jsonl in the data dir (implement: tests/fixRounds/ms; review: ready from reviewSaysReady(); push). outcomeStats() gives per-AI numbers plus hints (best first-time rate, <50% needs fix rounds, fastest). /api/projects/outcomes; 📊 dialog. Replay: createTask({baseSha, replayOf}), 🔁 dialog (same first request, other AI).
- Top-10 #10: task.budgetMin (0–240) stops fix rounds once the budget is used up; task.private allows only Ollama to implement, review or take a turn (enforced in setImplementer/setReviewers/taskTurn).
- Not done: #8 (shared, role-scoped MCP hub). It needs each app's MCP config (claude --mcp-config, codex -c mcp_servers, agy) tested against the real apps, so it is next, after Muse's live check. "Rule distillation" is the hints from outcomes plus AI-proposed memory; there is no automatic rule writing.
- Tests: projects (outcomes, tips from sample data, replay from an older base, bad base refused, local-only refusals, budget range), e2e (📝 brief), projects-e2e (🔁 replay dialog, 📊 outcomes dialog). npm test 141/141, e2e 34/34, projects-e2e 8/8.

## 2027-01-01 — v0.8.26: Muse v0.8.25 report fixes (Claude, cloud session)
- Muse (the test PC, v0.8.18 → v0.8.25 in-app, chats kept, nothing pushed). Passed: Push gate, ✍ Prompt (chat + project), Memory + handoff, Outcomes, Local only, Antigravity fix round, budget control. Bugs: (1) Gemini list "not from app"; (2) Ollama did not create a new file and just repeated the request; (3) Codex fix rounds invisible, plus extra files; (4) Replay said "Ollama (built the original)", the request was sent twice, and a "nothing to commit" error appeared; (5) Update from base silent when there was nothing to do; (6) Make a brief not found; (7) the "first time" column was confusing.
- Causes and fixes:
  1. viaAgy kept only ids matching gemini|neon, and on the test PC the agy ids differ. Now it excludes Claude/GPT/orchestrator ids and names instead; source 'app' via antigravity.
  2. ollamaEdit sends one nudge when there are no blocks, and localedit.parseLooseBlocks() handles a file name plus code block, or an unterminated <<<FILE.
  3. /api/turn returned done between child processes, so the page stopped polling. turnSteps/setStep now keep a step line alive, and the implementer prompt forbids extra files.
  4. Replay labelled the current implementer as the original; it now sends through sendMessage (busy guard, live bubble) with chat.pendingNote as a round note drawn at once. checkpoint() returns null when nothing is staged after add.
  5. The sync result is shown on the button, in tbHelp and as a chat divider.
  6. #briefMake in the Brief dialog; the round tool shows when the chat has 2+ AI voices.
  7. A "Passed after fixes" column.
- Crash recovery: Muse only closed the browser (the server kept running, so there was nothing to recover, which is correct). Killing and restarting the server is covered by the automated test.
- Tests: localedit (loose blocks), projects (Ollama nudge → loose block saved; /api/turn step while tests run; done afterwards), server (Gemini list excludes Claude from agy), e2e (brief discoverable), projects-e2e (replay sent once via chat, note shown; outcomes column). npm test 143/143, e2e 34/34, projects-e2e 8/8.

## 2027-01-01 — v0.8.27: false test passes on Windows, and Muse v0.8.26 report fixes (Claude, cloud session)
- P0 cause: runTests/runTestCommand gave cmd.exe the command as a normal argument, so Node escaped its quotes (`\"`). `node -e "process.exit(1)"` then ran as a string literal and exited 0. Both now use process.js runShell() (windowsVerbatimArguments, whole line in quotes). Affected: every quoted test command on Windows up to v0.8.26, including earlier Muse "passes" with such commands.
- Old results: no runner:2 + Windows + a quote in the command = untrusted. tasks.json results and approvals are dropped at load; outcomeStats counts them as not tested.
- memoryContext: the task's own test command; another task's only if it is a general one (npm test, pytest…). This caused Codex to talk about qa-fix.txt.
- QA-PROMPT and MEMORY-OK in Muse's report were its own saved ✍ Prompt and 🧠 Memory entry from the v0.8.25 test, not a leak.
- Not fixed here (outside omniAI): Brave losing the foreground or the permission pop-up. Crash recovery is covered by an automated test only, not yet seen live.
- Tests: testcmd (new, also on windows-latest), context (turn boundary, copy detection), process (progress line), projects (memory), projects-e2e (silent failure, sync button). npm test 149/149 (includes both browser suites).

## 2027-01-01 — v0.8.28: full review (two read-only audits, 30 findings) and the safety fixes (Claude, cloud session)
- Server/workers: restore resets baseSha to the merge-base and squash refuses a non-ancestor base; tests/reviews bound to the commit at start; per-task lock; pushurl mismatch refused; scanChange with fixed prefixes, --text, no cap, errors block; aiEnv in Work/Agent mode with a non-empty dummy GH token (gh falls back to the keyring when it is empty: read in gh's source, not tested with a real sign-in); store.js; runSafe finishes 2 s after exit; stopAll on SIGINT/SIGTERM/SIGHUP and before an update restart; source update probes before switching and resets --keep on failure; utf8 stream decoding; CRLF edits; Play stream errors; x-frame-options and Host check first.
- Page: see CHANGELOG. Not done yet: phone layout and a lighter task bar (next), pre-push hooks, orphans after a hard crash.
- Tests: safety.test.js (8), ui-safety.test.js (6), lib (+2), projects (+2). All 167 pass (34 + 14 + 119, run in three groups).

## 2027-01-01 — v0.8.29: phone layout, short task bar, several accounts (Claude, cloud session)
- Found while testing: refreshTask redrew the bar while the Tests box had focus, which lost text and clicks. It now waits.
- Seen once, not explained: one e2e run failed two tests (team project folder, update banner). Eight later runs of the same file passed, six of them three at a time.
- Tests: ui-safety (+3). Checked with screenshots at 390x844 and 1280x720.

## 2027-01-01 — v0.8.30: make a 3D model from the chat, graded by the AIs (Claude, cloud session)
- Asked: "I type it in the OmniChat and it makes the asset with Meshy. And then it can ask the AIs to rate the image, to grade it", also for 3D printing and AutoCAD.
- Did: worker/maker.js, the page parts, 10 unit tests and 5 browser tests. The unit tests also run on Windows in CI.
- Verified: the real @meshy-ai/cli 1.2.0 against a local stand-in API (price, create, replay of the same id, download, inspect, print check, scaling). NOT tried with a real Meshy account or a real printer. AutoCAD import not tried.
- Found while testing: the card went blank at each redraw; it now keeps its last state.

## 2027-01-01 — v0.8.31: make a video from the chat (Claude, cloud session)
- Asked: find the top 5 video generators, some free and open source, and integrate them so "generate a video" in the chat makes one.
- Chosen: Wan 2.2 5B built in; LTX, HunyuanVideo and others through the person's own exported ComfyUI workflow; Veo, Kling, Runway, Seedance only as links (no account-based way in was found without a paid API). Sora left out: reported shut down in 2026.
- Verified: real ComfyUI 0.50.0 on CPU accepted the Wan steps (text and picture start) and made, listed and returned a real mp4 from a small workflow. NOT verified: a real Wan video (model files and a graphics card are not available here), how long it takes, the site links, port 8000.
- Tests: comfy.test.js (7), make-ui.test.js (+2).

## 2027-01-01 — v0.8.32: make a picture from the chat (Claude, cloud session)
- Asked: make assets from the chat and have the AIs grade them. Pictures complete 3D (v0.8.30) and video (v0.8.31), and feed both.
- How: Codex's built-in image_gen tool (read in the openai/codex source: on by default, not on the free plan, saved under generated_images/<thread id>). ComfyUI: Z-Image Turbo.
- Found by the new tests: "make the logo bigger" opened the Make window; the same flaw was live for videos and 3D models in v0.8.30 and v0.8.31. Fixed for all three.
- Verified: the real ComfyUI 0.50 accepted the Z-Image steps, and a small picture workflow made a real PNG. NOT verified: a real ChatGPT sign-in making a picture, the real Z-Image model, Antigravity pictures (left out).
- Tests: maker (+2), comfy (+1), make-ui (+2). All 199 pass (34 + 17 + 9 + 139, run in four groups).

## 2027-01-01 — v0.8.33: omniAI finds and fixes its own problems (Claude, cloud session)
- Asked: "this app is so smart, it can actually continue to improve itself from within."
- Decisions: nothing is pushed or installed without the person; hands-off is off by default; public suggestions are always read by a person first, because their text could steer an AI that edits and runs code.
- Found while testing: (1) video grading could send the same frame twice ('seeked' comes before the frame is drawn): now waits for the frame; (2) the server tests used random ports that fetch refuses (4045) and that overlapped ui-safety and make-ui running at the same time. That may also be the cause of the unexplained one-off failures noted in v0.8.29, but this is not proven.
- NOT verified: a hands-off run with real AIs (no sign-ins here), so how good the fixes are and how much of a plan one run uses is unknown.
- Tests: selfcheck (2, new), projects-e2e (+3). All 204 pass, twice (34 + 20 + 9 + 141).

## 2027-01-01 — v0.8.34: git hooks and AIs left over after a crash (Claude, cloud session)
- Both were open items from the v0.8.28 review.
- Hooks: -c core.hooksPath=/dev/null and core.fsmonitor=false on every git call. Side effect, on purpose: a person's own hooks don't run from omniAI either. LFS uploads are done explicitly, tested with real git-lfs.
- Leftovers: running.json keeps pid + start time + the owning omniAI. Checked live: kill -9 during a turn, the AI and its child lived on, and the restart ended both.
- The first v0.8.34 build failed on Windows, rightly: there the direct child ends with omniAI, but an npm app's real program (node.exe under cmd.exe) lives on, and the first version missed it. Fixed by looking for children of the ended program. Nothing was published from the failed build.
- The second publish stopped in the Windows update check ("old program did not start") with no reason shown. The same check passed on Linux with packaged programs. Suspected, not proven: its random port. It now asks the system for a free port and prints why a program did not start.
- Not closed: other settings in .git/config that can start programs (credential helper, sshCommand, filters). An AI without a sandbox runs as the user anyway, so this can only be reduced, not removed.
- Tests: gitsafe (3, new), process (+2), projects (+1). All 210 pass. gitsafe, process and selfcheck also run on Windows in CI.

## 2027-01-01 — v0.8.35: shared tools for all AIs (Claude, cloud session)
- Top-10 #8. Checked first with the real apps (Claude Code 2.1.358, codex-cli 0.180.0, Gemini CLI 0.74.1) against local stand-in model servers that ask for a tool.
- Result through omniAI's gatekeeper, reading / changing tool: Claude chat ✓/✓, build ✓/✓, review ✓/blocked. Codex the same. Gemini build ✓/✓; in plan mode it offers no tools, so it gets none there.
- NOT verified: with real accounts and real models, a real third-party tool, and the real apps on Windows (the gatekeeper itself is tested on Windows in CI).
- An AI that is not sandboxed runs as the user and could read shared-tools.json from disk, so the keys are kept out of its way, not out of its reach.
- Tests: mcp (6, new), ui-safety (+1).
- Found while testing: a server left over from a stopped test run held port 3996, so the next run tested that old server and failed (about 1 run in 9). The tests now ask the system for a free port (test/fixtures/port.js). The app was not affected.

## 2027-01-01 — v0.8.36: one-click web browser tool (Claude, cloud session)
- Tried v0.8.35 with real third-party tools on Linux (filesystem, memory, everything, Playwright): all four start and list their tools. Through the gatekeeper as a builder: read and write work, the browser opens a page. As a reviewer: reading a file works, writing a file and steering the browser are refused.
- Found: two AIs using Playwright at once fail unless it runs with --isolated. The button adds it.
- NOT verified: the browser tool on Windows with Edge, and with real signed-in AIs.

## 2027-01-01 — v0.8.37: fixes from the Windows QA of v0.8.36 (Claude, cloud session)
- The report: 28 steps on a real Windows PC with ChatGPT, Codex, Gemini, Antigravity and Ollama. A team build, a project task with tests and blind reviews, and the Push window worked. 16 findings.
- Fixed: see CHANGELOG. Cause of the wrong "example.com" heading: NOT proven. Two real faults in that path were found and fixed (contradicting instructions; the page's text was only a link to a file). ChatGPT also used another browser tool of its own there; it is now told to use the shared one first.
- Not faults in omniAI: signed-out AIs in the implementer list are already disabled "(not connected)"; "QA-PROMPT" and "MEMORY-OK" are not in omniAI's code (most likely the sandbox project's own saved prompt and memory); Gemini "Runs through Antigravity" appears once Google refuses its own app.
- Tried here with the real Playwright tool: a missing Edge is reported, a browser given by its path (with a space) works, and opening a page returns its text. NOT verified: Brave on Windows, and the heading question with real accounts.
- Tests: mcp (+2), ui-safety (+1), selfcheck (+1), more checks in server, process and ui-safety.

## 2027-01-01 — v0.8.38: ⚡ Save tokens, faster, tidier, QA fixes (Claude, cloud session)
- Measured first. What grows is the chat itself: every AI gets every earlier reply of every other AI, each time. 12 rounds, 5 AIs: 49,030 characters per AI, now 18,711 with the switch on (about 62% less). New chat: 1,870 → 1,653. omniAI's own time was already 10–20 ms, so the waiting is in the AIs; shorter input, shorter answers and answering at the same time are what can help.
- Shared tools: the browser tool's descriptions are about 5,500 tokens per reply, and starting it took 0.8–1.5 s even when unused. It now starts at the first real call.
- NOT verified: how much faster real accounts answer, and whether answers stay as good with the switch on. Needs a test with real accounts.
- From the Windows QA of v0.8.37 (24 pass, 3 fail, 1 blocked): see CHANGELOG. The "example.com has no heading" finding is open: the test page itself may have changed, so the AIs may have been right.
- Tests: saver (5, new), mcp (+3), lib, e2e (+1), ui-safety (+1). All 232 pass.

## 2027-01-01 — v0.8.39: releases itself, works in a browser, teaches, gives homework (Claude, cloud session)
- Asked by the owner: omniAI must fix what testers find and push its own updates; "go on linkedin, take control of my computer and look for jobs"; courses without a separate feature; homework from the AIs on what to test and improve.
- Tried live on Linux: the real Playwright tool, a real Chromium and a local job form, with a stand-in AI that really uses the tools. "Don't": nothing was sent. "Allow": sent once. The password box was refused. This run also found a bug (the first message of a new chat went to everyone); fixed.
- Release steps: tested with a stand-in GitHub (every refusal, failed tests, failed publishing, going on afterwards). The calls that only read were checked against the real GitHub.
- NOT verified: a complete release by omniAI itself with real AIs; the browser on Windows; Claude, ChatGPT and Codex with real accounts in the browser; real job sites. Websites that block automated browsers may refuse it. Limits: a click on a link can still have an effect on a badly made site; links with words like delete or unsubscribe do ask.
- Not done: programs other than the browser, and making music (needs a free local model, like the video part).
- Tests: operator (9), release (5), teach (3), e2e (+1), projects-e2e (+1).

## 2027-01-01 — v0.8.40: voice, better discussions, own bug hunt (Claude, cloud session)
- Asked by the owner: a microphone, a bug hunt and optimisation before the next outside test, no personal information in the app, and a look at which problems AIs have.
- Bug hunt: 9 runs of random clicking and typing with stand-in AIs (about 1,200 steps): no page or server errors. Reading the v0.8.39 code again found the faults listed in CHANGELOG. The worst: a box that only looks like a "Submit" button was clicked without asking.
- Codex 0.180 has its own browser and computer control, on by default. Checked with the real app: it accepts the switches that turn them off. Not checked with an account.
- Stop during a question: 4 helper programs before, none after.
- Measured: a chat of 200 rounds renders in 77 ms (was 592); page usable after 265 ms (was 911).
- Privacy: the name of a test PC and a first name in a test were removed from the files. They are still in the older history of this repository.
- Installer: asked by the owner to bring every program along. They are downloaded from their makers, not packed in: that keeps them signed, current and under their own licences. build.yml now takes Node.js off a real Windows machine and runs the installer and the program list there. Tried on Linux: Codex and Muse really installed; claude.ai refuses this cloud machine, which showed that Mac and Linux needed the npm way as a second try.
- The test for the new default found that it never applied (the page stored an empty chat list first). Fixed.
- NOT verified: a real microphone (tested with a stand-in), Windows voices, and whether real answers get better with the new discussion rules.
- Tests: programs (5, new), server (+1), e2e (+2), operator, release, teach. All 266 pass.
- First try on a real Windows machine without Node.js: Node.js, omniAI, Claude Code, Antigravity and Muse installed by themselves; Codex installed but was not found, because npm's programs were in another folder there. Fixed.

## 2027-01-01 — v0.8.41: Spanish and Chinese (Claude, cloud session)
- Asked by the owner: both languages in every setting and every part of the app, so that people can really work with it.
- Found on the way: the browser safety check knew only English and Spanish words, so a Chinese password box would have been filled in. Fixed, with a test.
- Checked: every text in the code against both dictionaries (test), every main window on screen in both languages, and 12 runs of random clicking (about 1,500 steps): no errors, no English left over.
- NOT verified: the translations were made by AI and not yet read by a native speaker. Chinese in the black Windows start window depends on its font. The installer's last lines and some messages from other programs (Git, the AI apps) stay English.
- Tests: i18n (5, new), lang-ui (2, new), operator (+1). All 274 pass.

## 2027-01-01 — v0.8.42: open-source projects from the chat (Claude, cloud session)
- Asked by the owner: "grab open-source projects and type add this, modify that, and it does it".
- Checked with the real GitHub: search, and the real 2048 game downloaded, changed by a stand-in AI and played in ▶ Play (ready after 2 seconds). Found there: when GitHub allows no more lookups, a pasted link was blocked. Now it works without the details.
- NOT verified: a change by a real AI account, and a real fork on GitHub (tested with a stand-in gh). Big projects can need their own tools to run.
- Tests: opensource (3, new). All 277 pass.

## 2027-01-01 — v0.8.43: Android apps, and a course for every job question (Claude, cloud session)
- Asked by the owner: "if I type make an android app it does it", and "if I ask about a job it must also suggest building a course".
- Checked with the real Java, Gradle and Google tools on Linux: installed by omniAI, first build 56 seconds, a signed 0.9 MB APK with the right name and contents. Java and manifest mistakes come back as clear text for the AIs to fix.
- NOT verified: the app running on a phone, the whole flow on Windows or a Mac, and real AI accounts building one.
- Found on the way: two test files that run at the same time could get the same port, and then one tested the other's server (2 tests failed once in 3 full runs). Each test process now looks in its own range.
- Not in this version: long work by itself ("keep going" for many steps) and taking programs apart. lib.js already recognises those sentences (`buildIntent`, `reverseIntent`); nothing uses them yet.
- Tests: android (4, new), teach (+1). All 282 pass.

## 2027-01-01 — v0.8.44: keep going, build me an emulator, reverse engineer this (Claude, cloud session)
- Asked by the owner: "build me an emulator or reverse engineer something", and "continue development of X, we push through".
- Long work stays under the user's control: a fixed number of steps, ■ Stop, a safe copy, reviews by other AIs, and no push. Running code for reverse engineering is asked for first.
- Found by starting the Android app on an emulated phone: when Android ends the page's process, the whole app crashed. Now it starts again.
- The emulator here is very slow (no hardware help): the app installs, starts and is in front, but its page was never drawn, so how it looks on a phone is NOT verified.
- An MCP tool that stops at once now always shows its reason (its last words could arrive too late).
- Found by the random-click test: `spawn` of a missing program (here the file manager) without an error handler ended the whole server. All such starts now go through `launch()` in server.js; files are sent through `sendFile()`; `surprise()` is the last safety net.
- NOT verified: long work with real AI accounts (tested with stand-ins), and a real program taken apart by a real AI.
- Tests: keepgoing-ui (4, new), server (+1), teach (more sentences). All 287 pass.

## 2027-01-01 — v0.8.45: free AIs, several local AIs, this computer only, own builds (Claude, cloud session)
- Asked by the owner: the document "Free AI Provider Expansion", phase 1; then "give option to build a local executable, and submit a GitHub report with the prompts and changes"; then "power per token".
- The report is sent by default but the person reads it first and can switch it off: prompts can hold private things, GitHub is public, and the GPL lets people build without telling anyone.
- Research with scientific papers is asked for and comes next (phase 4 of the document says not now).
- Tried for real: Ollama 0.40.26 with two seats on one model, inside a network namespace without internet: three local AIs answered and discussed. OpenRouter's live list (490 models, 15 usable at $0) and its answer to a wrong key. A real program built with the downloaded Bun: it starts, and updates are off.
- NOT verified: an answer from a real OpenRouter model (no key here), max_price 0 against a paid model, own builds on Windows and Mac, a real report on GitHub.
- Found on the way: a local model showed as "unverified" for a moment after the start; "Running at…" vanished when the task bar was redrawn.
- Tests: freeai (19, new), freeai-ui (5, new), ownbuild-ui (3, new).

## 2027-01-02 — v0.8.46: what the outside tester found in v0.8.45, and signs of life (Claude, cloud session)
- From the tester's report on Windows: 5 serious and about 9 smaller faults, plus the owner's wish for a progress line, so people know it has not crashed, and logs that survive a crash.
- Causes: an OK could not be taken back, because the chat no longer counted as private once an online AI had answered. The endless queue was an answer for a page that was closed. The false "not running" came from a blocking `taskkill` on Windows plus an alarm after one missed answer. The empty game came from a lead that sat out while the build went on.
- omniAI's own hands-off attempt on the test PC never got its reviewers' OK. Likely reason (from reading the code, not from its logs): reviewers saw a change cut off at 60,000 letters, and there were only 2 rounds of fixes.
- Found on the way: a frozen Ollama does not react to a normal "close", so the first version of ⟳ Restart did nothing. Tried for real with Ollama 0.40.26 that was frozen on purpose: seen as frozen, restarted, answered again.
- NOT verified: everything Windows-only (Stop with several AIs, ⟳ Restart Ollama there), ▶ Start on a Mac, and a hands-off improvement with real AI accounts from start to release.
- Not changed: "Prompt check carried into the task view" and "lesson marker repeated" could not be reproduced from the report.
- Tests: runlog (3, new), freeai-ui (+7), lib (+4), freeai (+2), mcp, saver and projects (+1 each).

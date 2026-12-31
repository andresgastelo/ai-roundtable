# omniAI — handoff

_Last updated: 2026-12-31 (v0.8.5) by Claude (Claude Code, cloud session)_

**The person does not want to use API keys.** Account mode (the official CLIs signed in with their own subscriptions) is the main path. API mode stays only as a fallback.

## What this is
omniAI is one chat window where Claude, ChatGPT, Gemini and Muse (Meta) all answer the user and all see the whole conversation, including each other's replies. It is a zero-dependency Node.js app (`server.js` plus `public/index.html`).

## Current state
- **Works (tested):** the conversation each AI receives is built correctly, so each sees the user's messages and every other AI's replies. The UI ran in a headless browser with stand-in replies. "Take turns" mode passed each AI the earlier replies in order.
- **Discussion rounds** (tested in a browser with stand-in AIs): after answering the user, the AIs take 0–3 extra turns replying to each other. Each turn sends a fixed moderator note (`DISCUSS` in `public/index.html`) as the user message, shown as a divider in the UI. There's a Stop button.
- **Account mode** (use the person's own subscriptions, no API keys): runs the official CLIs, `claude` (Claude Code), `codex` (OpenAI Codex, "Sign in with ChatGPT") and `gemini` (Gemini CLI, Google sign-in).
  - Claude via account mode returned a real reply (from a cloud session's own sign-in).
  - Codex and Gemini were installed but **not signed in** during testing. They returned clear "not signed in" errors. A real signed-in reply has **not been tested yet**.
- **API mode:** code for the Anthropic, OpenAI, Gemini and Meta Model APIs exists but has **never been run with real keys**.
- **Muse:** via Meta's Muse Code CLI (Meta developer account sign-in). Its one-shot flags could not be verified (docs were blocked on the build network), so the command is set by the user in `.env` as `MUSE_CLI_COMMAND` (prompt on stdin, reply on stdout). Plumbing was tested with a stand-in. API key also possible. The default model `muse-spark-1.1` is from Meta's docs; other sources list newer IDs. Confirm it in the Meta dashboard.

- **Packaged programs:** `bun build.js` builds single-file programs for Windows, macOS (Apple chip and Intel) and Linux into `dist/`. The page is built in, `.env` is read from next to the program, the browser opens on start, and a free port is picked. The Linux build was tested (browser test plus a real Claude reply); the Windows and Mac builds have **not** been run on real machines. `.github/workflows/build.yml` rebuilds them on every push to main as downloadable Actions artifacts (this session may not create GitHub Releases). The programs are unsigned, so Windows SmartScreen and macOS Gatekeeper will warn (see START-HERE.txt).

- **Connect AIs screen** (tested in a browser): shows each AI's status: Claude via `claude auth status`, ChatGPT via `codex login status`, Gemini via the file `~/.gemini/oauth_creds.json`. Muse's sign-in can't be checked yet. Install, Sign in and Sign out buttons open a terminal window (Windows cmd, macOS Terminal through osascript, Linux x-terminal-emulator, gnome-terminal, konsole or xterm). If no window opens, the screen shows the command to run by hand. Install needs Node.js for npm.
- **Any combination of AIs:** the checkboxes choose which AIs are in the chat, and the choice is saved in localStorage (`omniai-enabled`).
- **Security:** the server listens only on 127.0.0.1, and every POST must carry the header `x-omniai: 1`, so other websites can't drive it.

- **Version 0.2.0.** `npm test` runs 11 automated tests (unit plus a real server with stand-in CLIs, in `test/fixtures/bin`); CI runs them before building. ENGINEERING_STANDARDS.md has the 50 skills, the status of each, and a "still below standard" list.
- **Updates:** the person chose option A (public repo plus GitHub Releases). The app calls `/api/update`, which checks `releases/latest` for andresgastelo/ai-roundtable and shows a banner with a download link. **Two steps are left for the person** (this session can't change repo settings or create releases): (1) make the repo public in Settings; (2) Actions > **Publish release** > Run workflow (`.github/workflows/publish.yml`: tests, build, then publish v<package.json version> with the zips and the CHANGELOG notes). To release a new version: bump package.json, add a CHANGELOG entry, push, then run Publish release.

- **v0.3.0 (design, features, UI):** SOLUTION_DESIGN.md has the solutions-engineer design: personas, architecture, features ranked P0/P1/P2, 15 challenges with how each is handled, roadmap, success measures. Built:
  - Redesigned UI: sidebar with saved chats, team bar with avatars, welcome screen, formatted answers.
  - Per-AI Replies / Listening / Off, and @mentions.
  - ★ Combine answers, team instructions, Retry, Copy, Export, response times, diagnostics.
  - Antigravity (`agy -p <prompt>`; flags taken from Google's docs but **not run against the real app**).
  - 🛠 Work mode: the folder is validated server-side; Claude uses `--permission-mode acceptEdits`, Codex `-s workspace-write -C <dir>`, Gemini `--approval-mode auto_edit`; AIs always take turns; 15-minute limit. Antigravity in Work mode keeps agy's default (review) permissions, so it may not be able to edit.
  - 29 tests: unit, server and browser. CI installs Playwright so the browser tests run there too.

- **v0.4.0 (this session, later the same day):**
  - 🚀 Team projects (plan → build → review → fix → wrap-up) and per-AI model/thinking choice (`/api/models`).
  - **Multiple accounts per AI:** `~/.omniAI/accounts.json` (override `OMNI_DATA_DIR`) lists extra accounts `{id: "claude:brother", provider, name}`. Each has its own folder `~/.omniAI/accounts/<provider>-<slug>`, passed as `CLAUDE_CONFIG_DIR` / `CODEX_HOME` / `GEMINI_CLI_HOME` (variable names found in the installed CLIs' code; **not yet tested with a real second sign-in**). Participant ids like `claude:brother` go everywhere a provider id went; `participant()` in server.js resolves them. Antigravity and Muse: one account only (no known separate-sign-in setting).
  - **Creative tools** (`TOOLS` in server.js): Meshy via the official `@meshy-ai/cli` (`meshy auth login` browser device-code sign-in, `meshy auth status --format json`, `meshy make "<prompt>" -o file.glb --max-credits N`; checked against the real CLI's help). Blender and Unreal are found in standard install folders (or `BLENDER_PATH`, `UNREAL_EDITOR_PATH`). `toolGuide()` adds instructions to the Work-mode prompt only with run access and only for tools that are on and installed. **Blender/Unreal/Meshy have not been run end-to-end by an AI yet.** Codex's sandbox blocks network, so it should hand Meshy jobs to Claude or Gemini (the prompt says so).
  - **Usage limits:** `limitInfo()` recognises limit errors and reads the reset time (epoch, "try again in 2 hours", "resets 3pm", "retry in 41s"; else 15 minutes). `/api/reply` answers 429 `{limit, retryAt}`. The page pauses (banner + bubble, Wake Lock), retries, and adds `round.notes`, which `buildMessages` passes to every AI as `[omniAI note]`. Setting `onLimit: handoff` gives the part to a free AI. Billing links in `BILLING` (index.html) are best guesses at each company's usage page; **check them**. The real wording of each CLI's limit message is not verified.
  - **Install without Node.js:** `npmInstall()` uses winget on Windows, or downloads Node 22 into `~/.omniAI/node` on Mac/Linux (tested on a clean Linux home: Node + Meshy CLI installed). Claude uses `claude.ai/install.sh|ps1`.
  - 48 tests (unit, server, 14 browser tests).

- **v0.5.1 (after the second Windows run):** Connect badge fix; Muse found in `%LOCALAPPDATA%\Programs\muse` + `refreshWinPath()`; Ollama free provider (local HTTP, chat/review only); 📎 attachments (`files[]` on /api/reply, see `readFiles`/`inlineTextFiles`/`saveAttachments`); usage on hover (`/api/usage`, `noteUsage`, `usage.json`); Blender/Unreal detection rewritten + `/api/tools/path` folder picker. Details in WORKLOG.
- **v0.6.0:** Phase A done (speaking order per chat, drag, snapshot per round, sum-up, Retry/Continue); files routed to capable AIs + Office text extraction; 🤖 Agents in chat (chat folder). See WORKLOG.
- **v0.7.0:** Phases B–D done (worker/process.js, worker/projects.js, worker/publish.js; see WORKLOG).
- **v0.8.0:** fixes from the first live Windows test (GitHub sign-in + New app in Projects, early-stop discussion, pinned brief, app awareness in prompts, your name, live dots). Live so far: ChatGPT, Gemini (via Antigravity), Antigravity. Claude is not available to this person (no paid plan): the workflow must work with ChatGPT/Gemini/Antigravity. Feature list: FEATURES.md.
- **v0.8.1:** GitHub sign-in fixed (was a 404), installs Git + GitHub app on Windows; EBUSY fix; Blender search/install. Live confirmed so far: chat core, brief, early stop, Agents files (see WORKLOG). Milestone 1 still needs one full Projects run on the person's PC.
- **Milestone 1 PASSED live (v0.8.1/0.8.2):** two PRs on andresgastelo/omniai-sandbox made from omniAI on Windows, implemented by Antigravity and by Gemini, reviewed by the others (see WORKLOG). Live AIs: ChatGPT, Gemini (via Antigravity), Antigravity. The person has no paid Claude or Muse plan: keep everything working without them.
- **v0.8.3 (critical):** safe updates (start check, automatic rollback, .old backup, Windows update check before every release). Smart App Control still blocks the unsigned .exe: the person runs omniAI with Node.js until code signing is set up (owner must choose and pay/apply: Azure Artifact Signing ≈ $9.99/month, or SignPath free with an OSI license). Retest of v0.8.2 items is still pending.
- **v0.8.4:** GPL-3.0; SignPath signing wired into publish.yml (skipped until the owner's SignPath project is approved; since v0.8.6: 2 secrets). Owner wants free only: do not propose paid signing.
- **v0.8.5:** community files (CONTRIBUTING, Code of Conduct, SECURITY, issue/PR templates, README front page). Owner still to do in GitHub Settings: Discussions on, private vulnerability reporting on, description + topics.
- **v0.8.6:** Windows official path = Node.js install (`install/install.cmd` → winget Node if missing → curl `install/install.js` from main → downloads the latest release zipball into `%LOCALAPPDATA%\omniAI\versions\<v>`, writes `current.txt`, `launch.js`, desktop/Start-menu `omniAI.cmd`, starts it). Server in install mode (`OMNI_INSTALL_ROOT` set by launch.js): `installVersion()` unpacks next to the old one, probes `node server.js --version`, switches `current.txt`, restarts on the same port, `rollback()` rewrites `current.txt`. `test/install-check.js` runs on windows-latest before every release. Signing: add secrets SIGNPATH_API_TOKEN + SIGNPATH_ORGANIZATION_ID and it's on (slugs default to `omniAI` / `release-signing`; override with repo variables). SignPath application sent 2026-12-31, reply pending. Smart App Control itself can't run on GitHub runners: the real SAC-on test is on the person's PC.
- **v0.8.7:** signing switch `.github/signing.json` (`signing`, `signedExeIsPrimary`, both false). `scripts/release-config.js` (switch + secrets → outputs; switch on without secrets = error) and `scripts/release-notes.js` (CHANGELOG section + download text by exe-primary), tested in `test/release-config.test.js`. On SignPath approval: owner adds the 2 secrets → Claude sets `signing: true` → release → owner/Muse SAC-ON test fresh + update → `signedExeIsPrimary: true`.
- **v0.8.8:** `latestRelease()` / installer `latestTag()` fall back to the releases/latest redirect on API 403/429; install.cmd upgrades Node < 18; publish runs the real one-line install on windows-latest.
- **v0.8.9:** Smart App Control blocks downloaded .cmd/.bat too (Microsoft support article), so the only Windows path offered is the pasted curl line (curl adds no Mark of the Web). omniAI-install.cmd no longer attached; Windows zip renamed omniAI-windows-unsigned.zip (back to omniAI-windows.zip when signedExeIsPrimary); SHA256SUMS.txt; ENTERPRISE.md; `OMNI_INSTALL_VERSION`, `OMNI_UPDATES=off` (`UPDATES_MANAGED`).
- **v0.8.10:** first real SAC-ON test passed (Node.js install, v0.8.9). `aiStatus()` (lib.js) is the one status wording (Connect, start-up window, diagnostics). Installer moves old omniAI.lnk aside. Page: stale-tab banner (15 s heartbeat) and one-tab guard (BroadcastChannel 'omniAI-tabs'). Muse's UI clutter audit (P1/P2) is the queue; keep every feature.
- **v0.8.11:** test/cli-compat.js runs in publish (Linux + Windows) with the newest Claude Code + Codex; keep its option lists in step with callCli(). Windows Claude install falls back to npm. Claude live-tested in the cloud container; owner has no Claude plan yet.
- **v0.8.12–0.8.13:** original team icons (`ICONS`, not company logos); "Your AI team" is a right panel (#teamPanel, Hide ⟩ / 👥 tab, localStorage omniTeamPanel). In a task, 🔍 reviewers wait for 3 Review (no reviewRound during Implement).
- **v0.8.14:** task Review = blind reviews (`extra.blind` → parallel in playRound, then discussion rounds reveal). Push button shows review count and confirms at 0. squashForReview carries `tests` to the candidate when the trees match (`tests.testedSha` = original); runTests records `dirty`. Queue from Muse's report next: v0.8.15 Agents default Off, blank "Replying" line, ✓ in console status, Copy diagnostics feedback, Ollama load warning/timer/coder default/seat refresh.
- **v0.8.15:** agentic default 'off' per new chat; whoReplies shows 🔍 Reviewing; console keeps ✓; diag button feedback + execCommand fallback; Ollama: `ollamaTurns` feeds /api/turn (timer + loading line), coder model preferred, `/api/ps` size_vram → setup `ais.ollama.lastRun.gpu` (CPU warning on the card), loadSetup() also reloads providers (seat appears without reload).
- **Owner (2026-12-31): "I want to be able to build games and apps within this."** 🚀 Build as a team already does it (plan/build/review, ▶ Play opens index.html). Next (v0.8.16): ▶ Play inside omniAI over http://localhost (file:// blocks GLB/modules), make "Build a game / app" easy to find.
- **v0.8.16:** ▶ Play (`/api/play` → `playLink()`; separate http server `servePlay` on port+1 or `OMNI_PLAY_PORT`, random token per folder, GET/HEAD only, realpath containment, no dotfiles, no-store). Buttons: team card, work banner #playBtn, task bar #tbPlay; dialog #playDlg with iframe. teamBtn renamed "🚀 Build a game or app". Ideas next: starter templates (2D canvas, three.js 3D, app), auto-reload when files change, Play errors (console) fed back to the AIs.
- **v0.8.17:** `findCommandLines()`/`commandLineGuide()` (cached; /api/setup.commandLines; given with toolGuide in run mode); Meshy guide: tasks list/download/balance/rigging, `--workspace .`, `tools.meshyMode` free|ask; `tools.assetsDir` → `assetsGuide()` in Work mode prompts, /api/assets/check; 🧬 Improve omniAI → `/api/self/project` (clone REPO or OMNI_SELF_DIR) + task, implementer Antigravity, chat.brief = OMNI_BRIEF; task bar #tbTry for omniAI tasks → /api/project/try (free port from +100, own OMNI_DATA_DIR/PROJECTS_DIR in tmp, OMNI_UPDATES=off). Owner wants to test: Muse report → AIs discuss → Antigravity implements → PR; I merge/publish.
- **Standing order (owner, 2026-12-31):** keep shipping small versioned releases without asking (fix, test, publish, WORKLOG, tell the owner in plain English: version, changes, test totals, live AIs, known bugs, next update). Failed workflows first, then features. Free only. Never brick updates.
- **Next: STOP. Wait for the person's OK before Milestone 2** (in-chat GitHub browsing, issue/PR as context, worktree cleanup, Merge PR & Pull Latest, self-update rebuild prompt).
- _(old)_ Phase E (Milestone 1 live check), then STOP for approval (B–D are done) from the audit (speaking order with drag per room, safe process runner + Stop Turn, tasks/worktrees/checkpoints, review-bound publishing, Milestone 1 check). Sandbox repo for the live check: `andresgastelo/omniai-sandbox` (private). Verify both in the cloud and on the person's PC.
- **v0.5.0 (after the person's first real Windows run):**
  - Real run results (Windows, the person's accounts): ChatGPT (GPT-6.2-Sol) and Antigravity replied and talked to each other. Gemini CLI refused: "This client is no longer supported for Gemini Code Assist for individuals… migrate to Antigravity". Claude and Muse "Install" did nothing (the Windows one-line `cmd /k` broke commands containing quotes and `|`).
  - Fixes: Windows terminal now runs a temporary .cmd file; `explainFailure()` cleans CLI noise and explains the Gemini retirement; Gemini falls back to `agy` automatically, and `agy:<model>` ids (Gemini Neon, from `agy models` or the `AGY_KNOWN` list) appear in the Gemini picker. Muse runs `muse exec --prompt-file` and `muse usage` gives sign-in state (both checked against the real Muse Code 1.5.5 binary, not signed in).
  - Git: `checkpoint(dir, msg, author, push)` commits as "<AI label> (omniAI)"; `gitGuide()` tells AIs the folder is shared history; `/api/project/git` (info, init, remote, push, diff), `/api/project/clone`.
  - 🔍 Reviews role (`reviewRound`, team review by outside reviewers with the git diff), 🔁 Keep improving (`keepImproving`), 🧬 Improve omniAI (clones this repo, `/api/project/try` runs it with node on port+100).
  - ⬆ Update now: `installUpdate()` downloads the raw program from the release (publish.yml now attaches raw binaries besides the zips; zip fallback via tar/unzip), renames the running exe to .old, swaps, and `restartInto()` restarts on the same port; the page reloads when /api/version reports the new version. **Not yet run on a real Windows/Mac** (first possible from 0.5.0 to a later version).
  - 56 tests.

## Next steps
0. Real-machine checks for v0.5.0: Claude and Muse Install on Windows now; Gemini via Antigravity (and Neon in the picker); Muse replies; a git push from 🌿 History; 🧬 Improve omniAI → Try; then publish 0.5.1 and test ⬆ Update now. Earlier v0.4.0 checks: a second Claude/Codex/Gemini account signing in separately; Meshy sign-in and one `meshy make`; Blender and Unreal detection on Windows; winget Node install; a real usage-limit message from each CLI (update `limitInfo` if the wording differs); the billing links.
1. The person (home after 5 p.m. on 2026-12-31) downloads the program for their computer, signs in to the CLIs (Claude Code, Codex, Gemini CLI, and Muse Code if they have it) on their computer and runs omniAI (see README, Option A). Fix whatever breaks on the first real run.
2. Check that the real output from Codex, Gemini and Muse Code is clean, with no extra log text in the reply. Confirm Muse Code's one-shot flag and update README/.env.example.
3. Try Antigravity with the real `agy` and Work mode with the real Claude Code, Codex and Gemini on a test project.
4. Check that discussion rounds stay useful (they don't just agree or repeat); tune the `DISCUSS` text if needed.
5. Optional: decide whether to rename the GitHub repo from `ai-roundtable` to `omniAI` (asked, not yet answered).

## How to run and test
- Run: `node server.js`, then open http://localhost:3000
- Quick checks with no keys: `curl localhost:3000/api/providers` shows which AIs are connected, and in which mode.
- Context-building check: `node -e 'const {buildMessages}=require("./server.js"); console.log(buildMessages("gemini", [], "hi", {claude:"A"}))'`

## Decisions made
- No dependencies, so anyone can run it with plain Node 18+.
- Paid subscriptions (ChatGPT Plus, Claude Pro, Gemini) do not include API access. Account mode goes through each company's official CLI instead of scraping websites, which would break those sites' rules and risk the accounts.
- If an AI has both an API key and a CLI, the key wins. Override with `CLAUDE_MODE`, `CHATGPT_MODE` or `GEMINI_MODE` (`account` or `api`).
- CLIs run in an empty temporary folder with tools off or read-only, so they cannot touch files.
- Other AIs' replies are folded into the next user turn, labelled `[Name said]:`, so every API keeps a valid user/assistant order.

- Work for this project stays in this repo only (the person's instruction). Don't add files to other repos such as cabinas-strike.

## Where things live
- Repo: https://github.com/andresgastelo/ai-roundtable (private), branch `main`
- `server.js`: providers, context building, API calls, CLI (account) calls
- `public/index.html`: the whole UI; chat history is kept in the browser's localStorage
- `.env.example`: all settings; the real `.env` is git-ignored

## Starter prompt (paste into any AI to continue)
> I'm continuing work on omniAI. Read `AGENTS.md`, `HANDOFF.md` and the end of `WORKLOG.md` in the repo andresgastelo/ai-roundtable (or the pasted copies below). Follow the logging rules in AGENTS.md. Then tell me the current state and propose the next step.

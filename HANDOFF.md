# omniAI — handoff

_Last updated: 2026-12-31 (v0.4.0) by Claude (Claude Code, cloud session)_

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
  - 50 tests (unit, server, 14 browser tests).

## Next steps
0. Real-machine checks for v0.4.0: a second Claude/Codex/Gemini account signing in separately; Meshy sign-in and one `meshy make`; Blender and Unreal detection on Windows; winget Node install; a real usage-limit message from each CLI (update `limitInfo` if the wording differs); the billing links.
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

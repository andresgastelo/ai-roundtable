# omniAI — what the app does (feature list)

The list of everything omniAI is supposed to do, for testers (people or AIs), for the AIs in the chat, and for whoever improves the app next.
If you test omniAI, go through each line and mark it ✓ works / ✗ broken / ⚠ blocked (and why).

## 1. Connecting AIs (🔌 Connect AIs)
- 1.1 Uses your own accounts through each company's official app. No API keys needed (keys are optional).
- 1.2 ChatGPT (Codex app), Claude (Claude Code: needs a paid Claude plan), Gemini, Antigravity (Google), Muse (Meta: needs a Meta Model API plan), Ollama (free, runs on your PC).
- 1.2b 🆓 Own AIs (v0.8.45): worker/seats.js (who: `custom:<slug>`, `ollama:<slug>`, keys in my-ais.json, OKs in my-oks.json), worker/compat.js (the OpenAI-compatible connection: streaming, stop, no redirects to other addresses, no automatic retries), worker/pricing.js (what counts as $0, live list, 10 minutes). Chat and read-only review; `custom:` never implements.
- 1.2c 🔒 This computer only per chat; `clearToSend` in server.js is the one gate before anything goes out: it answers 412 {ask} when project code or a so-far-local chat would go to a new place. Ollama seats share one line (OMNI_OLLAMA_PARALLEL changes that).
- 1.3 Each card shows: Not installed / Needs sign-in / ✓ Connected / ✓ Runs through Antigravity (Gemini on personal Google accounts). Buttons: Install, Sign in, Sign out.
- 1.4 Apps installed while omniAI is open are found without restarting (Windows PATH re-read).
- 1.5 Several accounts of the same AI (e.g. "Claude (Brother)"), each signed in separately.
- 1.5a Codex seat (`chatgpt:codex`): ChatGPT's Codex as its own teammate with the same sign-in; own role/model/order; starts Off, last in order.
- 1.5b Ollama implements: whole-file blocks saved by omniAI inside the folder (worker/localedit.js: no .git, .env, keys, links out, or paths outside), tests run by omniAI with up to 3 fix rounds, checkpoint under its name. Works in tasks, team builds and Work mode.
- 1.6 Capability badge per AI: 🛠 Native Tools (edits files itself) or 📝 Chat-Diff Fallback (sends a patch). 🧪 Test workspace access proves it.
- 1.7 Creative tools: Meshy (3D models, with a credit cap), Blender and Unreal Engine (found automatically, including unzipped Blender copies; "📁 I have it: choose where" if not; Blender installs with one click on Windows). Settings greys out tools that aren't set up.

## 2. The group chat
- 2.1 All AIs see each other's replies. Roles per AI: 💬 Replies, 👂 Listens, 🔍 Reviews, ✕ Off.
- 2.2 Speaking order: drag the AIs at the top (or Alt+←/→); the number badge shows who speaks when. Saved per chat.
- 2.3 One after another, or all at once (faster).
- 2.4 Discussion rounds (0–3). **Ends early when every AI answers PASS** (nothing new to add).
- 2.5 ★ Last one sums up: the last AI writes one combined answer.
- 2.6 @mentions: ask just one AI (even one that is listening).
- 2.7 Live status on each AI: pulsing = answering, green = done, red = error. Live progress text while it works.
- 2.8 ■ Stop ends the AI's app and everything it started.
- 2.9 When an AI fails: ↻ Retry or → Continue without it. An AI that is not signed in sits out the rest of that turn.
- 2.10 Usage-limit pause: waits and resumes by itself, or another AI takes over; "buy more" opens the company's own page.
- 2.11 Hover an AI: today's replies, last reply, limit, and the company's own usage text if it has one.
- 2.12 📌 Pinned brief per chat: key facts every AI sees on every turn, even in very long chats.
- 2.13 Your name (⚙️ Settings): the AIs see your messages as coming from you by name.
- 2.14 The AIs are told which omniAI version they run in, its features, and what they may do this turn, so they can tell you which feature to turn on.
- 2.15 Saved chats in the sidebar; ⬇️ Export chat as Markdown; Combine answers.
- 2.16 Per-AI model and thinking level (model button under each AI), e.g. Gemini Neon in both Gemini and Antigravity.

- 2.x ✍ Prompt: your own prompt put before every typed message, per chat or per 📁 project; folded in the chat.
- 2.y Model lists per AI: read from each app (your plan), with current fallbacks and notes about which use less of your limit.

- 2.z 📝 Make a brief: an implementation brief from the discussion (Goal, Agreed, Still open, Tasks, Done when, Risks), pin it or use it.

## 3. Files
- 3.1 📎 Attach, paste or drop files (up to 8, 20 MB each). Big pictures are shrunk.
- 3.2 Word, Excel, PowerPoint and OpenDocument text is read by omniAI so every AI can read it.
- 3.3 Pictures, PDFs, audio and video go to the AIs whose apps can open them; the others listen that turn; the chat says who could read what.

## 4. Agents and Work mode
- 4.1 🤖 Agents: Off / Research and make files / Also run code. The AIs work in the chat's own folder (📂 Chat files).
- 4.2 🛠 Work mode: the AIs edit your project folder, taking turns; each AI commits under its own name (optional push).
- 4.3 🚀 Build a game or app (as a team): plan → tasks per AI → build → review and fix rounds.
- 4.3b Command lines found and given to the AIs (Python, PowerShell 7 / Windows PowerShell, cmd, Git Bash / bash / zsh, Node.js), listed in Connect AIs.
- 4.3n 🎤 Talk and 🔊 Read (v0.8.40). Evidence-based discussion and summary with how sure the team is.
- 4.3o 🌐 English, Spanish, Simplified Chinese (v0.8.41): public/i18n.js translates at display time, dictionaries in public/lang/. AIs are told the language. AI and user text is never touched.
- 4.3p 🍴 Change an open-source project from the chat (v0.8.42): `openIntent` in lib.js, worker/opensource.js (GitHub search, licence), a Projects task for the AI you pick, your own GitHub copy (fork) on your click before Push.
- 4.3m 📚 Courses on request (v0.8.39): no button; worker/teach.js recognises the wish, one AI teaches, the others check. A question about a job ends with the offer of a course, "yes" starts it (v0.8.43).
- 4.3r 🔁 Keep going (v0.8.44): `keepGoing` in index.html, up to 50 steps on a Projects task, notes in PROGRESS.md, takeover at a usage limit, reviews every 3 steps, never pushes. `goOnIntent`, `openIntent` with `go`, `buildIntent` (team window), `reverseIntent` (REVERSE guide in server.js) in lib.js.
- 4.3t ● Signs of life and 🧾 where it stopped (v0.8.46): `startWork`, `showRun`, `lastRun` in index.html; worker/runlog.js writes runs.json (the last 20, cleaned) and adds omniAI's own log of that time to the details.
- 4.3u ▶ Start / ⟳ Restart Ollama (v0.8.46): `startOllama` in server.js, only on your click.
- 4.3s 📦 Build my own program (v0.8.45): worker/ownbuild.js + `OMNI_BUILD_OWN` in build.js. Bun 1.5.0 comes from npm without install scripts. The program knows it is an own build (`OMNI_OWN_BUILD`): port 3200, ~/.omniAI-my-build, no updates. The report is one GitHub issue per task ("🧪 Build report: …"), sent with the person's own gh sign-in, only as they read it; without sign-in a prefilled link.
- 4.3q 📱 Android apps (v0.8.43): `androidIntent` in lib.js, "It should run: on an Android phone" in the team window, worker/android.js (tools, starter project, build, phone), 📱 APK button.
- 4.3l 🚀 omniAI releases its own updates (v0.8.39): owner only, opt-in, worker/release.js; 📝 homework after each improvement.
- 4.3k 🖥 Do it for me (v0.8.39): one AI in a visible browser with its own profile; you allow every step that sends. Websites only; desktop programs: not yet.
- 4.3j ⚡ Save tokens (v0.8.38): older turns condensed without an AI call, short answers, all at once, at most 1 discussion round, low thinking where listed, shared tools only when the message may need them; estimate shown. Chat search and rename.
- 4.3i 🌐 One-click web browser tool (v0.8.36): fills in Playwright MCP with --isolated and your default browser (v0.8.37: Brave, Chrome or Edge). "✓ Works" means it opened a page. Under a reply: 🧰 which shared tools were really used (Claude, ChatGPT / Codex).
- 4.3h 🧰 Shared tools (v0.8.35): local MCP tools added once; per role (chat / build / read-only for reviews); Claude, Codex, Gemini (build only). Tools at a web address: not yet.
- 4.3g 🧬 Improve omniAI (v0.8.33): problems from its own log (🔎), the next improvement (🧠), and 🤖 Hands-off (plan → build → tests → blind reviews → at most 2 fix rounds, then it stops before Push). Tested with stand-in AIs, not yet with real ones.
- 4.3f 🖼 Make a picture from the chat (v0.8.32): your ChatGPT plan through the Codex app, or free with ComfyUI (Z-Image Turbo or your own workflow); AIs grade it; then "Make it 3D" or "Bring it to life". Not yet run with a real ChatGPT sign-in.
- 4.3e 🎬 Make a video from the chat (v0.8.31): free through ComfyUI (Wan 2.2 5B built in, or your own workflows), AIs grade stills. Not yet run with the real model on a graphics card.
- 4.3d 🎨 Make a 3D model from the chat (v0.8.30): price first, one paid request, game/print/CAD files, AIs grade it. Not yet tried with a real Meshy account.
- 4.3c Meshy: existing models first (tasks list / download), new ones "as they see fit" (credit cap) or "ask me first"; rig/animate/retexture; --workspace keeps files in the project.
- 4.3d 📦 My own assets folder: listed for the AIs in Work mode; copied into assets/mine/, originals never changed.
- 4.3f 💡 Suggest a feature: filled-in GitHub issue form (feature_request.yml) opened in the browser; the user submits with their own account; only version + OS added (optional). 🧬 Improve omniAI lists open enhancement issues (most 👍 first) with "Work on this" → task + suggestion prefilled for discussion.
- 4.3e 🧬 Improve omniAI: omniAI's own code as a project + task (Plan with a pasted report → Implement by Antigravity → blind Review + tests → ▶ Try this version (own data, no updates) → Push / Open PR).
- 4.3a ▶ Play: the game/app runs in a window inside omniAI (team card, Work mode bar, task header), served read-only from the project folder at http://127.0.0.1:<omniAI port + 1> (a separate origin from omniAI's page; no hidden files; never outside the folder). ↻ Reload, 🌐 Open in browser. Finds index.html, dist/, build/, public/ or web/index.html.

## 5. GitHub and Projects (📁 Projects)
- 5.1 GitHub status: "✓ GitHub connected as <you>", or 🔑 Sign in to GitHub (installs Git and the GitHub app if needed; notices the sign-in by itself; you sign in on github.com; omniAI never sees your password).
- 5.2 ✨ New app on GitHub: makes a new private repository with your account and adds it as a project.
- 5.3 ⬇ Get from GitHub (owner/name) or add a local git folder. Clear errors: not signed in / no access / does not exist.
- 5.4 Tasks: each task gets its own branch and copy (worktree) from the latest base; your folder is never changed.
- 5.5 Plan → Implement → Review → Ship. One implementer (any AI: ChatGPT, Gemini, Antigravity, …); swapping revokes the old one at once.
- 5.6 Reviewers are read-only and review the exact candidate commit.
- 5.7 Checkpoints before/after each implementer turn; ⏪ Restore; squash into one commit for review.
- 5.8 ▶ Run tests: omniAI runs them; full log kept; AIs get the tail.
- 5.9 AIs without file tools send a diff; omniAI checks it; you click Apply.
- 5.12 (v0.8.27: exit codes of test commands are proven on real Windows before each release; silent failures say so.) Fix rounds: after every implementer turn omniAI runs the tests on that checkpoint and sends failures back (0–5 rounds, default 2). Ollama can make anchored edits and ask to read numbered lines.
- 5.13 Verification gate: Push needs the tests passed on exactly the approved commit, or your explicit OK; ▶ Run tests from the Push dialog. Secret isolation for AI apps and tests (OMNI_PASS_ENV to allow named variables); test-command policy.
- 5.14 🧠 Project memory (verified facts only; AIs propose with "MEMORY:", you confirm). 🔁 Handoff note when the implementer changes. ⟳ Update from base (merge, conflicts refused). Crash recovery: unsaved task work becomes a checkpoint on restart.
- 5.15 📊 Outcomes per project (local only) with tips; 🔁 Replay a task with another AI from the same start; ⏱ time budget per turn; 🔒 Local only tasks (Ollama only).
- 5.11 ⚡ Parallel tasks: up to four tasks at once, each with its own builder (default Codex, Antigravity, Claude Code, Ollama), branch and copy; then blind reviews (default ChatGPT and Gemini) of each candidate. You open, test and push each one yourself.
- 5.10 🚀 Push / Open PR: shows repo, base, branch and commit; you approve that exact commit; secret scan; exact push (never forced); one pull request (reused on retry). The AIs can never push.

## 6. App
- 6.1 Double-click program for Windows / Mac / Linux. Click the version number → ⬆ Update now.
- 6.1a Safe updates: a new version must start before it replaces yours; if Windows blocks it (Smart App Control, antivirus) nothing changes and the app says why; if it doesn't come up after switching, omniAI goes back to the previous version by itself; the previous version is kept as .old. Checked on a real Windows machine before every release.
- 6.1d Installs the programs too (v0.8.40): worker/programs.js is the one list (Git, GitHub CLI, Claude Code, Codex, Antigravity CLI, Muse; Ollama only when asked). Used by the installer and by Connect AIs › Install everything missing. `OMNI_PROGRAMS=none|core|all`.
- 6.1b Windows Node.js install (official Windows path, works with Smart App Control on): one line pasted in Command Prompt installs Node.js if missing, omniAI, a desktop + Start menu shortcut, starts it and opens the browser. Versions side by side; updates switch only after the new version starts and roll back by themselves; chats and settings kept. The .exe/zip is labelled "unsigned, may be blocked by Smart App Control" until it is signed.
- 6.1c Companies (ENTERPRISE.md): silent per-user install (`OMNI_NO_START`), pinned version (`OMNI_INSTALL_VERSION`), IT-managed updates (`OMNI_UPDATES=off`), SHA256SUMS.txt per release.
- 6.2 🧬 Improve omniAI: the AIs can work on omniAI's own code.
- 6.3 ⚙️ Settings: team instructions, your name, Work mode folder, permissions, git options, combine author; Copy diagnostics.

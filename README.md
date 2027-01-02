# omniAI

![omniAI](docs/screenshot.png)

**Your AI team in one chat.** Ask once and ChatGPT, Claude, Gemini, Antigravity, Muse and free local models (Ollama) all answer. They see each other's replies, discuss, correct each other, and can even build software together with your approval. **No API keys:** omniAI uses the AI accounts you already pay for, through each company's official app. Free and open source (GPL-3.0).

[Español](README.es.md) · [简体中文](README.zh.md) · [⬇ Download](https://github.com/andresgastelo/ai-roundtable/releases/latest) · [What it can do](FEATURES.md) · [Contribute](CONTRIBUTING.md) · [Discussions](https://github.com/andresgastelo/ai-roundtable/discussions)

### Who it's for
- **Professionals and businesses:** get a second, third and fourth opinion at once on a contract, a plan, a spreadsheet or code, and one combined answer at the end.
- **Students:** compare explanations, check answers, and attach your PDFs, slides and documents.
- **Builders and teams:** give a task to the team. One AI writes the change in its own copy of your GitHub project, the others review it, tests run, and only your click opens the pull request.
- **Creators:** the AIs can drive Meshy, Blender and Unreal Engine to make 3D assets and games.

### Highlights
- Any mix of AIs, in the speaking order you drag; discussion rounds that stop when everyone agrees; a sum-up at the end.
- Files: pictures, PDFs, Word, Excel and PowerPoint go to the AIs that can read them.
- 🤖 Agents (research and make files), 🛠 Work mode (edit your folder), 📁 Projects (GitHub branches, reviews, pull requests).
- Pauses when an AI hits its usage limit and continues by itself; ■ Stop really stops.
- Runs on your computer. No omniAI servers, no tracking.

### Help make it better
omniAI is built by its users, and AI assistants are welcome contributors too. [Report a bug](https://github.com/andresgastelo/ai-roundtable/issues/new?template=bug_report.yml), [suggest a feature](https://github.com/andresgastelo/ai-roundtable/issues/new?template=feature_request.yml), share what you made in [Discussions](https://github.com/andresgastelo/ai-roundtable/discussions), or send a pull request ([how](CONTRIBUTING.md)). ⭐ Star the repo if it helps you: it helps others find it.

### Roadmap
- Browse GitHub issues and pull requests from the chat and turn them into tasks; merge and clean up from omniAI.
- Signed Windows program and signed Mac app. SignPath Foundation declined free signing for now (the project needs more public visibility first); we'll apply again as omniAI grows. Until then the Node.js install is the official Windows path.
- More AIs and local models; more languages (English, Spanish and Simplified Chinese are done).
- Ideas welcome: [open a feature request](https://github.com/andresgastelo/ai-roundtable/issues/new?template=feature_request.yml).

## The problems with one AI, and what omniAI does about them
| The problem | What is known | What omniAI does |
|---|---|---|
| **It sounds sure when it is wrong.** | Models are trained and tested in a way that rewards guessing over saying "I don't know" ([OpenAI, 2025](https://openai.com/index/why-language-models-hallucinate/)). | Several different AIs answer on their own, then look for mistakes in each other's answers. The summary says how sure they are and where they disagree. |
| **It tells you what you want to hear.** | In a 2026 study of 11 AI systems they agreed with users about 49% more often than people did ([Stanford](https://news.stanford.edu/stories/2026/03/ai-advice-sycophantic-models-research)). | Other AIs, from other companies, are asked to disagree. In projects each reviewer works alone first. |
| **Debate can also make it worse.** | AIs can talk each other into a wrong answer ([Wynn et al., 2025](https://arxiv.org/abs/2509.05396)). | First answers are independent, and changing your mind needs a reason that can be checked. Code is judged by tests that omniAI runs itself, not by what an AI says. |
| **You run into limits.** | Higher limits are the top reason people pay for AI, at 38% ([PYMNTS, 2026](https://www.pymnts.com/report/study/ai-users-hit-the-wall-and-reach-for-their-wallets/)). | It uses the plans you already have, hands work to another AI at a limit, runs free models on your own computer, and ⚡ Save tokens makes limits last longer. |

It does not make AIs infallible. Check what matters to you.

## Download and run (no coding needed)

### Windows (recommended): the Node.js install

Open **Command Prompt** (Start → type `cmd`) and paste this one line:

```
curl -fsSLo "%TEMP%\omniai-install.cmd" https://raw.githubusercontent.com/andresgastelo/ai-roundtable/main/install/install.cmd && "%TEMP%\omniai-install.cmd"
```

It installs everything omniAI needs: Node.js, Git, GitHub and the official apps of Claude, ChatGPT / Codex, Antigravity and Muse, each from its own maker, only what you don't have yet (say Yes each time Windows asks; it takes 5 to 10 minutes). It asks before Ollama, which is big. Then it downloads the latest omniAI, puts an **omniAI** shortcut on your desktop and in the Start menu, starts omniAI and opens your browser. Paste the line; don't download installer files with your browser and double-click them: Smart App Control also blocks downloaded `.cmd` files (a file curl downloads isn't marked as "from the internet", so it isn't blocked). Companies: see [ENTERPRISE.md](ENTERPRISE.md).

This is the official Windows path because it works with **Smart App Control** on: it only runs programs Windows already trusts (Node.js, winget, curl, tar), so there is nothing to unblock and you never need to turn Smart App Control off. Next time, double-click the **omniAI** desktop shortcut. Your chats are kept (same address, `http://localhost:3000`), and if you used the .exe before, your chats and settings carry over.

**Updates never break omniAI:** click the version number at the top left → **Update now**. The new version is downloaded next to the old one (`%LOCALAPPDATA%\omniAI\versions\`), must start before omniAI switches to it, and if it doesn't come up, omniAI goes back to the old version by itself and tells you. The previous version is always kept. Running the install line again repairs an install.

### Mac and Linux

Download the zip for your computer from the **[Releases page](https://github.com/andresgastelo/ai-roundtable/releases/latest)**, unzip it and follow `START-HERE.txt`. (The Node.js install also works: `node install.js` from `install/`.)

### Windows .exe (not recommended yet)

`omniAI-windows-unsigned.zip` / `omniAI-windows.exe` are still on the Releases page, but the program is **not code-signed** (SignPath Foundation declined free signing for now; we'll re-apply as the project grows), so **Windows Smart App Control may block it** ("Smart App Control blocked an app that may be unsafe", with no Run anyway button). If that happens, use the Node.js install above instead; your chats carry over. The .exe also updates safely: the new version must start before it replaces the old one, it rolls back by itself if it doesn't come up, and the previous version is kept as `omniAI-windows.exe.old`.

omniAI checks for new versions each time it opens and shows a link when one is available.

### Running from a git checkout (developers)

`git clone https://github.com/andresgastelo/ai-roundtable && cd ai-roundtable && node server.js`. **Update now** runs `git pull --ff-only`.

## Publishing a new version (maintainers)
1. Raise `version` in `package.json` and add a section for it in `CHANGELOG.md`; push.
2. On GitHub, open **Actions**, then **Publish release**, then **Run workflow**. It runs the tests, builds all four programs and publishes them as a Release.

Every push also builds test copies (Actions, then **Build omniAI programs**, then **Artifacts**).

To build them yourself: install [Bun](https://bun.sh), then run `bun build.js` (output in `dist/`).

## Setup

You can connect each AI in one of two ways. You can mix them.

### Option A: use your paid accounts (no API keys)

Easiest: open omniAI and click **Connect AIs**. Each AI has **Install**, **Sign in** and **Sign out** buttons, and a status (Connected / Needs sign-in / Not installed). The buttons open a terminal window that runs the steps below for you. Tick any combination of connected AIs at the top of the chat; omniAI remembers your choice.

By hand:

omniAI runs each company's official app in the background, signed in with your own account, so it uses your existing ChatGPT, Claude and Gemini subscriptions.

1. Install Node.js 18 or newer.
2. Install the three official command-line apps:
   ```
   npm install -g @anthropic-ai/claude-code @openai/codex @google/gemini-cli
   ```
3. Sign in to each one once. A browser window opens for each:
   - Claude: run `claude`, choose your Claude account, then type `/exit`
   - ChatGPT: run `codex login` and choose **Sign in with ChatGPT**
   - Gemini: run `gemini`, choose **Sign in with Google**, then type `/quit`
4. In this folder, run `node server.js` and open http://localhost:3000

Each AI whose app is installed and signed in appears checked at the top of the page.

**Muse** works through Meta's Muse Code app, which you sign into with your Meta developer account. Install it with `curl -fsSL https://dev.meta.ai/install.sh | bash` (macOS/Linux) and sign in by running `muse` once. Then tell omniAI how to run it with one message, by adding a line to `.env`:
```
MUSE_CLI_COMMAND=muse -p
```
omniAI runs it with `muse exec --prompt-file …` (checked against Muse Code 1.5.5), so no setting is needed; `MUSE_CLI_COMMAND` still overrides it. Muse Code may need a Muse Code plan from Meta.

Good to know:
- Replies take a little longer than with API keys, because each message starts the app fresh.
- Messages count against your normal subscription limits, the same as chatting in each app.
- The apps run in an empty temporary folder, with tools switched off (Claude) or read-only (ChatGPT, Gemini), so they can't touch your files.
- This is for your own personal use on your own computer. Each provider's terms apply to how you use your account.

**Antigravity**: install Google's Antigravity CLI (`agy`) from its download page (Connect AIs has a button), run `agy` once and sign in with Google. omniAI runs it with `agy -p`. Not yet tested against the real app; if it fails, set `ANTIGRAVITY_CLI` to the full path of `agy`.

### Option B: API keys

Copy `.env.example` to `.env` and paste in any keys you have:
- Claude: https://console.anthropic.com
- ChatGPT: https://platform.openai.com/api-keys
- Gemini: https://aistudio.google.com/apikey
- Muse: https://developer.meta.com/ai (Meta Model API, still a preview)

If an AI has an API key, omniAI uses the key. To force a choice, set `CLAUDE_MODE`, `CHATGPT_MODE` or `GEMINI_MODE` to `account` or `api` in `.env`.

## What you can do

- **Choose who replies.** Each AI in the top bar is 💬 Replies, 👂 Listening (it sees the whole conversation and stays quiet until you need it) or ✕ Off.
- **@mention** to ask just one or a few: `@claude`, `@chatgpt`, `@gemini`, `@antigravity`, `@muse`. The others keep listening.
- **★ Combine answers** turns several answers into one final answer, noting where the AIs disagreed.
- **🛠 Work mode** (off by default): Claude Code, Codex (ChatGPT) and Gemini can read and edit files in one project folder you choose in Settings. They take turns so they never edit at the same time. Use a folder in git or backed up.
- **🚀 Build a game or app:** one goal, and the AIs plan, build, review and fix it together in a project folder. Then press **▶ Play** to play it or try it inside omniAI (3D models from Meshy load too).
- **Model and thinking level** per AI: click the model name under each AI.
- **More accounts:** Connect AIs > More accounts adds someone else's Claude, ChatGPT or Gemini (a family member, a coworker, another company). Each keeps its own sign-in in `~/.omniAI/accounts` and shows up as its own AI, e.g. "Claude (Brother)". Antigravity and Muse support one account for now.
- **🍴 Change any open-source project:** type "get the open-source game 2048 and add a dark mode" (or paste a GitHub link). omniAI downloads a copy and shows its licence, an AI changes it, and you keep typing what to add next.
- **🖥 Do it for me:** type "go to … and …" and one AI works in a browser window while you watch. Nothing is sent, bought or posted until you click Allow.
- **📚 Ask to be taught:** "teach me Python" gets you a course, one lesson at a time, with exercises and quizzes. Ask about a job, and your AIs offer a course for it.
- **🔁 Long work:** "continue development of X" lets one AI build step after step while the others check it. Nothing is pushed without you.
- **🔍 Take things apart:** attach a file and type "reverse engineer this".
- **📱 Android apps:** "make an android app that…" ends in an APK file for your phone. omniAI downloads the free tools it needs.
- **🆓 Free and own AIs:** add free online models with your own free OpenRouter key, a company's own AI server, or several local AIs (Ollama), each with its own part in the team. "Free models only" checks the price before messages. **🔒 This computer only** keeps a chat on your computer and works without internet.
- **📦 Build my own program:** change omniAI with 🧬 Improve omniAI and turn your version into your own program. You can send a report of it to omniAI's GitHub, after reading it.
- **● Signs of life:** long work shows the step, the AI, the changed files and when it was last heard. After a crash omniAI says where it stopped, and you can continue.
- **⚡ Save tokens:** one switch that makes your plan limits last longer in long chats and brings answers sooner. Code and files are never shortened.
- **🧰 Shared tools (MCP):** add a tool once in Connect AIs, and Claude, ChatGPT / Codex and Gemini (when it builds) can use it. You choose whether for chat, building or read-only in reviews. Its keys stay on your computer.
- **🧬 Improve omniAI:** omniAI lists problems it noticed in its own log, and your AIs can fix them or find the next improvement: plan, build, test and review, hands-off if you like. Only you push.
- **🖼 Make a picture:** type “draw…” or “make a picture of…”. Your own ChatGPT plan makes it (Plus or higher, no API key), or ComfyUI free on your computer. Your AIs grade it, and one click turns it into a 3D model or a video.
- **🎬 Make a video:** type “generate a video of…”. It is made free on your own computer with ComfyUI (you need a good graphics card), plays in the chat, and your AIs grade it.
- **🎨 Make a 3D model:** type “make me a 3D model of…” (or press 🎨). You see the price in your own Meshy credits first; then it appears in the chat, and your AIs grade it.
- **🎨 Creative tools:** with Work mode set to "edit files and run commands", the AIs can use Meshy (`meshy make` with your Meshy account, capped by "credits per model" in Settings), Blender (background Python) and Unreal Engine 5 (editor Python via `UnrealEditor-Cmd -run=pythonscript`). omniAI finds Blender and Unreal in their usual install folders; otherwise set `BLENDER_PATH` or `UNREAL_EDITOR_PATH` in `.env`.
- **⏸ Usage limits:** omniAI pauses, resumes by itself when the limit resets (read from the AI's message, or every 15 minutes), and tells every AI. Settings can switch to "hand its part to another AI". "Get more usage" opens the company's own billing page; turning on paid extra usage there lets the AI keep going. omniAI never handles payment details.
- **🔍 Reviews:** set an AI to Reviews and it gives feedback after the others, including on their code changes (git diff), without touching files.
- **🌿 Git collaboration:** in Work mode every AI's changes are committed under its own name; 🌿 History shows the log, links GitHub and pushes (with your own GitHub sign-in). Settings > ⬇ Get a project from GitHub downloads a project to work on.
- **🧬 Improve omniAI** and **🔁 Keep improving:** the AI team works on omniAI's own code (or any project) and keeps improving it in cycles of pick → build and test → feedback → fix. See AGENTS.md "Publishing a new version".
- **⬆ Update now:** click the version number to check; one click installs a new version and restarts.
- **Saved chats** in the sidebar, **export** to Markdown, **team instructions** in Settings (for example, "answer in Spanish").

## How it works

- **Then discuss**: after they all answer you, the AIs can take 1–3 extra turns replying to each other (agreeing, correcting, adding), without you typing anything. **Stop** ends a discussion early. Set it to "No" if you only want their answers.

- **Take turns** (the default): Claude answers first, then ChatGPT answers after reading Claude's reply, then Gemini, then Muse, each reading every reply before it. This lets them build on or correct each other.
- **All at once**: all of them answer at the same time without seeing each other's replies for that message. They still see every earlier reply on the next turn.
- The chat is saved in your browser. **New chat** clears it.
- Your API keys, if you use any, stay in `.env` on your computer and are only sent to each provider's own API.
- Every message resends the whole conversation, so long chats use more of your limits or API credit.

## Subscriptions vs. API keys

A ChatGPT Plus, Gemini, or Claude Pro subscription does **not** include API access. That's why Option A goes through each company's official app instead: those apps accept your normal account sign-in. API keys (Option B) are billed separately, pay-as-you-go.

## License

omniAI is free software: you can redistribute it and/or modify it under the terms of the [GNU General Public License v3.0](LICENSE). It comes with no warranty. Code signing: see [CODE_SIGNING_POLICY.md](CODE_SIGNING_POLICY.md).

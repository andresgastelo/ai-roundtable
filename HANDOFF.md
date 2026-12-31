# omniAI — handoff

_Last updated: 2026-12-31 by Claude (Claude Code, cloud session)_

## What this is
omniAI is one chat window where Claude, ChatGPT, Gemini and Muse (Meta) all answer the user and all see the whole conversation, including each other's replies. It is a zero-dependency Node.js app (`server.js` plus `public/index.html`).

## Current state
- **Works (tested):** the conversation each AI receives is built correctly, so each sees the user's messages and every other AI's replies. The UI ran in a headless browser with stand-in replies. "Take turns" mode passed each AI the earlier replies in order.
- **Account mode** (use the person's own subscriptions, no API keys): runs the official CLIs, `claude` (Claude Code), `codex` (OpenAI Codex, "Sign in with ChatGPT") and `gemini` (Gemini CLI, Google sign-in).
  - Claude via account mode returned a real reply (from a cloud session's own sign-in).
  - Codex and Gemini were installed but **not signed in** during testing. They returned clear "not signed in" errors. A real signed-in reply has **not been tested yet**.
- **API mode:** code for the Anthropic, OpenAI, Gemini and Meta Model APIs exists but has **never been run with real keys**.
- **Muse:** API key only (Meta has no account sign-in CLI). The default model `muse-spark-1.1` is from Meta's docs; other sources list newer IDs. Confirm it in the Meta dashboard.

## Next steps
1. The person signs in to the three CLIs on their computer and runs omniAI (see README, Option A). Fix whatever breaks on the first real run.
2. Check that Codex's and Gemini's real output is clean, with no extra log text in the reply.
3. Optional: decide whether to rename the GitHub repo from `ai-roundtable` to `omniAI` (asked, not yet answered).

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

## Where things live
- Repo: https://github.com/andresgastelo/ai-roundtable (private), branch `main`
- `server.js`: providers, context building, API calls, CLI (account) calls
- `public/index.html`: the whole UI; chat history is kept in the browser's localStorage
- `.env.example`: all settings; the real `.env` is git-ignored

## Starter prompt (paste into any AI to continue)
> I'm continuing work on omniAI. Read `AGENTS.md`, `HANDOFF.md` and the end of `WORKLOG.md` in the repo andresgastelo/ai-roundtable (or the pasted copies below). Follow the logging rules in AGENTS.md. Then tell me the current state and propose the next step.

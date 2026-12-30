# omniAI

One chat window that talks to Claude, ChatGPT, Gemini and Muse (Meta) at the same time. Every AI sees everything you type and everything the other AIs reply.

## Setup

You can connect each AI in one of two ways. You can mix them.

### Option A: use your paid accounts (no API keys)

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

**Muse has no sign-in app**, so it needs an API key (Option B). Without one it is simply left out.

Good to know:
- Replies take a little longer than with API keys, because each message starts the app fresh.
- Messages count against your normal subscription limits, the same as chatting in each app.
- The apps run in an empty temporary folder, with tools switched off (Claude) or read-only (ChatGPT, Gemini), so they can't touch your files.
- This is for your own personal use on your own computer. Each provider's terms apply to how you use your account.

### Option B: API keys

Copy `.env.example` to `.env` and paste in any keys you have:
- Claude: https://console.anthropic.com
- ChatGPT: https://platform.openai.com/api-keys
- Gemini: https://aistudio.google.com/apikey
- Muse: https://developer.meta.com/ai (Meta Model API, still a preview)

If an AI has an API key, omniAI uses the key. To force a choice, set `CLAUDE_MODE`, `CHATGPT_MODE` or `GEMINI_MODE` to `account` or `api` in `.env`.

## How it works

- **Take turns** (the default): Claude answers first, then ChatGPT answers after reading Claude's reply, then Gemini, then Muse, each reading every reply before it. This lets them build on or correct each other.
- **All at once**: all of them answer at the same time without seeing each other's replies for that message. They still see every earlier reply on the next turn.
- The chat is saved in your browser. **New chat** clears it.
- Your API keys, if you use any, stay in `.env` on your computer and are only sent to each provider's own API.
- Every message resends the whole conversation, so long chats use more of your limits or API credit.

## Subscriptions vs. API keys

A ChatGPT Plus, Gemini, or Claude Pro subscription does **not** include API access. That's why Option A goes through each company's official app instead: those apps accept your normal account sign-in. API keys (Option B) are billed separately, pay-as-you-go.

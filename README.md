# AI Roundtable

One chat window that talks to Claude, ChatGPT, and Gemini at the same time. Every AI sees everything you type and everything the other AIs reply.

## Setup

1. Install Node.js 18 or newer.
2. Copy `.env.example` to `.env` and add your API keys:
   - Claude: https://console.anthropic.com
   - ChatGPT: https://platform.openai.com/api-keys
   - Gemini: https://aistudio.google.com/apikey
3. Run `node server.js` and open http://localhost:3000

There are no dependencies to install. If you leave a key out, that AI is skipped.

## How it works

- **Take turns** (the default): Claude answers first, then ChatGPT answers after reading Claude's reply, then Gemini answers after reading both. This lets them build on or correct each other.
- **All at once**: all three answer at the same time without seeing each other's replies for that message. They still see every earlier reply on the next turn.
- The chat is saved in your browser. **New chat** clears it.
- Your API keys stay in `.env` on your computer and are only sent to each provider's own API.
- Each API call is billed to your account with that provider. Every call resends the whole conversation, so long chats cost more.

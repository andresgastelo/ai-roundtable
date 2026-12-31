# omniAI architecture

```
 Browser (public/index.html)                 omniAI server (server.js, on 127.0.0.1 only)
 ┌────────────────────────────┐   POST /api/reply   ┌──────────────────────────────────────┐
 │ chat UI, history in         │ ─────────────────▶ │ buildMessages(): this AI's view of   │
 │ localStorage, AI choice,    │  one call per AI   │ the shared chat (others' replies     │
 │ take-turns / discussion     │ ◀───────────────── │ labelled "[Name said]")              │
 │ loop                        │     { text }       │                                      │
 └────────────────────────────┘                    │ callProvider()                       │
                                                   │   ├─ account mode → callCli():        │
                                                   │   │    claude -p / codex exec /       │
                                                   │   │    gemini -p / MUSE_CLI_COMMAND   │
                                                   │   │    (signed in with the user's     │
                                                   │   │     own accounts; empty temp dir) │
                                                   │   └─ api mode → HTTPS to Anthropic,   │
                                                   │        OpenAI, Google, Meta           │
                                                   │ /api/setup  status + install/sign-in │
                                                   │             (opens a terminal window) │
                                                   │ /api/version, /api/update             │
                                                   └──────────────────────────────────────┘
```

- **The browser drives the conversation.** It decides the order (take turns or all at once) and the discussion rounds, calling `/api/reply` once per AI. The server is stateless: each call carries the history.
- **Every AI sees the same conversation.** For each AI the history becomes alternating user/assistant messages. That AI's own replies are "assistant" messages; the user's text and the other AIs' replies go into "user" messages.
- **Account mode** runs the official CLI apps instead of web scraping, so it stays within each provider's terms and the user's own sign-in.
- **Packaging:** `build.js` (Bun) builds the page into one program per platform; settings (`.env`) and the log (`omniAI.log`) live next to the program.
- **Safety:** the server listens on 127.0.0.1 only and checks the Host header; POSTs need `x-omniai: 1`; requests are size-limited; the CLI apps run with tools off or read-only.

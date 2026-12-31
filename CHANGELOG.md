# Changelog

All notable changes to omniAI. Versions follow [Semantic Versioning](https://semver.org).

## 0.2.0 — 2026-12-31
- Connect AIs screen: install, sign in and sign out for each AI, with its status.
- Use any combination of AIs; omniAI remembers your choice.
- The AIs can reply to each other ("Then discuss"), with a Stop button.
- Muse through Muse Code (one setting needed; see README).
- Single-file programs for Windows, Mac and Linux, built automatically on every update.
- The version is shown in the app, with a notice when a newer version is published.
- Safety and reliability: request size limits, timeouts, a local-only server with a Host check, a troubleshooting log (`omniAI.log`, no secrets).
- Automated tests, run before every build.
- Long chats send only the most recent 30 rounds to each AI (`MAX_HISTORY_ROUNDS`).

## 0.1.0 — 2026-12-30
- First version: one chat with Claude, ChatGPT and Gemini sharing the conversation; account mode through the official apps; optional API keys.

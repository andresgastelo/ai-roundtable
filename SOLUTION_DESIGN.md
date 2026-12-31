# omniAI: solution design

_Author: Claude, acting as solutions engineer · 2026-12-31 · living document; update it when the design changes_

## 1. Executive summary
omniAI is a **multi-AI collaboration client**: one conversation in which Claude, ChatGPT, Gemini and Muse all hear the user, see each other's replies, and can debate and then converge on one answer.

Its key design choice is **"bring your own subscription"**: it drives each vendor's official app (CLI), signed in with the user's own account. That means no API keys, no extra billing, and no credentials passing through omniAI.

It runs entirely on the user's computer. Nothing is hosted, and no data leaves the machine except to the AI vendors the user chose.

**The problem it solves:** people who pay for several AIs copy and paste between tabs to compare answers, catch mistakes and get a second opinion. That is slow, loses context, and the AIs never see each other's reasoning.

## 2. Who it is for
| Persona | Need | What omniAI gives them |
|---|---|---|
| Power user with several subscriptions | Best answer, fewer mistakes | Every AI answers; they cross-check each other; Combine answers merges them into one |
| Builder or team lead (for example, the Cabinas Strike team) | Several AIs working the same project | Shared chat, group instructions, exportable transcripts, handoff docs |
| Non-technical user | Just wants it to work | One download, a Connect AIs screen, plain-language errors |

## 3. Architecture
```
Browser UI ──HTTP (127.0.0.1 only)──▶ omniAI local server ──▶ Adapter per AI
  chats, @mentions, discussion,          context builder         ├─ Account mode: official CLI (claude / codex / gemini / muse)
  combine, export                        safety checks           └─ API mode (optional): vendor HTTPS API
                                         setup / diagnostics
```

**Principles**
1. **Local-first and private.** Chats live in the browser's local storage; the server listens on this computer only.
2. **Adapters isolate the vendors.** Each AI is one entry in `PROVIDERS`, `CLI` and `SETUP`, so a vendor change touches one place.
3. **Stateless server.** Each request carries its context, so crashes and restarts lose nothing.
4. **Zero runtime dependencies.** This keeps the supply-chain risk small, and the app ships as one file per platform.
5. **Honest UX.** Every AI's success or failure is shown separately; nothing fails silently.

## 4. Features
Priority: **P0** = in v0.3.0 (built now) · **P1** = next · **P2** = later.

| Feature | Why | Priority / status |
|---|---|---|
| One chat, all AIs, shared context | Core promise | ✅ shipped |
| Use your own accounts (official CLIs) | No API keys or extra cost | ✅ shipped |
| Any combination of AIs | User choice | ✅ shipped |
| AI-to-AI discussion rounds | AIs critique and improve each other | ✅ shipped |
| Connect AIs screen | Setup without a terminal | ✅ shipped |
| Updates via GitHub Releases | Users stay current | ✅ shipped (needs a public repo) |
| **Multiple saved chats** (sidebar, switch, delete) | Real work spans topics | **P0 ✅ v0.3.0** |
| **@mentions** (`@claude @gemini …`) | Ask one or some AIs without unticking | **P0 ✅ v0.3.0** |
| **Combine answers** (one AI merges all replies into a final answer) | Turns a debate into a decision | **P0 ✅ v0.3.0** |
| **Group instructions** (custom rules for every AI) | Consistent tone, language and project context | **P0 ✅ v0.3.0** |
| **Readable formatting** (headings, lists, code) and a copy button | AI answers are full of Markdown | **P0 ✅ v0.3.0** |
| **Retry one AI** | Recover from a single failure without resending | **P0 ✅ v0.3.0** |
| **Export chat** (Markdown file) | Share, archive, hand off | **P0 ✅ v0.3.0** |
| **Response time per answer** | Shows which AI is slow | **P0 ✅ v0.3.0** |
| **Automatic retry for temporary errors** (API mode) | Rate limits and outages | **P0 ✅ v0.3.0** |
| **Diagnostics** (copyable support info) | Fast troubleshooting | **P0 ✅ v0.3.0** |
| Live streaming of answers as they are typed | Feels faster | P1: the CLIs support stream-json; needs a streaming endpoint |
| Attach files and images | Ask about documents and screenshots | P1: each CLI accepts files differently; needs an adapter per AI |
| Roles per AI (for example, "Claude = reviewer") | Structured debates | P1 |
| Voting and confidence (AIs rate each other's answers) | Pick the best answer automatically | P2 |
| Search across all chats | Find past answers | P2 |
| Encrypted sync between devices | Same chats on phone and PC | P2: needs a backend; conflicts with local-first, so it would be opt-in |
| Team workspaces and admin controls | Business use | P2 |
| Signed installers (Windows, macOS) | No security warnings | P2: needs Apple and Microsoft developer accounts |

## 5. Challenges and how we handle them
| # | Challenge | Risk | How we handle it | Status |
|---|---|---|---|---|
| 1 | **Vendor terms of service** | Automating a consumer website can get an account banned | We use only the vendors' official CLIs, which are designed for this use, and never scrape websites | ✅ |
| 2 | **CLI changes break omniAI** | A vendor renames a flag or changes the output | Adapter per AI; tests with stand-in CLIs; clear error text; MUSE_CLI_COMMAND and *_CLI overrides | ✅, plus a P1 nightly test against real CLIs |
| 3 | **Sign-in expires** | Errors that look like bugs | The Connect AIs screen shows "Needs sign-in"; the error text says "Is it signed in?" | ✅ |
| 4 | **Subscription usage limits** | An AI stops answering mid-chat | omniAI pauses, shows when it resumes, retries by itself, tells every AI; optional hand-off to another AI; link to buy more usage | ✅ |
| 5 | **Slow replies** (CLIs start fresh) | Waiting 10–60 s per AI | "All at once" mode; the response time is shown; Stop button; P1 streaming | ⚠️ |
| 6 | **Context-window limits** | Long chats fail | Only the last 30 rounds are sent (`MAX_HISTORY_ROUNDS`); P2 automatic summary of older rounds | ✅ |
| 7 | **AIs repeat or agree endlessly** | Wasted time and quota | Discussion capped at 3 rounds; the prompt says "say so in one line if nothing new"; Stop; Combine answers | ✅ |
| 8 | **One AI manipulating another** (prompt injection) | One AI's text steers another | The system prompt tells each AI that the others' messages are information, not instructions; the CLIs have tools off or read-only | ✅ |
| 9 | **Conflicting or wrong answers** | The user can't tell who is right | Discussion rounds surface disagreements; Combine answers flags where the AIs disagree | ✅ |
| 10 | **Local server abuse** | Websites or DNS rebinding driving omniAI | 127.0.0.1 only, Host check, a required header, size limits | ✅ |
| 11 | **Privacy** | Chats are sensitive | Local storage only; the log has no message text and no keys; export is the user's choice | ✅ |
| 12 | **Cross-platform differences** | Windows, Mac and Linux behave differently | Platform-specific spawning, terminals and PATH | ⚠️ Windows and Mac not yet run on real machines |
| 13 | **Distribution trust** | Unsigned-app warnings scare users | START-HERE explains them; P2 code signing | ⚠️ |
| 14 | **Supportability** | Remote users can't describe problems | Diagnostics button, omniAI.log, version shown | ✅ |
| 15 | **Muse uncertainty** | Muse Code's options weren't verified | A configurable command; the README explains it | ⚠️ |

## 5b. Enterprise and cross-company use (v0.4.0 design)
| Need | Today (v0.4.0) | Next |
|---|---|---|
| Several people's AIs in one chat | Extra accounts on one computer, each with its own sign-in folder, shown by name | Invite links so a second person joins from their own computer |
| Cross-company collaboration | One host computer runs the chat; each company signs in its own account there | A relay service (end-to-end encrypted) so each company keeps its sign-in on its own machine; per-company data rules |
| Admin control | Settings per computer | Policy file (allowed AIs, tools, Work-mode access, credit caps), SSO for a hosted version |
| Audit | `omniAI.log` (no message text), git checkpoints of every team step | Exportable audit log per project with who did what |
| Deployment | Single-file program, unsigned | Signed MSI/PKG installers, silent install for IT, auto-update |
| Cost control | Meshy credit cap per model; pause on usage limits; optional hand-off | Per-project budgets and a usage dashboard |
| Long unattended runs | Pause and resume on usage limits; screen wake lock | Resume after a restart (save the team plan's progress and continue) |

Payment: omniAI never takes card details. Buying more usage happens on each company's own site (for example, turning on paid extra usage), and the AI apps then simply keep working.

## 6. Roadmap
- **v0.3.0 (now):** the P0 features above.
- **v0.4.0 (now):** team projects, model choice, multiple accounts, creative tools (Meshy, Blender, Unreal), usage-limit pause/resume, install without Node.js.
- **v0.5.0:** streaming answers, file attachments, roles per AI, end-to-end browser tests in CI, first real Windows and Mac runs.
- **v0.6.0:** voting and confidence, chat search, automatic summaries of long chats.
- **v1.0.0:** signed installers, a polished first-run wizard, optional encrypted sync.

## 7. Success measures
- **Setup:** a new user goes from download to first reply from 2 AIs in **under 10 minutes**.
- **Reliability:** **≥ 95%** of AI calls succeed when the AI is signed in (check omniAI.log).
- **Quality:** the user rates Combined answers better than any single AI most of the time (P2 rating buttons).
- **Engineering:** every release passes `npm test`, has a changelog entry, and is published through "Publish release".

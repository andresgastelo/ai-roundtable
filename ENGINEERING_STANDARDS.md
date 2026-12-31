# omniAI engineering standards: the top 50 skills

Every AI or person working on omniAI applies these. `AGENTS.md` requires it.
They are drawn from widely used industry frameworks: the AWS Well-Architected Framework (operational excellence, security, reliability, performance, cost, sustainability), the Twelve-Factor App, the OWASP Top 10, Semantic Versioning, Keep a Changelog, the test pyramid, and WCAG accessibility guidance. Each skill says how it applies to this project.

Status, checked against the code on 2026-12-31: ✅ done · ⚠️ partly done · ❌ not yet. Update the status when you change something.

## A. Product and requirements
| # | Skill | How it applies to omniAI | Status |
|---|---|---|---|
| 1 | Understand the user's real goal | One group chat with every AI, on the user's own accounts, no API keys | ✅ |
| 2 | Write requirements down | `HANDOFF.md` lists what the person asked for and the decisions made | ✅ |
| 3 | Define "done" before building | Each WORKLOG entry has "Verified" and "Open" lines | ✅ |
| 4 | Ship small, usable increments | Every feature was pushed as its own working commit | ✅ |
| 5 | Design for non-technical users | START-HERE.txt, the Connect AIs screen, plain-language errors | ✅ |
| 6 | Get real-user feedback early | First real-machine test is still to come (the person, after 5 p.m. on 2026-12-31) | ⚠️ |

## B. Architecture and design (solutions architect)
| # | Skill | How it applies to omniAI | Status |
|---|---|---|---|
| 7 | Keep the architecture simple | One local Node server plus one HTML page, with no framework | ✅ |
| 8 | Separate concerns | Providers, context building, CLI calls, setup and HTTP are separate functions in `server.js`; split into modules if it passes about 600 lines | ⚠️ |
| 9 | Design for swappable parts | Each AI is one entry in `PROVIDERS`, `CLI` and `SETUP`; adding a fifth AI touches only those | ✅ |
| 10 | Record architecture decisions and why | The "Decisions made" section in HANDOFF.md | ✅ |
| 11 | Draw the system | ARCHITECTURE.md has the request flow | ✅ |
| 12 | Avoid vendor lock-in | API or account mode for each AI, and any combination of AIs | ✅ |
| 13 | Make well-reasoned tradeoffs | Official CLIs were chosen over scraping websites (terms of service, account safety) | ✅ |
| 14 | Plan for scale where it matters | Long chats get long: the history sent to each AI is capped (`MAX_HISTORY_ROUNDS`) | ✅ |
| 15 | Fail gracefully | One AI failing shows its error in its own bubble; the others keep going | ✅ |

## C. Code quality
| # | Skill | How it applies to omniAI | Status |
|---|---|---|---|
| 16 | Readable, self-explaining code | Clear names; comments explain why, not what | ✅ |
| 17 | Small focused functions | Mostly; `callCli` and the request router could be smaller | ⚠️ |
| 18 | No duplication | ChatGPT and Muse share one OpenAI-format code path | ✅ |
| 19 | Validate all input | Request bodies are size-limited and checked; bad JSON returns 400 | ✅ |
| 20 | Handle every error path | Timeouts on every API and CLI call; clear messages | ✅ |
| 21 | Minimal dependencies | Zero runtime dependencies | ✅ |
| 22 | Consistent formatting | No formatter is configured yet | ❌ |
| 23 | Cross-platform correctness | Windows, macOS and Linux code paths for spawning, PATH and terminals | ⚠️ (only Linux has been run) |

## D. Testing and quality assurance
| # | Skill | How it applies to omniAI | Status |
|---|---|---|---|
| 24 | Automated unit tests | `test/context.test.js` covers how each AI's conversation is built | ✅ |
| 25 | Integration tests | `test/server.test.js` runs the real server with stand-in AI apps | ✅ |
| 26 | End-to-end UI tests | `test/e2e.test.js`: 9 browser tests (listening, @mentions, combine, retry, Work mode, saved chats); run in CI | ✅ |
| 27 | Tests run on every change (CI) | GitHub Actions runs `npm test` before building | ✅ |
| 28 | Test on the real target platforms | Windows and Mac haven't been run yet | ❌ |
| 29 | Regression test for every bug fixed | Page-script validity, saved AI choice after reload, and Work mode folder checks are covered | ✅ |

## E. Security
| # | Skill | How it applies to omniAI | Status |
|---|---|---|---|
| 30 | Least privilege | Chat mode: an empty temporary folder, tools off or read-only. Work mode: opt-in, one checked folder, edits only (shell commands stay blocked for Claude), AIs take turns | ✅ |
| 31 | Never store or log secrets | Keys stay in `.env` (git-ignored); passwords never pass through omniAI; logs contain no keys | ✅ |
| 32 | Protect local servers | Listens on 127.0.0.1 only; POSTs need the `x-omniai` header; the Host header is checked (blocks DNS rebinding) | ✅ |
| 33 | Prevent injection (OWASP) | All chat text is shown with `textContent` (no HTML injection); CLI arguments are fixed lists | ✅ |
| 34 | Limit resource abuse | Request size limit; one CLI process per AI per message; 3-minute timeouts | ✅ |
| 35 | Supply-chain care | No runtime dependencies; the CI Bun version is pinned | ✅ |
| 36 | Code signing for distributed apps | The programs are unsigned, so Windows and macOS warn | ❌ (needs Apple and Microsoft developer accounts) |

## F. Delivery and operations (DevOps)
| # | Skill | How it applies to omniAI | Status |
|---|---|---|---|
| 37 | Version control discipline | Small commits with clear messages; `main` always works | ✅ |
| 38 | Semantic versioning | `package.json` version; shown in the app and at `/api/version` | ✅ |
| 39 | Changelog | `CHANGELOG.md` | ✅ |
| 40 | Automated builds (CD) | GitHub Actions builds all four programs on every push | ✅ |
| 41 | Reproducible builds | The Bun version is pinned in CI and in build.js | ✅ |
| 42 | Configuration in the environment (12-factor) | All settings live in `.env` or environment variables; nothing is hard-coded per user | ✅ |
| 43 | Logs for troubleshooting | `omniAI.log` next to the program records errors, without secrets | ✅ |
| 44 | Update path for users | Update now inside the app. A new version must start (`--version`) before it replaces the old one; if it does not come up on the same port within 45 s the old version is put back by itself; the previous version is kept as `.old`. Source installs update with git pull. Release checklist in publish.yml: tests → build → **Windows update safety check (test/update-check.js)** → publish | ✅ safe updates · ❌ not code-signed yet (Smart App Control blocks the .exe; Node.js route documented) |

## G. User experience and accessibility
| # | Skill | How it applies to omniAI | Status |
|---|---|---|---|
| 45 | Clear status and feedback | "thinking…" in each bubble, connection badges, the Stop button | ✅ |
| 46 | Accessibility (WCAG) | Labels on controls; the chat log announces new messages to screen readers (`aria-live`) | ✅ |
| 47 | Sensible defaults | Take-turns mode, one discussion round, remembered AI choice | ✅ |

## H. Collaboration and documentation
| # | Skill | How it applies to omniAI | Status |
|---|---|---|---|
| 48 | Docs a newcomer can follow | README, START-HERE.txt, ARCHITECTURE.md | ✅ |
| 49 | Handoff-ready work | AGENTS.md, HANDOFF.md, WORKLOG.md; any AI can continue | ✅ |
| 50 | Honest reporting | Say what was tested, what wasn't, and what is still below standard | ✅ |

## Still below standard (work list)

- **Code signing (Windows):** the .exe is unsigned, so Smart App Control may block it. The official Windows path is now the Node.js install (signed Node.js runs omniAI). SignPath Foundation (free, GPL-3.0) applied 2026-12-31; publish.yml signs as soon as secrets SIGNPATH_API_TOKEN + SIGNPATH_ORGANIZATION_ID exist. Then verify the signed .exe on a Windows 11 PC with Smart App Control on.
1. Run and fix on a real Windows and Mac machine (#23, #28).
3. Updates (#44): the person makes the repo public, then runs "Publish release".
4. Code signing (#36): needs a paid Apple Developer account and a Windows code-signing certificate.
5. Add a formatter (#22); split `server.js` into modules if it grows (#8, #17).

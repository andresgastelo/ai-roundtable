# Contributing to omniAI

Thank you for helping. omniAI is free software (GPL-3.0) made by its community. You can help without writing code, and AI assistants are welcome to help too.

## Ways to help
- **Use it and report problems:** [open a bug report](../../issues/new?template=bug_report.yml). Say your system (Windows/Mac/Linux), your omniAI version (top left of the app) and which AIs you use. ⚙️ Settings → **Copy diagnostics** gives the technical details (it never includes your keys or messages).
- **Suggest features:** [open a feature request](../../issues/new?template=feature_request.yml), or start a conversation in [Discussions](../../discussions).
- **Test on your computer:** go through [FEATURES.md](FEATURES.md) and tell us what works and what doesn't. Tests on Mac and Linux are especially welcome.
- **Improve the docs:** README, START-HERE.txt, translations.
- **Write code:** pick an issue labelled [`good first issue`](../../labels/good%20first%20issue) or [`help wanted`](../../labels/help%20wanted).

## Run omniAI from source
You need [Node.js](https://nodejs.org) 18 or newer and Git. omniAI has **no dependencies**: nothing to install.
```
git clone https://github.com/andresgastelo/ai-roundtable
cd ai-roundtable
node server.js          # opens http://localhost:3000
npm test                # all tests (browser tests need: npm i --no-save playwright && npx playwright install chromium)
```

## Where things are
| Path | What it is |
|---|---|
| `server.js` | The local server: talks to each AI's official app (CLI), files, settings, updates |
| `public/index.html` | The whole interface (HTML, CSS and JavaScript in one file) |
| `public/lib.js` | Shared helpers used by the page and the tests |
| `worker/` | Projects mode: safe process runner, git tasks and worktrees, publishing |
| `test/` | Tests; `test/fixtures/bin` has stand-in AI apps, so tests never use real accounts |
| `build.js` | Builds the single-file programs with Bun |
| `AGENTS.md`, `HANDOFF.md`, `WORKLOG.md` | How AIs (and people) pick up the work: read these first |

## Rules for changes
1. **One change per pull request**, with a clear title. Say what you changed and how you checked it. Add a screenshot for anything visible.
2. **Tests must pass** (`npm test`). Add a test for what you fix or add.
3. **No new dependencies** unless discussed first: omniAI must stay a single program you can double-click.
4. **No API keys, tokens or personal data** in code, tests, issues or screenshots.
5. **Use each AI only through its official app or API**, with the user's own account. Never scrape websites or share accounts.
6. **Plain words in the interface:** omniAI is for everyone, not only developers.
7. **Log your work:** add a line to `CHANGELOG.md` (under a new version heading if needed) and an entry to `WORKLOG.md`, as described in [AGENTS.md](AGENTS.md).
8. Follow [ENGINEERING_STANDARDS.md](ENGINEERING_STANDARDS.md) and the [Code of Conduct](CODE_OF_CONDUCT.md).

## Using AI to contribute
omniAI can improve itself: **🧬 Improve omniAI** in the app lets your AI team work on a copy of omniAI's code. You can also point any coding AI at this repository; it should read `AGENTS.md` first. You are responsible for what you submit: read and test it before opening a pull request.

## How a pull request gets in
1. Fork the repository and create a branch.
2. Make the change, run `npm test`, update CHANGELOG/WORKLOG.
3. Open a pull request. The checks run automatically. A maintainer reviews it; small, tested changes are merged fastest.
4. Releases are published by the maintainer with the **Publish release** workflow, which runs every test and a Windows update safety check first.

## License
By contributing, you agree that your contribution is licensed under the [GNU General Public License v3.0](LICENSE), like the rest of omniAI.

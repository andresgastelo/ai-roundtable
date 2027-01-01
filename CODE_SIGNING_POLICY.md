# Code signing policy

omniAI's Windows program (`omniAI-windows.exe`) is to be signed so that Windows (Smart App Control, SmartScreen) can verify where it comes from.

**Free code signing provided by [SignPath.io](https://about.signpath.io/), certificate by [SignPath Foundation](https://signpath.org/).** _(Status, 2027-01-01: SignPath Foundation declined this project for now because it needs more public visibility. Releases stay unsigned, the signing switch stays off, and the official Windows install is the Node.js install (see README). The wiring below stays ready for a later re-application.)_

**Maintainers, turning signing on (after SignPath approves):**
1. The owner adds the repository secrets `SIGNPATH_API_TOKEN` and `SIGNPATH_ORGANIZATION_ID` (Settings → Secrets and variables → Actions). Nothing changes yet.
2. A maintainer sets `"signing": true` in `.github/signing.json` and publishes. That release's `omniAI-windows.exe` is signed and its signature is checked on Windows before it is published. If the switch is on but the secrets are missing, the release stops: it never quietly ships unsigned.
3. After the signed program passes a Smart App Control ON test on a real Windows 11 PC (fresh install and update), set `"signedExeIsPrimary": true`: release notes then recommend the .exe first, with the Node.js install as the other way.

Project slug `omniAI` and policy `release-signing` are assumed; set the repository variables `SIGNPATH_PROJECT_SLUG` / `SIGNPATH_POLICY_SLUG` if SignPath gives other names.

## What is signed
- Only release builds of `omniAI-windows.exe`, built by the **Publish release** GitHub Actions workflow (`.github/workflows/publish.yml`) from the source code in this repository (`andresgastelo/ai-roundtable`, branch `main`).
- Nothing built on a personal computer is ever signed. Nothing from other projects is signed under this project.
- Every signed release first passes all automated tests and the Windows update safety check (`test/update-check.js`).

## Roles
- **Committers and reviewers:** changes reach `main` through this repository; the project's AI assistants (Claude, ChatGPT, Gemini, Antigravity) prepare changes, and the owner reviews them.
- **Approver:** [@andresgastelo](https://github.com/andresgastelo) (project owner). Each signing request must be approved by the owner in SignPath.
- All team members with access use multi-factor authentication on GitHub and SignPath.

## Privacy
omniAI runs on your own computer. It sends your messages only to the AI services you connect (with your own accounts) and checks GitHub for new versions. It has no servers of its own and collects no data about you. See the README for details.

## License
omniAI is free software under the [GNU General Public License v3.0](LICENSE).

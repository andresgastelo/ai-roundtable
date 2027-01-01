# omniAI for companies (Windows)

omniAI's Windows program (`omniAI-windows.exe`) is **not code-signed yet**. SignPath Foundation declined free signing for now (the project needs more public visibility); we'll re-apply later. On PCs with **Smart App Control** (Windows 11) or **App Control for Business / WDAC**, Windows blocks unsigned programs, so we don't recommend deploying the .exe.

**The supported way to deploy omniAI today is the Node.js install.** omniAI is plain JavaScript run by **Node.js**, which is signed by the OpenJS Foundation and allowed by Smart App Control and most allow-lists. Nothing unsigned is executed:

| Step | Program that runs | Signed by |
|---|---|---|
| Install Node.js (if missing) | `winget` / Node.js MSI | Microsoft / OpenJS Foundation |
| Install the AI apps, Git, GitHub (optional) | `winget`, `npm`, PowerShell with the maker's script | Microsoft, OpenJS Foundation; each app by its maker |
| Download the installer and omniAI | `curl.exe`, `tar.exe` (built into Windows) | Microsoft |
| Install and run omniAI | `node.exe` running `install.js` / `server.js` | OpenJS Foundation |

No administrator rights are needed (except to install Node.js, which IT usually deploys anyway). omniAI installs per user in `%LOCALAPPDATA%\omniAI`. Settings and sign-ins are in `%USERPROFILE%\.omniAI`; chats stay in the user's browser. omniAI listens only on `127.0.0.1` (this PC).

## Deploy

1. **Node.js 18 or newer** on each PC. Deploy the official Node.js LTS MSI with your usual tool (Intune, Configuration Manager, GPO), or `winget install -e --id OpenJS.NodeJS.LTS`.
2. **Run as the user** (an Intune script / Win32 app in user context, a logon script, or Configuration Manager "run with user's rights"):

   ```
   set OMNI_INSTALL_VERSION=0.8.9
   set OMNI_NO_START=1
   curl -fsSLo "%TEMP%\omniai-install.js" https://raw.githubusercontent.com/andresgastelo/ai-roundtable/v0.8.9/install/install.js && node "%TEMP%\omniai-install.js"
   ```

   - `OMNI_INSTALL_VERSION` installs exactly that version (leave it out for the latest).
   - `OMNI_NO_START=1` installs silently without starting omniAI or opening a browser.
   - `OMNI_PROGRAMS=core` also installs what is missing of Git, GitHub CLI, Claude Code, Codex, Antigravity CLI and Muse, each from its maker (`all` adds Ollama). A silent install leaves them out unless you set this.
   - Exit code 0 means it's installed. Run it again to repair or to move to another version.
   - It puts an **omniAI** shortcut on the desktop and in the Start menu. Users double-click it.

   Don't hand users a downloaded `.cmd` or `.bat`: Smart App Control blocks those when they come from the internet. Files your deployment tool copies, or that curl downloads, aren't marked as from the internet.
3. **Updates.** By default users click **Update now** inside omniAI. A new version is downloaded next to the old one and must start before omniAI switches to it. If it doesn't come up, omniAI goes back to the old one by itself, and the previous version is kept. To control versions yourself, set the user or machine environment variable **`OMNI_UPDATES=off`**. omniAI then never updates itself and says "Updates are managed by your organization"; you roll out a new version by running step 2 with a new `OMNI_INSTALL_VERSION`.

## Network

The install needs `raw.githubusercontent.com`, `api.github.com` (optional), `github.com` and `codeload.github.com`. The AIs connect to their own services through their official apps (ChatGPT/Codex, Gemini/Antigravity, Claude, Muse), signed in with each user's own account.

## Verify downloads

Every release has `SHA256SUMS.txt` with the SHA-256 of each file. If you choose to allow the unsigned `omniAI-windows.exe` on managed PCs with **App Control for Business**, you can allow it by hash (a file hash rule in a supplemental policy) for that exact version. Smart App Control on personal PCs can't be given exceptions; use the Node.js install there.

## When the program is signed

If a later application to SignPath Foundation is approved, `omniAI-windows.exe` will be signed (publisher: SignPath Foundation) and tested with Smart App Control on. After that test passes it becomes the recommended download. The Node.js install keeps working either way. See [CODE_SIGNING_POLICY.md](CODE_SIGNING_POLICY.md).

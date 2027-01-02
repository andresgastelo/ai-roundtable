# Changelog

All notable changes to omniAI. Versions follow [Semantic Versioning](https://semver.org).

## 0.8.46 — 2027-01-02
**See that your AIs are still working, and fixes for what our outside tester found.**
- **● Signs of life.** Long work (🚀 team builds, 🔁 Keep going, 🤖 hands-off improvements) shows where it is, which AI is working, how many files changed, whether the tests passed and how long ago anything was heard. It turns yellow after a minute of silence and red after five.
- **🧾 "It stopped in the middle".** After a crash, a restart or a closed page, omniAI says what stopped and where. You can look at the details, copy them, continue, or let your AIs find the cause. This is written down on your computer only, without messages, keys or names.
- **"Take back my OKs" really takes them back:** a chat that began on this computer stays private, so every online AI asks again. There is also one button for all AIs. After a "No", ↻ Retry or @name asks you again.
- **🚀 Build a game or app:** if the lead can't make the plan, the next AI leads. If nobody can, it stops and says why, instead of building nothing. If an AI can't do its step, a teammate does it.
- **Local AI no longer stuck in "Waiting for its turn":** closing or reloading the page in the middle of an answer ends that answer.
- **▶ Start and ⟳ Restart Ollama** in 🔌 Connect AIs. omniAI now sees the difference between "closed" and "open, but not answering".
- **■ Stop** no longer shows "omniAI is not running" or "Error". It says you stopped it, and marks a half answer as incomplete.
- **@names with a space** work ("@Free AI", "@freeai"), and typing @ shows your AIs to pick from.
- **Code boxes** are no longer empty when an AI writes the code on the same line as the ```. Raw file blocks from local AIs show as file names.
- **🧰 Shared tools:** a broken paste is refused, and a new tool that doesn't work is off until it does.
- **▶ Play** also opens a project whose only page has another name, such as expense.html.
- **⚡ Save tokens** adds far fewer words of its own, so it also helps in shorter chats.
- **🧬 Improve omniAI, hands-off:** reviewers get the whole change, also a big one (code first; anything left out is named), end with a clear verdict, and the builder gets up to 4 rounds of fixes while it makes progress.

## 0.8.45 — 2027-01-01
**Free AI models, several local AIs, chats that stay on your computer, and your own build of omniAI.**
- **🆓 Free online models.** 🔌 Connect AIs › ＋ Free online model: with a free OpenRouter account and its key you can add models from many companies, as many as you like, each with its own name, model and part in the team. The list and the prices are live. "Free models only" is on: before its messages omniAI checks that the model is listed at $0. If that changes, or can't be checked, this AI pauses, sends nothing, and the others go on. It never switches to another model.
  - omniAI also asks OpenRouter to refuse anything that costs money. It can't promise zero cost: prices and your account's own settings belong to OpenRouter.
- **＋ Other service:** a company's own AI server, or a program on your computer such as LM Studio, when it speaks the OpenAI-compatible chat language. No key needed for a program on your computer.
- **🧪 Test connection** sends one tiny made-up sentence and says only what it really saw.
- **💻 Several local AIs (Ollama),** also with the same model: a skeptic and a dreamer, for example. They answer one after another, to save memory. Each shows whether it is shown to run on this computer, runs online, or can't be verified.
- **🔒 This computer only** (top of the chat): only AIs shown to run here take part, and it works without internet. Turning it off later asks before the chat goes to an online AI.
- **Asked first:** before project code, or a review that quotes it, goes to a new service, omniAI shows where it goes and waits for your OK.
- **Text appears while it is written** for these AIs and Ollama. An answer that breaks off is marked incomplete, and the other AIs don't build on it. Their private thinking stays out of the chat.
- **📦 Build my own program.** Change omniAI with 🧬 Improve omniAI, then turn your version into a program for your computer. It has its own chats and never touches the omniAI you use. A report with your changes and prompts goes to omniAI's GitHub: you read it first, can edit it, or switch it off. Names, email addresses, folders and keys omniAI knows are taken out. Reports show up under 🧬 Improve omniAI, where the AI team judges whether everyone should get the idea.
- **Less overhead per message:** the fixed instructions each AI gets with every message are about half as long.
- **Fixed:** "Running at localhost…" no longer disappears from ▶ Try this version.

## 0.8.44 — 2027-01-01
**"Continue development of X": your AIs keep building, step after step.**
- **🔁 Keep going.** Type "continue development of <project>", or "keep going for 10 steps" in a task, or press 🔁 Keep going. One AI chooses the next useful step, builds it, tests it, and goes on: 5, 15 or up to 50 steps.
  - It keeps its own notes in PROGRESS.md, so long work doesn't need the whole chat and uses less of your plan.
  - The other AIs check the work every 3 steps. If an AI reaches its usage limit, the next one takes over, or it waits until the limit ends.
  - It stops by itself when the goal is reached, when it needs you, or when two steps change nothing. ■ Stop ends it at once. It works in a safe copy and **never pushes anything**.
- **Your own projects come first:** "continue development of my snake game" finds it in 📁 Projects or in the chat where your team built it.
- **🚀 "Build me an emulator"** (or a game, a website, a compiler…) opens the team window, so you get a real project instead of code to copy. "Just answer in chat" is one click away.
- **🔍 "Reverse engineer this."** Attach a file of any kind. omniAI asks once whether your AIs may run code in this chat's own folder. Then they look inside it, keep notes of what is certain and what is a guess, and explain it. They are told never to start the file itself.
- **📚 Course offer:** understands more questions about jobs, such as "What does a software engineer do?" and "How do I write a cover letter?"
- **Fixed: omniAI could close by itself** when it tried to open a folder or a window and the program for that was missing on the computer. Found by our own random-click test. Any other error that nothing expects is now written to the log and omniAI keeps running, so AIs at work are not lost.
- **📱 Android apps** start again by themselves when Android closes their page to save memory; before, the app would close.

## 0.8.43 — 2027-01-01
**"Make an Android app" ends in an app for your phone, and job questions come with a course.**
- **📱 "Make an Android app that counts my glasses of water."** Your AI team builds it, and omniAI turns it into an APK file you can install. It downloads what is needed by itself the first time (Java, Gradle and Google's Android tools, each checked against its maker's checksum; about 1 GB in all). If the app can't be built, the AIs get the error and fix it, up to three times.
- **📲 Put it on my phone:** with a cable and USB debugging on, or send the APK file to your phone. The 📱 APK button builds it again after changes. The file is for you and your friends; the Play Store needs a developer account and another signature.
- **📚 Ask about a job, get the offer of a course.** "How do I become an electrician?" is answered first. Then one of your AIs offers a step-by-step course for exactly that job. Answer "yes" and it starts. It is offered once per chat.
- **"Continue development of <open-source project>"** opens 🍴 with that project filled in.

## 0.8.42 — 2027-01-01
**Take any open-source project and have it changed, just by typing.**
- **🍴 "Get the open-source game 2048 and add a dark mode."** Type it in the chat, or paste a GitHub link and say what to change. omniAI finds the project, shows how known it is and what its licence allows, downloads a copy, and the AI you pick makes the change. Works in English, Spanish and Chinese.
- **Keep typing:** "add sounds", "make the buttons bigger". Each message changes your copy. ▶ Play shows it, and going back is always possible. The original is never touched.
- **Keep it on GitHub:** in 🚀 Push, omniAI can make your own copy of the project on your account (your click) and push there, never to its makers.
- **Safer with other people's code:** settings files that could start programs through your AIs by themselves are left out of the AIs' copies.
- In a task, the line under the message box now says who really makes the changes.

## 0.8.41 — 2027-01-01
**omniAI in Spanish and Chinese.**
- **🌐 English, Español, 简体中文.** Choose it at the bottom left or in ⚙️ Settings. New users get the language of their browser. Every window, button, hint, question and error message is translated (about 1,660 texts), and so are the installer and the start window.
- **Your AIs answer in your language** too, and 🎤 and 🔊 follow it.
- **Ask in your own words.** "Haz un modelo 3D de una llama", "教我学 Python": requests for pictures, videos, 3D models, courses and browser work are understood in all three languages.
- What an AI or you wrote is never translated or changed.
- **🖥 Do it for me is now as careful on Chinese websites** as on English and Spanish ones: it knows the words for password, code and card number (never filled in), and for send, apply, buy and delete (always asks).
- Short start guides in both languages: README.es.md and README.zh.md.
- Fixed: in "Build a game or app", the two choices under "Where" were not next to their words. The Projects window suggested a private project that only its maker could open.

## 0.8.40 — 2027-01-01
**Talk to your AIs, better team answers, faster long chats, and a safety review of everything new in 0.8.39.**
- **One installer for everything.** The Windows install line now also installs the programs omniAI works with, each from its own maker: Node.js, Git, GitHub, and the official apps of Claude, ChatGPT / Codex, Antigravity and Muse. It asks before Ollama (free, but big). What you already have is left alone, and omniAI still works if one of them can't be installed. No winget on the PC? It gets Node.js straight from nodejs.org.
  - Already using omniAI? **🔌 Connect AIs → ⬇ Install everything missing** does the same. Antigravity now installs with one click too.
- **🎤 Talk instead of typing.** Click the microphone, speak, click again, and press Enter to send. In Chrome and Edge the browser turns speech into text (they send the sound to Google or Microsoft for that; omniAI tells you first). In Brave, which has no speech service, omniAI says how to use the one in Windows or on the Mac. Your language: ⚙️ Settings.
- **🔊 Read** under an answer reads it aloud with your computer's own voice.
- **Better answers from the team.** Research shows that AIs in a debate can talk each other into mistakes. In a discussion they now look for mistakes first and change their mind only for a reason that can be checked, not because the others agree. The summary judges reasons, not votes, and says how sure the team is. New installations start with "All at once": everyone answers on their own first, which is also faster.
- **Long chats open much faster** (200 questions: 0.08 instead of 0.6 seconds in our test). Older messages are one click away.
- **🖥 Do it for me is stricter.** It now also recognises boxes that only act like a button, forgets old buttons when the page changes, asks before Enter in any form box, and asks before opening another site with a long address that could carry your details. ChatGPT / Codex can't use its own browser, computer control or commands there.
- **🚀 Releasing by itself is stricter.** It stops if your name, email address, computer name or folders would end up in omniAI's public code, and a change to how the tests run needs your click.
- New users start with "All at once", so each AI first thinks for itself. Your own choice stays as it was.
- Fixed: a course had no teacher when the first AI in the list was only listening; asking for "tests to pass" in code is no longer taken for a course.

## 0.8.39 — 2027-01-01
**omniAI can release its own updates, work in a browser for you, and teach you until you finish.**
- **🖥 Do it for me (new).** Type what you want, for example "go to Indeed and look for cook jobs that fit my CV". One of your AIs (Claude, ChatGPT or Codex) does it in a browser window while you watch.
  - You sign in yourself in that window. The AI can't fill in passwords, card numbers or codes.
  - **Nothing is sent without you.** Before every step that could send, submit, buy, post or delete, omniAI asks you and shows what was filled in. That check is in omniAI, not in the AI, and it does not believe what the AI calls a button.
  - It works on websites only: not in other programs, not on addresses of your own computer or home network. It uses its own browser profile.
  - LinkedIn's rules don't allow automated tools. omniAI tells you before it starts.
- **Ask to be taught.** "Teach me Python", "build a networking course for the Network+ exam": one AI becomes the teacher, makes a plan, gives one lesson at a time with something to do, checks your answers and quizzes you until you finish. The others correct it. Nothing to switch on.
- **🧬 Improve omniAI: paste a test report** and your AIs check every point, fix the real faults, test and review.
- **🚀 It can release the update by itself (owner only, off until you switch it on).** Needed each time: the tests passed on exactly that version, every reviewer says ready, no passwords in it, then all tests on GitHub, including Windows install, update and going back. A change to the parts that keep updates and sign-ins safe always waits for your click. There is also a 🚀 Release button for doing it by hand.
- **📝 Homework:** after working on omniAI, the AIs agree on a list of what you should test and what to improve next.

## 0.8.38 — 2027-01-01
**⚡ Save tokens, faster replies, a tidier screen, and fixes from a full test of 0.8.37 on a real Windows PC.**
- **⚡ Save tokens (new switch above the chat).** Your plan limits last longer. The AIs get older questions in short form, answer briefly and all at once, discuss at most one round, think less where the app allows it, and get shared tools only when your message may need them. The newest question always goes complete, and code and files are never shortened. Your saved chat does not change. Turning it off puts your own choices back.
  - Measured with stand-in AIs: in a chat of 12 questions with 5 AIs, each AI gets about 4,700 tokens instead of 12,300 for the next question. In a new chat the difference is small.
  - Next to the switch you see about how many tokens omniAI sent and received in this chat. Each AI's own app adds some of its own.
- **Faster, always:** a shared tool now starts only when an AI really uses it, not for every reply. Ollama keeps its model loaded for 20 minutes. "PASS" replies are no longer sent around.
- **Tidier screen:** smaller controls above the chat, matching switches, a start page made for tasks, and the 🚀 button is no longer cut off in a narrow window.
- **Find and rename chats:** ✎ renames a chat; with 7 or more chats there is a search box.
- **Ollama and pictures:** omniAI asks Ollama whether the model can open pictures. If not, the AI gets the file's name only and you are told, so it can't pretend it saw it.
- **@name of an AI that is Off** gives one clear message, and your text comes back.
- **The browser tool and local pages:** AIs that build get a web address for the project folder, because the tool does not open files directly. The same tool can't be added twice.
- **Your project's folder name stays** as you typed it. The team panel starts closed in a narrow window. Ollama that isn't running says "Not running: open the Ollama app".
- Progress lines say how long ago an AI last wrote something. In a team build you are told when the reviewer also built a part.

## 0.8.37 — 2027-01-01
**Fixes from a full test of 0.8.36 on a real Windows PC.**
- **The bar above the chat names the right folder.** In a project task it showed Work mode's folder. Files were never changed there; only the text was wrong. It now shows the task's own copy.
- **🌐 The browser tool answers with what is on the page.** In a plain chat, AIs were told both "no tools" and "you may use these tools", and after opening a page they only got a link to a file they could not open. Both are fixed.
- **"✓ Works" now means it opened a page.** omniAI opens a small test page and reads it back. If the browser is missing, it says so.
- **Your own browser:** "Use a web browser" picks your default one (Brave, Chrome or Edge on Windows). If you added the tool before, Remove it and add it again.
- **🧰 See what was really used:** under a reply, omniAI lists the shared tools the AI used and any error, as omniAI saw it. Claude and ChatGPT / Codex.
- **Ollama:** asked for a grade or an opinion while Work mode is on, it now answers in words. If it says "No changes needed", omniAI asks it once to check. In a team build, a step that changed no files is marked ⚠, and the reviewer is told to check that part.
- **🔎 Problems omniAI noticed** now includes shared tools that failed and Ollama build steps that changed nothing.
- Progress lines read like "using playwright: browser snapshot", and replies no longer show omniAI's temporary folder.
- Reviewers are shown as 🔍 Reviewing, not 👂 Listening. Model names stay the same after a reload. Switching from Video to Picture starts at Square again.
- "Last one sums up" says that it also works without discussion rounds. Copy diagnostics shows omniAI's process number.

## 0.8.36 — 2027-01-01
**🌐 One click gives your AIs a web browser.** In 🔌 Connect AIs › 🧰 Shared tools, click **Use a web browser**, then **Add**.
- It is Playwright, a free tool by Microsoft. Claude, ChatGPT / Codex and Gemini (when it builds) can open pages, click, and take pictures of them, for example to test what they build.
- Each AI gets its own empty window, so several can use it at the same time. It does not use your sign-ins.
- Shared tools get short, readable names, like "playwright" instead of "mcp".

## 0.8.35 — 2027-01-01
**🧰 Shared tools: add a tool once, and your AIs can use it.** Open 🔌 Connect AIs › 🧰 Shared tools.
- Works with any tool that speaks **MCP** and runs on your computer (many apps offer one: databases, notes, browsers, design apps). Paste the text from its instructions, or its command.
- omniAI starts it, checks it, and shows what it can do.
- **Who can use it:** Claude and ChatGPT / Codex; Gemini when it builds. Not Antigravity, Muse or Ollama yet.
- **You choose when:** in chat and planning, while building, or in reviews. Reviewers only get the parts a tool marks as read-only. omniAI enforces that itself, the same for every AI.
- **Keys stay with the tool:** saved on your computer, never shown on the page, and not given to the AI apps.
- Tools at a web address are not supported yet.
- Tested with the real Claude Code, Codex and Gemini apps against stand-in AI servers.

## 0.8.34 — 2027-01-01
**Safety: two gaps from the full review are closed.**
- **Hidden programs in a project can't use your GitHub sign-in through omniAI.** Git can start small programs ("hooks") from a project's folder, and an AI could have written one. omniAI now runs git without them, for saving, pushing and updating. They still run when you use git yourself. If you relied on a hook to check your code, put that command in the task's **Tests** box.
- **After a crash, no AI keeps working unseen.** If omniAI is killed or the computer closes it, the next start ends the AIs it left running, then saves their unfinished work. It only ends programs it started itself.
- Projects with big files (Git LFS) upload them before the push, and omniAI says so clearly if that fails.

## 0.8.33 — 2027-01-01
**🧬 omniAI can find and fix its own problems, with your AIs.**
- **🔎 Problems omniAI noticed:** 🧬 Improve omniAI now lists what went wrong on your computer, from omniAI's own log: repeated problems together, with how often. Sign-ins, plan limits and internet trouble are left out. It stays on your computer until you click **Fix this**.
- **🧠 Find the next improvement:** your AIs read omniAI's code, each propose what would help people most, and recommend one small step.
- **🤖 Hands-off** (your choice, off by default): your AIs plan, one builds, omniAI runs the tests, the others review alone, and up to two rounds of fixes follow. A bar shows each step, with ■ Stop. Then it tells you honestly if it is ready.
- **It never pushes.** You try the new version and press Push yourself. The omniAI you use doesn't change until you publish and update. Suggestions from the public never run hands-off: you read them first.
- Reviews are read better: "No required fixes" now counts as ready; "not ready to ship" no longer does in ⚡ Parallel tasks.
- Fixed: when your AIs grade a video, two of the three pictures could be the same moment.

## 0.8.32 — 2027-01-01
**🖼 Make a picture by asking for it in the chat.** Type "draw a logo for a coffee shop called Alpaca" (or press 🎨).
- **With your own ChatGPT plan, no API key:** omniAI uses the picture tool inside the Codex app. It needs Plus or higher. A second ChatGPT account works too, with its own sign-in.
- **Or free on your own computer** with ComfyUI and Z-Image Turbo, or your own ComfyUI workflow.
- Choose square, wide or tall. Attach a picture (📎) to have it changed (ChatGPT, or your own workflow).
- **Your AIs grade it**, and one click opens the window with a better description.
- **One picture, more uses:** "🧊 Make it 3D" and "🎬 Bring it to life" start from the picture you just made. You still see the price first.
- Fixed: "make the video louder" or "make the 3D model rotate faster" opened the Make window. Changes to something you already have now go to your AIs.
- Not included yet: pictures by Antigravity, because how it saves them could not be confirmed.
- Tested with a stand-in for Codex, and the Z-Image steps were accepted by the real ComfyUI. Not yet run with a real ChatGPT sign-in or the real Z-Image model.

## 0.8.31 — 2027-01-01
**🎬 Make a video by asking for it in the chat, free, on your own computer.** Type "generate a video of a llama surfing" (or press 🎨 › Video).
- Made with **ComfyUI**, a free program on your computer: no account, no credits, no limits. omniAI finds it, tells you what is missing, sends the job, shows progress, and plays the video in the chat.
- **Built in: Wan 2.2 5B** (free and open). Choose wide or tall, 2, 3 or 5 seconds, 720p or 480p. You can start from a picture (📎).
- **Any other ComfyUI video model** (LTX, HunyuanVideo, Wan 14B…): "＋ Add a ComfyUI workflow" takes the file from File › Export (API).
- **Your AIs grade it** from three pictures of the video (start, middle, end): score, problems, and a better description.
- For Veo, Kling, Runway and Seedance there are buttons that copy your description and open their site, where you use your own account. omniAI can't run those for you without paid API keys.
- You need a good graphics card (NVIDIA with 8 GB or more is a fair start) and space for the model files.
- The chat no longer jumps when grades arrive.
- Tested with the real ComfyUI 0.50: the Wan steps are accepted, and a simple test video went through from start to finish. Not yet run with the real Wan model, which needs a graphics card.

## 0.8.30 — 2027-01-01
**🎨 Make a 3D model by asking for it in the chat.** Type "make me a 3D model of a llama for 3D printing, 12 cm tall" (or press 🎨).
- omniAI shows what it costs in your own Meshy credits first. Nothing is made until you click **Make it**.
- **For a game or Blender** (GLB, FBX, OBJ with colours), **3D printing** (an STL in real millimetres, standing flat, with Meshy's free printability check) or **CAD** (OBJ, STL, FBX). For parts with exact sizes, "📐 Exact part" asks your AIs for an OpenSCAD script instead, because Meshy makes sculpted shapes, not exact drawings.
- You can start from a picture (📎).
- **Your AIs grade it:** each one looks at the picture on its own and gives a score out of 10, the problems, and a better description. One click opens the window with that description; it costs nothing until you click Make it again.
- **Never paid twice:** if the connection drops, Meshy is slow, or you close omniAI, it goes on with the same model. "🔎 Look again" never makes a new one.
- You can keep chatting while it is being made. In Work mode the files go into your project (assets/models); otherwise into this chat's folder.
- Tested with Meshy's real program against a stand-in server, not yet with a real Meshy account.

## 0.8.29 — 2027-01-01
**Easier to use: phone-size screens, a calmer task bar, and several accounts together.**
- **Small windows and phone-size screens work:** ☰ Menu opens your chats, Projects, Settings and Connect AIs. ⚙ Chat options and the task bar fold away, so there is room for the messages.
- **Shorter task bar:** it shows the steps, implementer, tests and push. Everything else is under "⋯ More", which stays open if you open it.
- **Several accounts together:** "＋ Add another account" is now under Your AI team, for a second account of yours or a family member's. Claude accounts show which email they are signed in with, and omniAI tells you if two of them are really the same account.
- The task bar no longer redraws while you are typing or clicking in it.

## 0.8.28 — 2027-01-01
**Safety release, after a full review of the app.**

**Your code and what gets pushed**
- Restoring a checkpoint from before "Update from base" could make a pull request that removed teammates' changes. Fixed.
- "Tests passed" now counts only for the exact commit and the exact test command they ran with. Nothing can move the files while an AI works or tests run in a task.
- Push goes only to the address you see and approve. If the project's settings send pushes elsewhere, omniAI refuses and says why.
- The secret check now covers the whole change, whatever its size or git settings, and also runs for "push each commit" in Work mode.
- AIs in Work mode and Agents no longer get your GitHub sign-in settings (project tasks already worked this way).
- "Get from GitHub" no longer opens a different project that has the same name.

**Privacy**
- 🔒 Local only now refuses Ollama's cloud models and an Ollama on another computer. Cloud models are never picked by themselves.
- `@ollama` and `@codex` ask only that AI. If the AI you name is not connected, nobody is asked.
- Opening a task while AIs are answering could send the rest of that conversation to the task. omniAI now asks you to wait or press ■ Stop.
- Work mode no longer mixes its folder into project tasks.

**Nothing gets lost**
- A message that can't be sent goes back in the box with its files. Your question is saved before the first answer arrives.
- An older browser tab can't overwrite newer chats. Full browser storage gives a clear message.
- A damaged data file no longer empties your tasks or projects: omniAI uses a backup and keeps the damaged file.
- Closing or updating omniAI stops the AIs it started.
- A program an AI leaves running no longer blocks its turn for up to 20 minutes.

**Smaller fixes**
- Text in the Tests, New task, Brief, Prompt and Memory boxes is readable (it was white on white).
- Clicking ▶ Run tests right after typing the command works the first time.
- ⚡ Parallel tasks has its own "■ Stop all", and keeps its progress when you close the window.
- Numbered lists keep their numbers, and tables are shown as tables.
- ↻ Retry stays after you switch chats. "How they answer" is remembered. Past chats can be used with the keyboard and screen readers.
- Accents and emoji no longer break in long texts. Ollama can edit files with Windows line endings.
- A turn that changed no files says so, and doesn't count as a success in 📊 Outcomes.
- A file that can't be read no longer stops omniAI in ▶ Play.

## 0.8.27 — 2027-01-01
**Important fix: on Windows, a failing test could be shown as passed.**
- **What was wrong:** on Windows, test commands containing quotes, like `node -e "process.exit(1)"`, were passed on wrongly. The test did not really run, and omniAI showed "✓ Tests passed". Fix rounds then never started, and the Push check could rely on a result that meant nothing. Commands without quotes, like `npm test`, were not affected.
- **What changed:** the command now runs exactly as you typed it. This is tested on a real Windows computer before every release.
- **Old results don't count:** earlier results from such commands on Windows are cleared, and any Push approval based on them is cancelled. The task says "Tests: run again", and 📊 Outcomes ignores them.
- **Failing silently is visible:** the task bar says "✗ Tests failed (exit 1, no output)", and ▶ Run tests always tells you the command, exit code and time.

**Other fixes from Muse's v0.8.26 test**
- **AIs no longer look for files from another task:** project memory passed along another task's one-off test command. Each task now gets its own test command.
- **Ollama copying another AI:** every AI is told when it is its own turn. If a local model still hands back another AI's reply, omniAI asks it once more for its own view, and tells you if it repeats again.
- **Discussions:** "PASS" is shown as "👍 Nothing new to add."
- **Progress line:** it no longer shows parts of omniAI's own instructions, and other text is labelled "latest output".
- **⟳ Update from base:** the button really shows "✓ Already up to date" now.
- **Gemini's model list:** when Gemini answers through Antigravity, only the models that work that way are shown. The last good list is kept if an app doesn't answer, and omniAI remembers that Google retired the Gemini app for your account.
- **Pickers show every AI:** the ones you can't pick are greyed out, with the reason.
- **⚙️ Settings:** shows your version, with a "Check for updates" button. 🔌 Connect AIs says that Codex uses your ChatGPT sign-in.

## 0.8.26 — 2027-01-01
**Fixes from Muse's v0.8.25 test.**
- **Gemini's model list comes from your computer:** Gemini runs through Antigravity now, so its list shows the Google models from Antigravity's own app (Neon, Helium, Hydrogen, Carbon…, whatever your plan has), and no longer says "type the model name".
- **Ollama creates new files reliably:** if it only repeats the request instead of writing a file block, omniAI tells it nothing was saved and asks once more, with an example. omniAI also accepts a file name followed by a code block, or a file block missing its closing line.
- **You can see fix rounds as they happen:** the progress line under the builder now says "Running the tests…" and "🔁 Tests failed · fix round 1 of 2: Codex is fixing", instead of going quiet between steps.
- **Builders stay in scope:** they're told to make exactly the change asked, with no extra files, helper scripts or tools unless asked.
- **🔁 Replay:**
  - The dialog now marks the task's *current* implementer, instead of calling it the original builder.
  - The first request is sent through the normal chat, so you see it working and it can't be sent twice.
  - The "git commit failed: nothing to commit" error is gone: files that only looked changed (line endings on Windows) are no longer saved as an empty checkpoint.
- **⟳ Update from base** always says what happened: "✓ Already up to date" or "✓ Updated", on the button, in the task bar and in the chat.
- **📝 Make a brief is easier to find:** it's in the 📌 Brief window, and under any answer once two AIs have spoken in the chat.
- **📊 Outcomes** now has separate "Tests passed right away" and "Passed after fixes" columns.

## 0.8.25 — 2027-01-01
**Smarter team: briefs from discussions, outcomes, replays, time budgets and local-only tasks.**
- **📝 Make a brief** (under any answer with 2+ AIs): one AI turns the discussion into an implementation brief with these headings: Goal, Agreed (and who proposed it), Still open (who thinks what, plus a recommendation), Tasks, Done when, Risks. It uses only what was said. Then 📌 pin it as the chat brief, or ✍ put it in the message box.
- **📊 Outcomes** (📁 Projects, per project): how each AI's work turned out on this project. It shows builder turns, tests passed first time, fix rounds, average time, reviews (and how many said ready) and pushes, plus tips such as who passes tests first time most often or who needs fix rounds. It is counted on your computer only.
- **🔁 Replay** (task bar): run the same task again from exactly the same starting commit with another AI and the same first request. Both keep their own branch, so you can compare them.
- **⏱ Time budget** (task bar): the most time one builder turn may take, fix rounds included. When it runs out, omniAI stops starting new fix rounds.
- **🔒 Local only** (task bar): that task's code only goes to AIs on your computer (Ollama), never to an online service. Online AIs can't be its implementer or reviewers, or even join its discussion.

## 0.8.24 — 2027-01-01
**The team remembers, hands over cleanly, stays up to date and survives a crash.**
- **🧠 Project memory** (task bar): facts every AI gets with each task in the project, so you stop repeating yourself. Only verified facts are used:
  - what omniAI sees in the files itself (Node/Python/Unreal…, scripts, main libraries);
  - the last test command that passed;
  - facts you added or confirmed.
  AIs can propose facts by ending their reply with "MEMORY: …". Those wait in 🧠 Memory until you ✓ Confirm them.
- **🔁 Handoff:** when you change a task's implementer, the new one's first turn gets a note: who worked before, their checkpoints and how the tests stand. It continues the work instead of starting over.
- **⟳ Update from base** (task bar, in Plan and Implement): brings the latest base branch (for example main from GitHub) into the task's own copy. If it conflicts, nothing changes and omniAI names the files. Reviews and approval start again after an update.
- **Crash-safe tasks:** if omniAI closes or crashes during a turn, the unsaved work in a task becomes a checkpoint the next time omniAI starts. The task bar then says what happened.

## 0.8.23 — 2027-01-01
**Safer by default: a verification gate, secret isolation and a test-command policy.**
- **Verification gate on Push:** the 🚀 dialog shows whether the tests passed on *exactly* the commit you are approving (omniAI runs them itself).
  - If they failed or haven't run, you can press **▶ Run tests on this commit** in the dialog, or tick "Approve without passing tests (I accept the risk)". The approval remembers that choice.
  - Push checks again before it sends anything.
- **Secret isolation:** the AI apps, and the tests they write code for, no longer get your other secrets from the computer's environment: cloud keys (AWS, Azure, Google), database URLs, package tokens, GitHub tokens, passwords. Each AI app's own sign-in settings stay, so nothing needs reconnecting. IT teams can let named variables through with `OMNI_PASS_ENV`.
- **Test-command policy:** the test command runs after every builder's turn, on code the AIs wrote, so omniAI refuses test commands that push or talk to GitHub, publish packages, run scripts from the internet, delete outside the project, or ask for administrator rights.

## 0.8.22 — 2027-01-01
**Every builder follows the same rules, ✍ your own prompt, and current model lists.**
- **One build contract for every implementer** (Codex, Claude Code, Antigravity, Ollama): after each turn, omniAI saves a checkpoint and runs the task's tests itself on exactly that commit. If they fail, it sends the end of the output back to the same AI to fix, at most a set number of times. Choose the number with **Fix rounds** in the task bar (default 2; 0 turns it off). ■ Stop also stops the fix rounds.
- **Ollama edits like a pro:** besides whole files, it can now make small anchored edits. The text it replaces must appear exactly once in the file, or nothing is changed and it's shown the file to try again. It can also ask to see a file, or some of its lines, with line numbers first.
- **✍ Prompt** (next to 📌 Brief): write your own prompt once, and omniAI puts it in front of every message you type. Save it for one chat, or in a task chat for every task chat in that 📁 project. ⚡ Parallel tasks use the project's prompt too. The chat shows your message with the prompt folded under "✍ with your prompt". Untick "On" to pause it.
- **Model lists are current:**
  - ChatGPT/Codex, Gemini and Antigravity list what your own plan can use, read from each app on your computer (↻ Refresh list to update).
  - Claude shows the current versions: Opus 5.6, Sonnet 5.6, Haiku 5.5, Fable 5.2, and "Opus plans, Sonnet builds".
  - Each model says whether it uses more or less of your limit.
  - If the Codex app can't list its models, omniAI shows OpenAI's current list (GPT-6.3 Astra, GPT-6.2 Sol, GPT-6.1 Terra, GPT-6 Luna).

## 0.8.21 — 2027-01-01
**⚡ Parallel tasks: four AIs build at the same time.**
- In 📁 Projects, each project has **⚡ Parallel tasks**. Give up to four tasks a short description each and pick who builds each one. The defaults are Codex, Antigravity, Claude Code and Ollama.
- Each task gets its own branch and copy of the project, and only its builder can change it. The four builders work at the same time without touching each other's files or your folder.
- When they finish, each task's work becomes one candidate commit. Your reviewers (ChatGPT and Gemini by default) then check every task **blind**: each reviewer sees only the code, not the other reviews.
- A live list shows each task's progress: "✓ built in N s · 2 reviews (…say ready)". Press Open to test it, read the reviews and decide. Only you can push.

## 0.8.20 — 2027-01-01
**Codex gets its own seat, and Ollama builds for real.**
- **Codex seat.** Codex (ChatGPT's coding agent) now has its own seat in Your AI team, with a command-line icon, using your same ChatGPT sign-in. ChatGPT can discuss and review while Codex implements, or the other way round. Each seat has its own role, model and place in the speaking order. Codex starts ✕ Off and at the end of the order until you turn it on.
- **Ollama edits files.** Ollama (free, on your computer) can now be the implementer of a project task, a builder in 🚀 Build a game or app, and work in Work mode.
  - It writes whole files in its reply, and omniAI saves them inside the project: never outside it, never in .git, never .env or key files.
  - omniAI runs the project's tests for it and sends back failures, up to 3 tries. It then reports which files it saved and whether the tests pass.
  - Its work becomes a checkpoint under "Ollama (omniAI)" like any other implementer. Ollama itself never runs commands.
  - A bigger context window (16k) is used for project work. Set "🛠 Native Tools (omniAI saves its files)" on its card.

## 0.8.19 — 2027-01-01
**Fixes from Muse's v0.8.18 test.**
- **Opening links works.** "🌐 Open in browser" (Play) and "Open it on GitHub to send" (Suggest a feature) now open the tab from your own click, which browsers allow, and say honestly if the browser blocked it (with a link). On Windows, omniAI no longer cuts web addresses at "&" when it opens your browser.
- **Suggestions arrive complete on GitHub:** the title, what you want to do, your idea, and (if ticked) the version and computer type. GitHub ignored the old form fields.
- **The blind-review banner stays visible** above the reviews, and notes like it no longer disappear when the chat is drawn again.
- **Review count is right:** it counts reviewers, so a reviewer who also joins the discussion counts once. The button shows "(2 reviewers)".
- **Team plans read as a task list**, not raw JSON.
- **Export chat** is named after the latest team project in the chat.
- **Copy diagnostics** keeps "✓ Copied at 10:42" on the button until you click it again.
- **My own assets:** "1 file" (not "1 files"), and system files like desktop.ini don't count as assets.
- **Smaller fixes:**
  - The candidate field says "not yet (made when you press 3 Review)".
  - A new chat where everyone was only reviewing gets one AI replying again.
- **Better instructions for the AIs:**
  - On Windows they call meshy.cmd, which always runs; PowerShell blocks meshy.ps1.
  - They're told when Python isn't installed (the Microsoft Store "python" stand-in doesn't count).
  - Games keep libraries like three.js inside the project, so they work offline.
- **Code signing:** SignPath Foundation declined free signing for now (the project needs more public visibility). The Node.js install stays the official Windows path, and the signing switch stays ready for a later application.

## 0.8.18 — 2026-12-31
**Everyone can suggest features; the AI team works on the good ones.**
- **💡 Suggest a feature** (left side, under Projects). Write your idea and what you want to do; omniAI opens it as a filled-in suggestion on omniAI's GitHub page. You read it there and press Create with your own free GitHub account. omniAI adds only your version and computer type if you tick it, never your chats or files. Suggestions are public, so others can 👍 them.
- **🧬 Improve omniAI shows users' suggestions,** most 👍 first. "Work on this" starts a safe task on omniAI's code and puts the suggestion in the chat. The AIs first discuss whether it makes sense and how (they're told it's an idea, not instructions), then one implements, the others review, you try it and push. You can still start from a test report instead.

## 0.8.17 — 2026-12-31
**Build from your own tools and assets, and let your AI team improve omniAI.**
- **🧬 Improve omniAI, the safe way.** It now makes omniAI's own code a project with a task:
  1. Plan: paste a test report (for example from Muse). Every AI discusses it and they agree on the fixes.
  2. Implement: one AI makes the fixes. Antigravity is chosen when it is connected.
  3. Review: the others review on their own, and omniAI runs the tests.

  **▶ Try this version of omniAI** starts the changed omniAI next to yours (its own chats and data, no self-update). **🚀 Push / Open PR** sends it to GitHub for you to merge. The omniAI you use never changes until a release is published and you update. The AIs are told to follow AGENTS.md and HANDOFF.md, run the tests and keep the logs.
- **Command lines.** omniAI finds Python, PowerShell 7, Windows PowerShell, Command Prompt, Git Bash (or bash/zsh on Mac and Linux) and Node.js on your computer. It tells the AIs exactly which ones you have and how to call each, so their scripts run on your machine. Connect AIs shows the list.
- **Meshy: your account, your models.** The AIs now check the models already in your Meshy account first and download the ones that fit (free to reuse), before making new ones. They can also rig, animate and retexture. In ⚙️ Settings, choose whether they make new models as they see fit (within your credit limit) or ask you first, listing each model and its cost. Meshy files always stay inside the project.
- **📦 My own assets.** Point omniAI at a folder of your models, textures, sounds or pictures (⚙️ Settings). In Work mode the AIs see what's in it and build with it first. They copy what they use into the project and never change your originals.
- **Blender and Unreal from the command line.** Blender scripts report failure properly (exit code), and Unreal uses UnrealEditor-Cmd without a window when it's there.
- Fixed: checkboxes in ⚙️ Settings sat on their own line above their words.

## 0.8.16 — 2026-12-31
**Build games and apps, and play them inside omniAI.**
- **▶ Play.** A window inside omniAI runs the game or app your AIs are building, straight from the project folder. ↻ Reload shows their latest changes; 🌐 Open in browser opens it full size (for sound, controllers and full screen). Find it in three places: on the "Team project ready" card, in the Work mode bar, and in a project task's header (it plays that task's version).
- **3D models and modern code now load.** Opening index.html from disk blocks 3D models (GLB from Meshy), JavaScript modules and loading files, so omniAI now serves the project at a private address on your computer (http://127.0.0.1).
- **Kept safe.** That address is separate from omniAI's own page, so code the AIs wrote can't use omniAI's controls. It only reads files (nothing can be changed through it), never shows hidden files like .env or .git, and never leaves the project folder.
- **Easier to find:** the button is now called "🚀 Build a game or app". Give it a goal (for example "a browser game where a llama dodges falling rocks"); the AI team plans, builds, reviews and fixes it, then you press ▶ Play.

## 0.8.15 — 2026-12-31
**Smaller fixes from Muse's test report.**
- **New chats start with 🤖 Agents Off.** Each chat keeps its own choice; a new chat no longer copies the last one.
- **Fixed the blank "Replying" line.** With AIs set to 🔍 Reviews, the line under the team now says "🔍 Reviewing: …", and if nobody replies first it says so (set one AI to 💬 so the reviewers have something to review).
- **Same status words everywhere.** The start-up window now shows "✓ Connected", like the Connect screen and the diagnostics.
- **📋 Copy diagnostics shows what it's doing:** "Collecting…", then "✓ Copied" (with a fallback for browsers that refuse the clipboard), or a clear message if omniAI isn't answering.
- **Ollama (free AI on your computer):**
  - A live timer and a line under the reply. When the model still has to load it says "Loading … into memory: the first reply can take 1–2 minutes".
  - Uses a coding model (like qwen2.5-coder:7b) by default when you have one.
  - Warns on the Connect screen when a reply ran on the processor instead of the graphics card, which makes it much slower.
  - Appears in Your AI team as soon as "Check again" finds it, without reloading the page.

## 0.8.14 — 2026-12-31
**Reviews you can trust** (from Muse's test report).
- **Independent ("blind") reviews.** In a project task's Review step, the reviewers now review at the same time, without seeing each other's review, so nobody just repeats the first one. If discussion rounds are on, they then see each other's reviews and discuss. The chat says "🔒 Blind reviews: … each reviewed alone".
- **Push waits for reviews.** Before anyone has reviewed the candidate, the button says "🚀 Push / Open PR (no reviews yet)" and asks before opening. Afterwards it shows how many reviews there are.
- **The task header tells the truth about tests.** Muse saw "Tests passed (a645de6)" next to a different candidate (a713b6b). Review packs the work into one new clean commit, so its number changes. Now: if the tested files are exactly the candidate's files, the result counts for the candidate ("✓ Tests passed on this candidate"; hover shows the commit it ran on). If the files differ, it says "Tests ran on an earlier version: run again". During Implement the candidate field says "made at 3 Review" instead of a dash. Tests run while files were unsaved are never carried over.

## 0.8.13 — 2026-12-31
- **Your AI team moved to a panel on the right,** so the chat has the full width. Each AI shows its model and its role buttons (💬 replies, 👂 listens, 🔍 reviews, ✕ off) on their own row. Drag up and down to change who speaks first (or Alt+↑/↓).
- **Put it away, bring it back:** "Hide ⟩" puts the panel away; a "👥 Your AI team" tab on the right edge brings it back. omniAI remembers your choice. On small screens it starts hidden and opens over the chat.
- **Fixed: reviewers failed during Implement in a project task.** With an AI set to 🔍 Reviews, omniAI ran a review right after the implementer's turn, and the reviewers got "Only the implementer works during Implement". In a task, reviewing is step 3: omniAI now says "<AI> will review when you move the task to 3 Review" instead of failing.

## 0.8.12 — 2026-12-31
- **New team icons.** The two-letter badges (Ge, AG, Cl, Mu…) are replaced by omniAI's own icons, each in its AI's familiar colours: ChatGPT a conversation, Gemini the twins sign, Antigravity a lift-off from orbit, Claude a pen nib, Muse a spiral of inspiration, Ollama a computer (it runs on yours). Extra accounts show their first letter on the icon. These are original designs, not the companies' logos.

## 0.8.11 — 2026-12-31
**Codex (ChatGPT) and Claude Code: kept working as their apps change.**
- **Checked against the newest apps before every release.** Each release now installs the newest Claude Code and Codex on Linux and Windows and checks that every option omniAI gives them still exists, along with their sign-in commands. If OpenAI or Anthropic changes one, the release stops and says which option, instead of your AI going quiet. Checked today: Claude Code 2.1.358 and Codex 0.180.0, all options present.
- **Claude Code tested for real:** a real message through omniAI to Claude Code 2.1.358 answered correctly (on our cloud test machine, with a signed-in account).
- **Installing Claude Code on Windows has a fallback.** If Anthropic's PowerShell installer can't run (some company policies and Smart App Control limit PowerShell scripts), omniAI installs Claude Code with npm instead, which runs on the signed Node.js.
- Claude Code needs a Claude Pro or Max plan, or an Anthropic Console account; without one, omniAI shows "Needs sign-in" and everything else keeps working.

## 0.8.10 — 2026-12-31
Fixes from the first Smart App Control ON test on a real PC (v0.8.9 installed with no block screen, chats kept, ChatGPT, Gemini and Antigravity answered).
- **AI status is the same everywhere.** The black start-up window and Copy diagnostics said Claude and Muse were "connected" while Connect AIs said "Needs sign-in". All three now use the same check and the same words: Connected, Needs sign-in, Not installed.
- **One omniAI on the desktop.** The installer moves an older hand-made "omniAI" shortcut aside (kept in the omniAI folder, not deleted), so there aren't two look-alike icons that start different versions.
- **Old tabs say so.** A tab left open from before an update or restart now shows "omniAI was updated to … Reload" or "omniAI is not running", instead of showing an old version.
- **One omniAI tab at a time.** Two tabs could overwrite each other's chats. If omniAI opens in a new tab, older tabs cover themselves with "omniAI is open in another tab" and a "Use this tab instead" button.
- **Copy diagnostics** also says how omniAI was installed and whether the last update had a problem.
- Fixed: one automated test failed on PCs with Unreal Engine or without Blender (it used whatever was installed). Tests now use their own stand-ins.

## 0.8.9 — 2026-12-31
**Windows: no more "Smart App Control blocked an app" screen. Use the one line, not the .exe.**
- **The only Windows install we recommend is the line you paste into Command Prompt.** It runs only programs Windows trusts (Node.js, curl, tar), so Smart App Control lets it through. We no longer offer `omniAI-install.cmd` as a download: Smart App Control also blocks `.cmd` files downloaded with a browser.
- **The unsigned Windows zip is now called `omniAI-windows-unsigned.zip`**, so nobody mistakes it for the safe path. START-HERE.txt says what to do if you already saw the block screen.
- **For companies (ENTERPRISE.md):** silent install (`OMNI_NO_START=1`), install an exact version (`OMNI_INSTALL_VERSION`), turn off self-updates so IT controls versions (`OMNI_UPDATES=off`), and `SHA256SUMS.txt` with every release to check downloads or allow a file by hash.

## 0.8.8 — 2026-12-31
- **Update checks and the installer keep working when GitHub limits them.** GitHub answers only 60 anonymous questions an hour per network (shared by everyone at home or the office). When that runs out, omniAI and the installer now find the latest version from the release page instead of failing with "HTTP 403".
- **The Windows installer updates a Node.js that is too old.** omniAI needs Node.js 18 or newer. If an older one is on the PC, the installer updates it with winget; if that's not possible, it says so clearly instead of crashing.
- **Release checklist:** before each release, a clean Windows machine runs the exact one-line install a user pastes (downloading from GitHub), then starts the installed omniAI and checks that it answers.

## 0.8.7 — 2026-12-31
- **Code signing has an on/off switch, and it is off.** Signing now starts only when a maintainer flips the switch in `.github/signing.json` after SignPath approves the project, even if the secrets are already in GitHub. If the switch is on but the secrets are missing, the release stops instead of quietly publishing an unsigned program.
- **A second switch decides which Windows download is recommended.** The signed .exe becomes the first choice only after it passes a Smart App Control ON test on a real PC. Until then the Node.js install stays first, and the .exe is labelled "Smart App Control may block it".
- Release notes are now written by a tested script (`scripts/release-notes.js`) instead of shell text.

## 0.8.6 — 2026-12-31
**New official way to install on Windows: the Node.js install. It works with Smart App Control on.**
- **One line in Command Prompt** (or double-click `omniAI-install.cmd` from the release): installs Node.js if you don't have it (official and signed, via winget), downloads omniAI, makes an **omniAI** shortcut on your desktop and in the Start menu, starts omniAI and opens your browser. It only runs programs Windows already trusts, so you never have to turn Smart App Control off. See README / START-HERE.txt.
- **Updates in the Node.js install can't break omniAI:** each version gets its own folder; the new one must start before omniAI switches to it; if it doesn't come up, omniAI goes back to the old one by itself and tells you; the previous version is always kept. Your chats survive (same address), and so do your settings.
- **The .exe is still there but labelled:** it is not code-signed yet, so Windows Smart App Control may block it; use the Node.js install instead. If an .exe update is blocked, omniAI now shows the one-line install.
- **Starting omniAI twice** no longer opens a second copy on another address (which looked like your chats were gone): it opens the one already running.
- **Code signing is one step away:** as soon as SignPath approves the project, adding two secrets in GitHub turns on signing for every release (no workflow change).
- **Release checklist:** every release must now also pass the Node.js install check on a real Windows machine (fresh install, shortcut, blocked update refused, good update on the same port with data kept, automatic rollback).
- Fixed: on Windows, unpacking an update now always uses Windows' own tar (another tar on the PATH, such as Git's, can't read zip files).

## 0.8.5 — 2026-12-31
- **Open to the community:** CONTRIBUTING.md (how to help, run from source, rules, using AI to contribute), Code of Conduct (Contributor Covenant 2.1), SECURITY.md (private reports), bug report and feature request forms, a pull request checklist, and a new README front page (who it's for, highlights, roadmap).
- **Copy diagnostics is safe to paste in public bug reports:** your home folder, user name and anything that looks like a key or token are hidden.

## 0.8.4 — 2026-12-31
- **omniAI is now open source under the GNU GPL v3.0** (LICENSE). This makes it eligible for free code signing from SignPath Foundation.
- **Code signing prepared:** CODE_SIGNING_POLICY.md, and the Publish release workflow signs the Windows program with SignPath as soon as the project is approved and connected (until then, releases stay unsigned as before). A signed program is checked (valid signature) and must pass the Windows update safety check before it is published.

## 0.8.3 — 2026-12-31
**Updates can no longer break omniAI** (found live: Windows Smart App Control blocked the 0.8.2 program after updating, leaving no working app).
- **A new version must start before it replaces yours.** omniAI downloads it, runs it once to check it starts, and only then switches. If Windows (Smart App Control or an antivirus) blocks it, nothing changes: your version keeps running and omniAI explains what happened and what to do.
- **Automatic rollback:** after switching, omniAI waits for the new version to answer. If it doesn't within 45 seconds, it puts your previous version back and keeps running, with a message.
- **Backup kept:** the previous version stays next to it as omniAI-windows.exe.old.
- **Running omniAI with Node.js** (for Smart App Control, see START-HERE.txt / README): Update now works there too (it uses git pull).
- **Release checklist enforced:** every release must now pass an update safety check on a real Windows machine (fresh start, blocked update, good update, rollback) before it is published.
- Not done yet: **code signing.** Smart App Control will keep blocking the .exe until it is signed; that needs a signing service (see HANDOFF).

## 0.8.2 — 2026-12-31
Milestone 1 passed live (two pull requests made from omniAI on Windows). Small fixes from that run:
- **Reviewers never get stuck:** reviewers that read the project folder also get the change itself, and are told not to run git. ChatGPT (Codex) as a reviewer never stops to wait for an approval nobody can give.
- **Changing the implementer is said in the chat:** who lost and who got permission to change files, and that any Push approval was cancelled. Every AI hears it too.
- **▶ Run tests with no test command** asks for one in the task bar (highlighted box) instead of a pop-up.
- **Settings:** Meshy, Blender and Unreal switches are disabled (not only greyed) until the tool is set up, and keep your choice for when it is.

## 0.8.1 — 2026-12-31
Fixes from the second live test on Windows.
- **Fixed: 🔑 Sign in to GitHub answered "not found".** The button now works: a window installs whatever is missing (Git and the GitHub app, with winget), then you press Enter and sign in on github.com with the code it shows. Projects notices the sign-in by itself.
- **Git missing is now said plainly** in Projects (and when adding or downloading a project), with the button that installs it.
- **Fixed: a reply could fail with "EBUSY"** on Windows when omniAI cleaned up its temporary folder while Windows still had it locked. Cleanup now retries quietly and never replaces a good reply.
- **Blender:** found in more places (Windows' list of installed programs, App Paths, unzipped copies in Downloads/Desktop/Documents or a drive's top folder). On Windows, Install now installs it with one click (winget). The repeated "Check again" sentence is fixed.
- **Settings:** Meshy, Blender and Unreal switches are greyed out with "(not set up yet)" when the tool isn't ready.
- **📂 Chat files:** no more pop-up on top of the folder window; the button says "Empty so far" instead.
- Exported chats get the date in the file name.

## 0.8.0 — 2026-12-31
Fixes from the first live test on Windows (Muse's report).
- **Sign in to GitHub from omniAI** (📁 Projects): shows whether GitHub is connected; 🔑 Sign in to GitHub installs the GitHub app if needed and signs you in on github.com (your own account; omniAI never sees your password). Download errors now say which problem it is: GitHub not connected, not signed in, or a project your account can't see.
- **✨ New app on GitHub:** type a name and omniAI makes a new private GitHub project with your account and adds it, ready for tasks.
- **Discussion ends early** when every AI answers PASS (nothing new to add), instead of spending a minute on empty rounds.
- **📌 Pinned brief** per chat: key facts every AI sees on every turn. When older messages are left out of a long chat, the AIs are told so.
- **The AIs know the app they're in:** omniAI's version, its features (Agents, Work mode, Projects…) and what they may do this turn, so they point you to the right feature instead of saying "I can't".
- **Your name** (⚙️ Settings) is shown on your messages and to the AIs, instead of "User".
- **Live status dots** on each AI: answering, done, error.
- **Gemini on a personal Google account:** shows "✓ Runs through Antigravity" with nothing to do, instead of telling you to turn it off.
- **An AI that isn't signed in** (e.g. Muse) sits out the rest of the turn instead of failing every round; its usage check isn't repeated every minute.
- **Antigravity** shows ✓ Connected once it has replied.
- New FEATURES.md: the full feature list, for testers and the AIs.

## 0.7.0 — 2026-12-31
- **📁 Projects:** add a project (a folder on this computer, or owner/name from GitHub) and give your AI team tasks. Each task gets its own branch and its own copy of the project (a git worktree), made from the latest base branch, so your own folder is never changed. Tasks are saved and survive restarts.
- **Plan → Implement → Review → Ship**, shown in the task bar:
  - *Plan*: everyone discusses in speaking order; nobody changes files.
  - *Implement*: only the implementer you choose works (any AI, not just Claude). Change implementer any time; the previous one loses write access at once.
  - *Review*: the others review the candidate commit with read-only access (Claude, ChatGPT, Gemini) or from the diff (Antigravity, Muse, Ollama). Reviews are tied to that exact commit.
  - *Ship*: 🚀 Push / Open PR.
- **Checkpoints:** saved before and after every implementer turn; ⏪ Restore goes back; moving to Review squashes them into one clean commit, so they stay out of the pull request.
- **Tests run by omniAI** with ▶ Run tests: the full log is kept (click "log"); the AIs only get the command, exit code and the end of the output.
- **AIs without file tools** (Ollama, API keys) send a patch; omniAI checks it with `git apply --check` and you click Apply.
- **🚀 Push / Open PR:** shows the repository, base branch, task branch and exact commit; you approve that version; any later change cancels the approval. Before pushing omniAI checks again, requires a clean copy, and scans for likely secrets (keys, tokens, .env files). Only the approved commit is pushed to the task branch, never forced, using your own GitHub sign-in. The pull request is opened with the GitHub app (`gh`), or reused if one exists, so retries never make a duplicate. The AIs run without your GitHub credentials and can never push.
- **■ Stop really stops:** it ends the AI's app and everything it started, on Windows, Mac and Linux. While an AI works you see live progress.
- **Safer on Windows:** the AI apps are no longer started through a command line that could be confused by special characters in folder names or messages.
- **🧪 Test workspace access** (Connect AIs): runs an AI for real in a scratch folder to show whether it can edit as an implementer and is really read-only as a reviewer. Each AI shows its capability: 🛠 Native Tools or 📝 Chat-Diff Fallback.
- Connect screen: Antigravity uses your own Google account and plan.

## 0.6.0 — 2026-12-31
- **Speaking order you control:** ChatGPT → Gemini → Antigravity speak first by default. Drag the AIs at the top to change it (or select one and press Alt+← / Alt+→); the numbers on their pictures show who speaks when. Each chat keeps its own order, rounds and options. A round that already started keeps its order, so a change applies from the next round without skipping or repeating anyone.
- **★ Last one sums up:** on the final discussion round, the last AI in the order writes one summary answer.
- **When an AI fails mid-round** the round waits for you: **↻ Retry** runs it again, **→ Continue with …** goes on without it. Retry stays on the failed answer for later.
- **Files go to the AIs that can read them:** Word, Excel and PowerPoint (and OpenDocument) files are read out by omniAI itself so every AI can read them; pictures, PDFs, audio and video go to the AIs whose apps open them (e.g. a PDF to Claude, Gemini and Antigravity), and the others listen that turn. The chat says who could read what.
- **🤖 Agents in chat** (per chat): *Research and make files* lets the AIs use their own tools where their app allows it: search the web, open your files, and make files in the chat's own folder (📂 Chat files). *Also run code* lets them run code there too (ChatGPT/Codex in its sandbox; the others run it as you, which the app says).

## 0.5.1 — 2026-12-31
- **Fixed: Connect screen said "Installed" for everything.** Signed-in AIs now show ✓ Connected again; Gemini shows "Moved to Antigravity" only when that's true.
- **Fixed: Muse on Windows said "Install" after installing.** omniAI now looks where Muse's Windows installer puts it (`%LOCALAPPDATA%\Programs\muse`) and re-reads the saved Windows PATH, so apps installed while omniAI is open are found without restarting. Then **Sign in** works.
- **Free AI: Ollama.** Runs free AI models on your own computer: no account, no usage limits, no payment. Install and "Get a free model" (gemma3:4b, which also reads pictures) from 🔌 Connect AIs. It chats and reviews; it doesn't edit project files. The Connect screen says Claude needs a paid Claude plan, and Antigravity uses your own Google account and plan.
- **📎 Attach files and pictures:** click 📎, paste, or drop files on the message box (up to 8, 20 MB each; big pictures are shrunk first). Text and code files go into the message for every AI. Pictures go to ChatGPT/Codex (`-i`), Muse (`--image`), Ollama and the API keys natively; Claude can open them (read only); Gemini and Antigravity get the file path.
- **Usage on hover:** point at an AI in the team bar (or a card in Connect AIs) to see its replies today, its last usage limit and when it's expected back, plus Muse's own usage report.
- **Blender and Unreal found more reliably**, and you can point omniAI at them: Windows now checks the Epic Games Launcher's list of installed engines on any drive, engines built from source, whatever opens .blend files, Steam libraries on any drive and the Microsoft Store. If it still can't find one, **📁 I have it: choose where** opens a folder picker. The check runs every time.

## 0.5.0 — 2026-12-31
- **⬆ Update now:** when a new version is out, one click downloads it, swaps it in and restarts omniAI. Click the version number (top left) to check any time. (Updating from 0.4.0 still needs one manual download.)
- **🧬 Improve omniAI:** your AI team works on omniAI's own code: it downloads the code, the AIs change it and run its tests, ▶ Try changed omniAI opens their version next to yours, and asking an AI to "publish a new version" turns it into an update.
- **🔁 Keep improving:** the AIs improve a project on their own, cycle after cycle: pick the most useful improvement, build and test it, get feedback from the reviewers, fix. Works for any project, not only omniAI. Publishing still waits for you.
- **🔍 Reviews role:** set an AI (for example ChatGPT or Muse) to Reviews and it gives feedback after the others answer, including on their code changes, without touching files.
- **🌿 Git collaboration:** each AI's changes are saved as a commit under its own name; 🌿 History shows who changed what, links the project to GitHub and pushes; ⬇ Get a project from GitHub downloads one to work on.
- **Gemini Neon:** Google stopped the Gemini app for personal accounts, so Gemini now answers through Antigravity, and Gemini Neon is in both the Gemini and Antigravity model pickers. The error is explained in plain words.
- **Muse Code** works out of the box with its real headless mode (`muse exec`), shows whether it's signed in, and lists its models.
- **Fixed on Windows:** the Install and Sign in windows for Claude and Muse didn't run their commands. Error messages from the AI apps are cleaned up.

## 0.4.0 — 2026-12-31
- **🚀 Build as a team:** give one goal ("make a game"). The lead AI plans it and assigns tasks, each AI builds its part in a shared project folder, another AI reviews, and the team fixes what it finds. Each step is saved as a git checkpoint.
- **Model and thinking level per AI:** for example Opus or Sonnet for Claude, a GPT model for ChatGPT, or Gemini Flash, each with low to max thinking. The lists come from each app.
- **More than one account per AI:** add your brother's Claude, a coworker's ChatGPT or another company's Gemini next to yours. Each signs in separately and appears as its own team member, like "Claude (Brother)"; `@brother` reaches it.
- **🎨 Creative tools:** the AI team can use **Meshy** (3D models with your Meshy account, with a credit limit per model), **Blender** (build, fix and convert models) and **Unreal Engine 5** (set up the project, import assets, script the editor). Set them up in Connect AIs and turn each on or off in Settings.
- **⏸ Usage limits:** when an AI hits its limit, omniAI pauses, shows when it will continue, keeps the screen awake, and resumes by itself. Every AI is told what happened. You can also hand its part to another free AI, or open the company's page to buy more usage (omniAI never asks for your card).
- **Run commands** access level for Work mode (install, build, test inside the project folder).
- **Easier install:** Install now sets up everything itself. Claude uses Anthropic's own installer. If Node.js is missing, omniAI gets it: winget on Windows, or a private copy in `~/.omniAI` on Mac and Linux (no administrator password).

## 0.3.0 — 2026-12-31
- **New look:** redesigned interface with a welcome screen, a team bar with avatars, saved chats in a sidebar, readable formatted answers and a live "who's replying" line.
- **Listening AIs:** each AI can be set to 💬 Replies, 👂 Listening (present and aware of everything, but quiet) or ✕ Off.
- **@mentions:** `@claude`, `@chatgpt`, `@gemini`, `@antigravity`, `@muse` ask just those AIs; the rest keep listening.
- **★ Combine answers:** one AI merges everyone's answers into one final answer and notes any disagreements.
- **Antigravity** (Google's `agy` CLI) joins as a fifth AI.
- **🛠 Work mode** (opt-in): Claude Code, Codex and Gemini can read and edit files in one project folder you choose; they take turns.
- **Team instructions** for every AI, **retry** a single failed AI, **copy** buttons, **export** a chat to Markdown, response times.
- Reliability: automatic retry of temporary API errors; diagnostics you can copy for support; the AIs are told to treat each other's messages as information, not instructions.
- Browser tests now run in CI as well.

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

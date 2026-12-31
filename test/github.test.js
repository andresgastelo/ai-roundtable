// GitHub connection: status, and a clone error that says which of the three problems it is
// (no GitHub app, not signed in, or a project this account cannot see). Uses a stand-in gh and a refusing git remote.
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const os = require('node:os');
const fs = require('node:fs');

const skip = process.platform === 'win32' ? 'stand-in apps are shell scripts' : false;
let proj, home;
const oldPath = process.env.PATH, oldHome = process.env.HOME;

test.before(() => {
  if (skip) return;
  home = fs.mkdtempSync(path.join(os.tmpdir(), 'omniai-gh-'));
  process.env.HOME = home;
  process.env.GIT_TERMINAL_PROMPT = '0';
  // git clone of a github.com address fails without network/credentials: point it at nothing quickly.
  process.env.GIT_CONFIG_COUNT = '1'; process.env.GIT_CONFIG_KEY_0 = 'url.file:///nonexistent/.insteadOf'; process.env.GIT_CONFIG_VALUE_0 = 'https://github.com/';
  proj = require('../worker/projects.js');
  proj.init({ dataDir: () => path.join(home, 'data'), projectsDir: () => path.join(home, 'projects'), log: () => {} });
});
test.after(() => { process.env.PATH = oldPath; process.env.HOME = oldHome; delete process.env.GIT_CONFIG_COUNT; });

// Only git, sh and cat on PATH, so a real gh on the test machine is never found.
let onlyGit;
const withPath = (dirs) => {
  if (!onlyGit) {
    onlyGit = fs.mkdtempSync(path.join(os.tmpdir(), 'omniai-bin-'));
    const { execFileSync } = require('node:child_process');
    for (const c of ['git', 'sh', 'cat']) fs.symlinkSync(execFileSync('sh', ['-c', `command -v ${c}`], { encoding: 'utf8', env: { PATH: oldPath } }).trim(), path.join(onlyGit, c));
  }
  process.env.PATH = [...dirs, onlyGit].join(path.delimiter);
};
const ghBin = path.join(__dirname, 'fixtures', 'gh-bin');

test('no GitHub app: status says so, and the clone error points to "Sign in to GitHub"', { skip }, async () => {
  withPath([]);
  assert.deepStrictEqual(await proj.githubStatus(), { installed: false, signedIn: false, user: '', git: true });
  await assert.rejects(proj.cloneProject('someone/private-thing'), (e) => e.github === true && /Sign in to GitHub/.test(e.message) && /private/.test(e.message));
});

test('GitHub app but not signed in: the error says to sign in', { skip }, async () => {
  withPath([ghBin]);
  assert.deepStrictEqual(await proj.githubStatus(), { installed: true, signedIn: false, user: '', git: true });
  await assert.rejects(proj.cloneProject('someone/private-thing'), (e) => e.github && /not signed in to GitHub/.test(e.message));
});

test('signed in but the project is not visible: the error names the account and the project', { skip }, async () => {
  withPath([ghBin]);
  fs.writeFileSync(path.join(home, 'gh-signed-in'), 'percy-test\n');
  assert.deepStrictEqual(await proj.githubStatus(), { installed: true, signedIn: true, user: 'percy-test', git: true });
  await assert.rejects(proj.cloneProject('someone/private-thing'), (e) => e.github && /someone\/private-thing does not exist or your account \(percy-test\) has no access/.test(e.message));
});

test('new app: makes a private GitHub project with your account, then downloads it', { skip }, async () => {
  withPath([ghBin]);
  await assert.rejects(proj.createGithubProject('bad name!'), /letters, numbers/);
  await assert.rejects(proj.createGithubProject('taken'), /already have a GitHub project called taken/);
  // The stand-in makes nothing to download, so the download step fails after the create step ran with the right flags.
  await assert.rejects(proj.createGithubProject('my-app'), (e) => e.github);
  assert.match(fs.readFileSync(path.join(home, 'gh-created'), 'utf8'), /repo create percy-test\/my-app --private --add-readme/);
  fs.unlinkSync(path.join(home, 'gh-signed-in'));
  await assert.rejects(proj.createGithubProject('my-app'), /Sign in to GitHub first/);
});

test('no Git on the computer: Projects says so and points to the button that installs it', { skip }, async () => {
  process.env.PATH = ghBin; // gh only, no git
  assert.strictEqual((await proj.githubStatus()).git, false);
  await assert.rejects(proj.cloneProject('someone/thing'), (e) => e.github && /need Git/.test(e.message));
  await assert.rejects(proj.addLocalProject(home), /need Git/);
});

// Git as omniAI runs it: without the small programs ("hooks", fsmonitor) a project folder can make git start by itself.
// An AI that works in the folder could write one, and it would then run with your GitHub sign-in when you press Push.
// The tests you set in omniAI are the check that counts. (A folder's hooks still run when you use git yourself.)
const SAFE_GIT = ['-c', 'core.hooksPath=/dev/null', '-c', 'core.fsmonitor=false'];

// Git LFS (big files) normally uploads them from a pre-push hook, so omniAI does that step itself before the push.
// git(args) -> { code, out, err? }. Returns '' when fine, or why it must not be pushed.
async function pushBigFiles(git, sha) {
  const uses = await git(['grep', '-q', 'filter=lfs', sha, '--', ':(glob)**/.gitattributes']);
  if (uses.code !== 0) return '';
  const r = await git(['lfs', 'push', 'origin', sha]);
  if (r.code === 0) return '';
  const why = `${r.err || ''}${r.out || ''}`.trim();
  return /not a git command/i.test(why) ? 'This project keeps big files with Git LFS, which is not installed on this computer. Get it free from https://git-lfs.com, then push again.' : `The big files (Git LFS) could not be uploaded, so nothing was pushed: ${why.split('\n').slice(-2).join(' ').slice(0, 250)}`;
}
module.exports = { SAFE_GIT, pushBigFiles };

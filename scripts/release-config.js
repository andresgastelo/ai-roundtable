// Decides how a release is signed and which Windows download is recommended. Used by .github/workflows/publish.yml.
//   node scripts/release-config.js            -> prints key=value lines (for $GITHUB_OUTPUT)
// Reads .github/signing.json (the switch, flipped by a maintainer in a commit) and the environment variables
// SIGNPATH_API_TOKEN / SIGNPATH_ORGANIZATION_ID (the secrets, entered by the owner in GitHub Settings).
// Signing runs only when BOTH the switch is on and the secrets are there. Switch on without secrets stops the
// release (it must never quietly publish an unsigned program when a signed one was intended).
'use strict';
const fs = require('node:fs');
const path = require('node:path');

function releaseConfig(flags, env) {
  const signing = flags.signing === true;
  const haveSecrets = !!(env.SIGNPATH_API_TOKEN && env.SIGNPATH_ORGANIZATION_ID);
  if (signing && !haveSecrets) return { error: 'Code signing is switched on in .github/signing.json, but the GitHub secrets SIGNPATH_API_TOKEN and SIGNPATH_ORGANIZATION_ID are not both set. Add them (Settings > Secrets and variables > Actions) or switch signing off.' };
  const signedExeIsPrimary = signing && flags.signedExeIsPrimary === true;
  return {
    signing,
    signedExeIsPrimary,
    note: signing ? (haveSecrets ? 'Code signing: ON' : '') : `Code signing: off (switch in .github/signing.json${haveSecrets ? '; the secrets are set and ready' : ''})`,
  };
}

module.exports = { releaseConfig };

if (require.main === module) {
  const flags = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '.github', 'signing.json'), 'utf8'));
  const c = releaseConfig(flags, process.env);
  if (c.error) { console.error(`::error::${c.error}`); process.exit(1); }
  console.error(c.note);
  console.log(`signing=${c.signing}`);
  console.log(`exe-primary=${c.signedExeIsPrimary}`);
}

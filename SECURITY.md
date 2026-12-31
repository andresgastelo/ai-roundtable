# Security policy

## Reporting a problem
Please **do not** open a public issue for security problems. Use **Security → Report a vulnerability** in this repository (private: only maintainers can read it). Include what you found, how to reproduce it, and which version (top left of the app).

We aim to reply within a week.

## What omniAI protects
- omniAI listens only on your own computer (127.0.0.1) and refuses requests from web pages.
- It never sees or stores your passwords: each AI signs in through its own official app. Billing buttons only open the vendors' own pages.
- In Projects, the AIs run without your GitHub credentials and can never push; only your click pushes, after a secret scan.
- Updates must start before they replace the working version, and are rolled back if they don't come up.

## Supported versions
Only the latest release gets fixes. Click the version number in the app → Update now.

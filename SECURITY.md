# Security

PocketOrganizer holds people's private details, so we take reports of flaws seriously. Thank you for looking.

## Reporting a flaw

Please report it privately, never in a public issue, discussion or pull request.

Use GitHub's form: [Report a vulnerability](https://github.com/bsmithforge/PocketOrganizer/security/advisories/new). Only the maintainers see what you send.

Please include:

- What someone could do with it, and who they would have to be: a stranger, a Viewer, an Editor, and so on
- The steps or requests that show it, starting from a new install
- The commit you tested

Reports found with AI tools are welcome, but please check that the steps work first. We can't act on a finding that doesn't happen again.

## What happens next

- You hear back within a week.
- We confirm the flaw, fix it, and add a test so that it can't come back.
- Once the fix is out, we publish an advisory and thank you in it, unless you'd rather not be named.

## Which versions

There hasn't been a release yet. Fixes go into the newest version on `main`.

## What counts

Anything that lets someone:

- See or change something their permissions don't allow, including learning that a hidden type or entry exists
- Sign in as someone else, or join without an invitation
- Run code in another person's browser through something they wrote or uploaded
- Reach another brand's content
- Read the server's secrets, or make the server reach other machines on its network

## What doesn't

- Anything that needs the server, its data folder or a backup to begin with. Whoever has those already has everything. See [docs/running.md](docs/running.md).
- An install used over the internet without HTTPS, or with `TRUSTED_PROXIES` set wrong
- Someone doing what their permissions allow
- Slowing the app down with a flood of requests
- Tricking a person, for example with a fake email
- Results from scanners that don't show any harm, such as a header that could be stricter

## Testing safely

Only test an install you run yourself, with made-up details. Never test someone else's install. We won't take action against anyone who tests in good faith within these rules.

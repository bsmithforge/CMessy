# Security review plan

We have many tests, but they only check what we thought of. This plan looks for what we didn't think of.

The code is public, so whoever attacks PocketOrganizer can read it first. AI has made that cheap: reading a whole public codebase for bugs no longer takes weeks. So the review starts from the code, as an attacker would, and not from the outside.

It has three parts:

1. **Checks that run on every change.** These are cheap and never stop.
2. **A review of the code** against a standard checklist, so that it doesn't share our blind spots.
3. **Attacker agents** that go after a throwaway copy of the app, aimed at what fixed tests can't catch.

## In proportion

PocketOrganizer runs on the owner's own server, and people join only by invitation. Here are the risks, most serious first:

1. A member sees or does more than they may. [test/server/reach.test.ts](../test/server/reach.test.ts) already tries every address as someone missing each permission.
2. A stranger gets in, through setup, signing in or a link.
3. Something one member writes runs in another member's browser.
4. From phase 3 on, tokens, webhooks and public file addresses.

A paid penetration test isn't worth it yet. It may be before a hosted version.

## Ground rules

- **Only ever a throwaway copy.** Each attacker gets its own app, with its own data folder in a temporary folder and its own port. Never the app on port 3000, never a real install, never real people's details.
- **Nothing leaves the computer.** Attackers talk only to their own copy, on `localhost`. No outside services, no email.
- **Agents read the code but never change it.** Fixes happen in the main session, one at a time.
- **Every finding is shown, not guessed.** It comes with the exact requests that did it, what should have happened, and what did. A finding nobody can repeat is a lead, not a finding. AI agents often report problems that sound real and aren't, so the main session runs each one again before it counts.
- **Every finding becomes a test** before it is fixed, and the test fails first. That is the same rule as for any new rule in [AGENTS.md](../AGENTS.md).
- **Findings stay private until fixed.** They go in a draft security advisory on GitHub, never in an issue or in this file. This file gets a one-line summary once the fix is out.

## What we protect

| Worth protecting | Where it lives |
|---|---|
| Private types and the people's details in them | Entries, history, search words, files, activity, copies kept with sends |
| That a hidden thing exists at all | Every answer: "not found" must look the same for hidden and missing |
| Sessions and passwords | `sessions`, `accounts`, cookies, password and invitation links |
| The app secret and setup code | The data folder, the log, backups |
| Each brand's content, apart from the others | Every query that takes a brand |

## Part 1: checks on every change

| Check | What it does | Where |
|---|---|---|
| `SECURITY.md` | Tells people how to report a flaw privately, and what to expect back | The top of the repository |
| Private vulnerability reporting | Turns that into a form on GitHub, which opens a private advisory | The repository's security settings |
| CodeQL | Reads the code for known kinds of flaw on each pull request. Free for public repositories | Code scanning, default setup |
| Dependabot alerts and security updates | Warns when a package we use, or the image we build on, has a known flaw, and opens a pull request to fix it | The repository's security settings |
| Dependabot version updates | Keeps everything up to date once a month, with small changes together in one pull request | `.github/dependabot.yml`, for npm, Docker and GitHub Actions |
| `/security-review` | Reads one change for flaws before it is committed | Added to "Before a step is done" in [AGENTS.md](../AGENTS.md) |

`npm audit` finds nothing today. Dependabot keeps that true after today.

## Part 2: reading the code

The backbone is **OWASP ASVS** (the Application Security Verification Standard) at **level 2**, the level meant for apps that hold personal details. It lists what a safe app does, chapter by chapter. For each area below, an agent with the code goes through the chapters named, then through our own questions, which come from what is special about PocketOrganizer.

Each area ends with a short note: each requirement met, not met, or doesn't apply, and any leads for part 3.

| Area | ASVS chapters | Files | Our own questions |
|---|---|---|---|
| Who is asking | Authentication, Session management | `src/server/access.ts`, `routes/app.ts`, `routes/open.ts`, `data/sign-in.ts`, `actions/session.ts`, `actions/setup.ts` | Is any address before the sign-in check that shouldn't be? Does the session of someone removed from the brand stop working? Sign-in always picks someone's first brand: what changes once there are several? |
| Guessing | Authentication | `data/limits.ts`, `routes/visitor.ts`, `actions/links.ts` | Is there a limit per email as well as per visitor? What does a wrong `TRUSTED_PROXIES` let someone do? Can the setup code be guessed from many addresses? |
| Permissions | Authorization | `src/shared/access.ts`, `actions/members.ts`, `actions/invitations.ts`, `actions/links.ts` | Can anyone give more than they have, change someone with more, or get a password link for an Owner? Does `fillAccess` keep hidden types safe on every path? |
| Hidden and missing | Authorization | Every action that takes an id | Do hidden and missing give the same code, message and about the same time? Do counts, search, linked-from, field values, history, activity, sends and files give anything away? |
| Requests and queries | Validation and business logic, Secure coding and architecture | `routes/shapes.ts`, `routes/input.ts`, `src/server/data/` | Does any `sql` hold text that came from a person? `history.ts` builds a JSON path from a field id: can a field id ever hold a `"`? Does any `GET` change anything? |
| Formatted text and copies | Encoding and sanitization, Web frontend security | `src/shared/fields/`, `src/web/write/`, `actions/copy.ts`, the headers in `routes/app.ts` | Are `javascript:` and `data:` links refused everywhere text comes in: typing, pasting, Markdown, restoring from history? Is the copy made for sending clean, since it is pasted into other tools? |
| Forged requests and framing | Web frontend security | `routes/visitor.ts`, `routes/app.ts` | Are there browsers that send neither `Sec-Fetch-Site` nor `Origin` on a form post? |
| Files and themes | File handling | `routes/files.ts`, `actions/file-check.ts`, `actions/files.ts`, `routes/themes.ts`, `data/themes.ts` | Which kinds are shown in the page rather than downloaded? Can a file pass as a picture and still be markup? Is the size limit counted on what arrives, not on what `Content-Length` says? Can someone open a file through an entry they can't see? Can a theme's path leave its folder? |
| Secrets, backups and the container | Cryptography, Data protection, Configuration | `src/server/backup.ts`, `src/server/settings.ts`, `data/folder.ts`, `Dockerfile`, `compose.yaml` | Can a restore write outside its folder? Are backups readable only by the app? The image has no `USER` line, so it may run as root: does it need to? |
| Errors and the activity log | Security logging and error handling | `src/server/problem.ts`, `actions/activity.ts`, `data/activity.ts` | Does an error ever show what the server log holds? Does the activity log record who did something from the session, never from what the request says? |

### Someone posing as someone else

The app can't stop someone pretending to be a colleague in an email. It can make sure that this doesn't get them far. One check, as part of the review:

- Two members can't be confused: names that look the same, or use characters that look alike, show something that tells them apart.
- An invitation page says who sent it and for which place.
- Nobody can make a password link for someone with more access, or for someone in another brand. The spec already asks for this. Check that it holds.
- The activity log can't be made to name someone else.

## Part 3: attackers

Before this part, a small start script makes a throwaway copy. It sets up an install with a known setup code, adds an Owner, an Admin, an Editor and a Viewer, and fills in sample types, one of them private. Each attacker gets its own copy, the people it may sign in as, the code, and [docs/api.md](api.md).

**A standard scan first.** The OWASP ZAP baseline scan runs against a copy. It finds missing headers, weak cookies and similar mistakes, without our having to look for them.

**Then three attacker agents**, each aimed at what reach.test.ts can't catch:

| Attacker | Starts as | Tries to |
|---|---|---|
| **Through someone's browser** | An Editor, and a page on another site | Leave text, a file name, a type or field name, an upload or a pasted page that runs code when the Owner opens, copies or downloads it. Make a change in the Owner's name from another site, or show the app in a frame |
| **The way in** | Nothing but the address, then a member who is removed | Claim the install, guess a password or a code, reuse an old or used link, learn whether an email has an account, keep using a session, cookie or link after being removed |
| **Chains** | A member with little access | Join features to reach what no single address gives: upload a file and get it into a private entry, restore history across a change of type, follow links, sends and copies, convert a field, read the activity log |

Each agent writes its results into one file in a temporary folder, in this shape:

```
Attacker: Chains
Result: found | lead | nothing
What: one sentence
Steps: the exact requests, in order
Expected: what should have happened
Got: what happened
How bad: high (reaches hidden data or more access) | medium | low
```

## After the review

1. Each finding gets a draft advisory, then a test in `test/server/` that fails, then the fix, then the test passes.
2. Leads that turned out fine go into the area's note, so the next review doesn't chase them again.
3. A summary goes into the phase document of the time.
4. Each phase's "Done when" gets a line: `/security-review` was run on its change, and anything new that can be reached from outside went through part 2 and part 3 again.

## What phase 3 has to plan for

Phase 3 adds the most that can be reached from outside, so its plan covers these from the start, not after:

- **AI agents with Write tokens.** Text in an entry is written by people, and an agent reads it. Someone can write words meant to steer another person's agent. The API can't stop an agent from following them, but it can keep the damage small: a token never does more than the person who made it, only reaches the types chosen for it, and everything it does shows in the activity log under its name.
- **Leaked tokens.** A recognisable start, so that code hosts can spot one, a limit on requests per token, and an expiry date offered when one is made.
- **Webhooks.** Their requests must never reach the server's own network, including after a redirect or a second name lookup.
- **Public file addresses and calendar links.** Long and unguessable, and gone as soon as what they show is no longer shared.

Phase 4's passkeys, outside providers and two-factor codes get the same review when they come.

## Order of work

1. Part 1: `SECURITY.md`, private reporting, CodeQL and Dependabot. About an hour.
2. `/security-review` on the phase 2 change before it is committed.
3. The start script for throwaway copies.
4. Part 2, the most important areas first: who is asking, permissions, hidden and missing, formatted text, files.
5. Part 3: the ZAP scan, then the three attackers in parallel.
6. After the review, then the plan for phase 3.

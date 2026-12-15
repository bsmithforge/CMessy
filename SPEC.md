# CMessy specification

Status: draft 4, 15 December 2026. No code exists yet. CMessy is a working name. Decisions are in section 18.

## 1. What it is

CMessy is a small, self-hosted content tracker for creators, with its own lightweight backend built in. You define the kinds of things you make (blog posts, people, events, anything else), write or import them, and keep track of where each one has been released and in which language.

The database, sign-in, permissions, file storage, API and webhooks all come in one app. Run it as a single container with nothing else to set up, or connect it to your own PostgreSQL database. Packaged setups for Vercel and AWS come after version 1. One install can hold several separate brands. It is MIT licensed and can be fully rebranded.

### What makes it different

General-purpose CMSes store content well, but they don't answer "has the French version of this gone out on LinkedIn yet?" CMessy treats that as the main question. Every entry has a grid of languages against channels, and the home screen is built on it.

### Not in version 1

- Built-in posting to LinkedIn, Facebook or anywhere else. You, or a tool using the API or webhooks, do the posting; CMessy records it.
- Keeping a folder of Markdown files in sync.
- Running user-written code or edge functions. The API and webhooks cover this from outside the app.
- Rendering a public website.
- Real-time collaborative editing.
- Packaged hosting on Vercel or managed AWS services.
- High traffic.

## 2. Principles

1. **One container is enough.** By default everything lives in one data folder. An outside database or file store is an option, never a requirement.
2. **No tie to a vendor.** Outside services are reached through common standards: PostgreSQL, S3 storage, SMTP email.
3. **Content types are data, not code.** Adding a type or field never needs a developer, a migration or a restart.
4. **Creators never see Markdown.** It is the file format for import and export, not something you type.
5. **Nothing lost on the way out.** Exporting and re-importing gives you the same content back.
6. **No hardcoded brand.** The product name appears only as a default setting.
7. **The admin has no private powers.** It uses the same API everyone else gets, so any content task you can do by clicking, a script can do too.

## 3. The built-in backend

| Part | Built in | Can be swapped for |
|---|---|---|
| Database | SQLite, one file | Any PostgreSQL database, by connection URL |
| Files | A folder on disk | S3-compatible storage or Vercel Blob, after version 1 |
| Sign-in and permissions | Included, stored in the same database | Google and single sign-on later |
| API and webhooks | Included | |
| Scheduled jobs | A timer inside the app | Any scheduler that can call a protected address, after version 1 |
| Email | Not needed; invitations are links you copy | Any SMTP server |

### Two database engines

**SQLite** is the default. It runs inside the app, needs no setup, and suits a small team on one server. Its limits are that only one change is written at a time and that it needs a real local disk.

**PostgreSQL** is the outside option. It suits anyone who already runs a database or wants one managed for them, and it is available from most hosts. It is also what makes Vercel and managed AWS possible later, since they offer no permanent disk.

Supporting two engines means two sets of migrations and running the tests twice. That cost is accepted from the first day, because adding a second engine later is much harder. A third, such as MySQL, isn't planned: it would add the same cost again without reaching anywhere new.

### One database per install

All brands in an install share one database, because an outside connection is a single URL and a new brand shouldn't require creating a new database. Separation is enforced in three ways:

- Every brand-owned row carries its workspace, and the code can only reach content through a handle tied to one workspace.
- Database constraints stop a row in one workspace from pointing at a row in another.
- Automated tests try to cross workspaces on every API endpoint.

### Configuration

Everything has a working default in Docker. These settings change it:

| Setting | Default | Example |
|---|---|---|
| `DATABASE_URL` | SQLite file in `/data` | `postgres://...` |
| `DATA_DIR` | `/data` | `/srv/content` |
| `APP_SECRET` | Generated and saved in `/data` | A long random value of your own |
| `SETUP_CODE` | Generated and printed in the log | Set in the deploy form |

The names don't include the product name, so a rename or rebrand doesn't break existing installs.

### Backup and moving

One command writes the whole install, database and files, to a single archive, and another restores it. The archive doesn't depend on the engine, so it is also how you move from SQLite to PostgreSQL or from one host to another.

### Stack

| Part | Choice | Why |
|---|---|---|
| Runtime | Node.js 26 LTS, TypeScript; also tested on 24 | Current LTS, supported to April 2029 |
| SQLite driver | Built-in `node:sqlite` | Nothing to compile. Node still labels it a release candidate, so it sits behind a thin layer with `better-sqlite3` as the fallback |
| PostgreSQL driver | `pg` | Plain JavaScript, widely used |
| Queries and migrations | Drizzle | Typed, small, supports both engines |
| Server | Hono | Small, and isn't tied to running in a container, which keeps Vercel open for later |
| Admin interface | React, built by Vite to static files | Widest pool of open source contributors |
| Interface components | shadcn/ui and Tailwind | Accessible, kept in our own code, easy to theme per brand |
| Text editor | Tiptap | MIT licensed, with an official Markdown converter. Its docs label the converter beta, so it gets its own tests |
| Sign-in | Better Auth | Runs inside the app and stores users in the same database |
| Validation | Zod | One schema checks forms, the API and imports, and generates the API reference |

### Size budgets

Targets for the default container, to be checked in CI. They are not measurements.

- Idle memory under 150 MB, comfortable on a 512 MB server
- Image under 250 MB uncompressed
- Ready to serve within 2 seconds of starting

## 4. Concepts

| Concept | Meaning | Example |
|---|---|---|
| **Type** | A kind of content, with its fields | Blog post |
| **Field** | One piece of information on a type | Title, date, category |
| **Entry** | One item of a type | "Why we moved" |
| **Language** | A language the workspace publishes in | English, French |
| **Version** | An entry in one language | The French text of "Why we moved" |
| **Channel** | A place content is released | Blog, LinkedIn, Facebook |
| **Release** | One version on one channel, and whether it has been sent | French, on LinkedIn, sent 15 Dec |
| **Workspace** | One brand: its own types, content, languages, channels, branding and member list | Your studio |

## 5. Content types

### Field kinds

Short text, long text, rich text, number, toggle, date, date and time, single choice, multiple choice, tags, link, email, image or file, and reference to another entry (a blog post's author is a person).

Each field has a label, a key used in files and the API, optional help text, and these settings:

- **Required**
- **Varies by language.** Title and body do. Date and category usually don't, so they are entered once.
- **Default value**
- **Show in list**

### Changing a type later

Fields have a permanent internal ID, so renaming one never loses data. Removing a field hides it and keeps its values until someone deletes them for good. Changing a field's kind shows which entries won't convert before anything is saved.

### Starter templates

| Template | Fields |
|---|---|
| Blog post | Title, slug, summary, body, category, tags, author (person), date, cover image |
| Person | Name, role, bio, photo, email, links |
| Event | Name, description, start, end, location, link, speakers (people), cover image |
| Blank | Title |

Templates are ordinary type files (section 8), so the community can add more without touching the code.

## 6. Tracking releases

Each type says which channels it normally goes to. An entry then shows a grid:

| | Blog | LinkedIn | Facebook |
|---|---|---|---|
| **English** | Sent 12 Dec | Sent 13 Dec | Planned 16 Dec |
| **French** | To do | To do | Not going |

Each cell is a toggle first: one click marks it sent and stamps the time. Opening it adds detail:

- Planned date and time
- Actual sent date and time
- Link to the live post
- Note
- Optional text written for that channel. Without it, the channel uses the main text

The label is worked out from those values, so nobody maintains a separate status. If the text a channel uses is edited after being sent, its cell shows **Changed since sent**.

Since people post by hand in version 1, each cell has a **Copy for posting** button. It copies formatted text for a blog, or clean plain text for networks that don't accept formatting.

Times are stored in UTC and shown in the workspace's time zone.

## 7. Interface

The whole product is usable by someone who has never heard of Markdown, frontmatter or an API.

### Screens

1. **Home:** what is overdue, planned for this week, and partly released
2. **List:** one type, with filters, sorting, search and the grid condensed into each row
3. **Calendar:** planned and sent releases by date
4. **Entry:** fields, languages side by side, and the release grid
5. **Settings:** types, languages, channels, people, branding, API tokens, webhooks, import and export

A switcher in the corner moves between workspaces. People who belong to only one never see it.

### Writing

- Formatted text as you type, with a toolbar and a "/" menu for adding things
- Headings, bold, italic, links, lists, quotes, images, tables, code and dividers
- Drag to reorder blocks, drop images straight in
- Paste from Google Docs or Word without the mess
- Saves as you go, with earlier copies to go back to

The editor offers only formatting that survives export. Text colours, font sizes and multi-column layouts are left out for that reason.

If imported content contains something the editor can't show, such as raw HTML, it appears as a locked block that can be moved or deleted but not damaged. Opening an entry never changes it; only an edit does.

### Building types

Adding a field is picking a kind from a menu and naming it. Fields are dragged into order beside a live preview of the form.

### Everywhere

Works on a phone, by keyboard and with a screen reader, in light and dark.

## 8. Markdown files

The database is the source of truth. Markdown is the way in and out.

### Layout

```
workspace.md                     languages, channels, time zone
types/blog-post.md               a type definition
content/blog-post/why-we-moved/
  en.md
  fr.md
files/cover.jpg
```

### An entry

Frontmatter holds the fields. The text below it fills the type's main rich text field.

```markdown
---
type: blog-post
id: 01KCH8Z5W3
language: en
title: Why we moved
category: Behind the scenes
author: person/sam-lee
date: 2026-12-15
releases:
  blog:
    sent: 2026-12-15T09:00:00-05:00
    link: https://example.com/why-we-moved
  linkedin:
    planned: 2026-12-16T12:00:00-05:00
    text: |
      We finally moved. Here is what we learned.
---

We had outgrown the old setup...
```

Fields that don't vary by language live in the default language's file. The other files carry only what differs.

### A type

Also Markdown. The text below the fields is guidance for whoever writes the content, human or AI.

```markdown
---
type: blog-post
label: Blog post
channels: [blog, linkedin, facebook]
fields:
  title: { kind: text, required: true, per_language: true }
  category: { kind: choice, options: [News, Behind the scenes] }
  author: { kind: reference, to: person }
  body: { kind: rich_text, per_language: true, main: true }
---

Write in first person. Keep titles under 60 characters.
```

### Importing

Drop in files, a folder or a zip.

1. **Read.** Files with a known type are matched to it.
2. **Suggest.** For anything else, CMessy looks at the frontmatter across the files and proposes a type: "42 files look like one type with title, date, tags and draft." You adjust it before accepting.
3. **Preview.** You see what will be created, updated, left alone or rejected, with the reason for each. Nothing is written yet.
4. **Apply.** All of it succeeds or none of it does.

Matching uses `id` first, then type, slug and language. Unknown keys are never dropped silently: you add them as fields or explicitly ignore them. If an entry changed in CMessy after the file was exported, the preview flags a conflict.

### Exporting

One entry, a filtered list or the whole workspace, as a file or zip. A whole-workspace export can be imported as a new workspace, which is also how you move one brand to another install. Automated tests check that export followed by import changes nothing.

### Working with AI agents

**Settings > Import > Guide for AI agents** produces one Markdown file describing this workspace's types, fields, allowed values and file format, with an example of each. You give it to an agent along with your existing content, and the files it returns import cleanly. An agent that can make web requests can skip the files and use the API instead. No AI service is built in.

## 9. API

A JSON API over HTTP, at `/api/v1`, covering all work on content, types and releases. Managing people, branding, tokens and webhooks needs a signed-in person, so a leaked token can't be used to create more access.

### Tokens

Each token belongs to one workspace, so it can never reach another brand's content. A token has a name, an optional expiry date, a last-used date, and one of these access levels:

| Access | Can do | Meant for |
|---|---|---|
| **Website** | Read only what has been sent on one chosen channel | Your blog. Drafts are never exposed |
| **Read** | Read everything in the workspace | Reports, backups |
| **Write** | What a Writer, Editor or Admin can do, chosen when you create it | Automations, AI agents |

Tokens are shown once, stored only as a hash, and can be revoked at any time. Only Owners and Admins can create them, and a token can never do more than the person who made it.

### Endpoints

| Path | Use |
|---|---|
| `/types` | List, create and change content types, including a JSON Schema for each |
| `/entries` | List, create, read, change and delete entries |
| `/entries/{id}/versions/{language}` | Read or write one language |
| `/entries/{id}/releases/{language}/{channel}` | Plan a release, or mark it sent with a link |
| `/files` | Upload and fetch files |
| `/languages`, `/channels` | Read and change the workspace's lists |
| `/import`, `/export` | Markdown in and out, including the import preview |

### Built for integrations

- **Useful filters.** `/entries?type=blog-post&language=fr&channel=linkedin&state=to-do` answers "what still needs posting on LinkedIn in French?"
- **Markdown on request.** Any entry can be read or written as Markdown instead of JSON.
- **Catching up.** `updated_since` returns only what changed.
- **Safe retries.** Repeating a request with the same key doesn't create a duplicate.
- **No silent overwrites.** Saving over a newer version is refused, for people and scripts alike.
- **Generated reference.** Each install serves its own OpenAPI description, which tools such as n8n and Postman can read.

Requests are rate limited per token. Changes made by a token appear in the activity log under its name. `/api/v1` only gains things; anything that would break an existing integration goes into a new version.

## 10. Webhooks

A webhook tells another tool the moment something happens, so it doesn't have to keep asking. Owners and Admins add them per workspace: a web address, the events to send, and optional limits by type, language or channel.

### Events

| Event | When |
|---|---|
| `release.due` | A planned release has reached its time and isn't marked sent |
| `release.planned`, `release.sent` | A release is scheduled, or marked sent |
| `release.outdated` | Text was edited after it was sent |
| `entry.created`, `entry.updated`, `entry.deleted` | An entry changes |
| `type.updated` | Fields on a type change |
| `import.completed` | An import finishes. Sent once, instead of once per entry |

`entry.updated` waits until editing pauses, so saving as you type doesn't send a stream of messages.

`release.due` is what makes automatic posting possible without building it in: CMessy says "this is due on LinkedIn", an n8n or Zapier flow posts it, then calls the API to mark it sent with the link.

### A message

```json
{
  "type": "release.due",
  "timestamp": "2026-12-16T17:00:00Z",
  "data": {
    "workspace": "my-studio",
    "actor": { "kind": "system" },
    "release": { "channel": "linkedin", "language": "en", "planned": "2026-12-16T17:00:00Z" },
    "entry": { "id": "01KCH8Z5W3", "type": "blog-post", "title": "Why we moved" },
    "text": "We finally moved. Here is what we learned."
  }
}
```

`actor` says which person or token caused the event, so a tool can ignore its own changes and avoid loops.

### Delivery

- **Signed.** Messages follow the Standard Webhooks specification, so receivers can check them with existing libraries.
- **Never lost with a change.** The message is saved in the same database transaction as the change, then sent.
- **Retried.** Failures are retried with growing gaps for about a day. After several days of failures the webhook is paused, with a notice on the home screen.
- **Possibly repeated.** A message can arrive twice or out of order. Each has a fixed ID so receivers can skip repeats.
- **Visible.** Settings shows recent deliveries with responses, a resend button and a test button.

Addresses on private networks are blocked by default, so a webhook can't be used to probe the server's internal network. Self-hosters running n8n beside CMessy can allow specific addresses.

## 11. First run

Goal: two clicks to a running app, then a setup that takes a few minutes.

1. **Create the owner account.** On a public address, whoever arrives first could claim the app, so this step asks for the setup code.
2. **First workspace.** Name, logo, colour. Only the name is required.
3. **Languages.** Pick a default, add others.
4. **Channels.** Blog, LinkedIn and Facebook suggested, all editable.
5. **Content types.** Pick templates, start blank, or import Markdown.
6. **Done.** Lands on the home screen with the first entry ready to write.

Steps 2 to 5 run again whenever you add a workspace. You can also copy the setup of an existing one, without its content.

## 12. Hosting

### Version 1

One Docker image that runs anywhere with a permanent disk: your own server, a container host with a volume, or a single AWS Lightsail or EC2 server.

- **Docker:** one `docker run` command, or the included Compose file
- **Deploy button** for a container host that supports volumes
- **Local:** one `npx` command for trying it out

Uploads are kept on disk, so the disk is needed even with PostgreSQL. The app checks at startup and warns clearly if its data folder looks temporary. SQLite installs run one copy of the app at a time.

### After version 1

| Where | Runs as | Database | Files | Scheduled jobs |
|---|---|---|---|---|
| **Vercel** | Functions | Any hosted PostgreSQL | Vercel Blob or S3 | Vercel Cron |
| **AWS, managed:** ECS Express Mode | Container | PostgreSQL on RDS or Aurora | S3 | Built in |

To keep these possible, version 1 reads and writes files through one small storage layer, keeps scheduled jobs in the database, and holds nothing important in memory between requests.

Known limits to plan for on Vercel:

- The free plan runs scheduled jobs at most once a day, so `release.due` and webhook retries could be a day late. It is also limited to personal or non-commercial use.
- Requests are limited to 4.5 MB by default, so uploads must go from the browser straight to storage.
- Preview deployments must never change the production database's structure.

On AWS, the managed setup adds a load balancer and a separate database, which cost money even when idle. AWS App Runner is not a target, because AWS has closed it to new customers.

### Updates

Database changes run automatically when a new version starts, with a lock so that two copies can't run them at once. SQLite installs take a backup first.

## 13. Sign-in and security

**Version 1**

- Email and password, with sessions stored in the database so they can be revoked
- Invitations by copyable link, so email setup isn't needed
- Password reset by a link an admin generates, or a command if the owner is locked out
- Optional SMTP settings, which turn invitations and resets into emails
- Login rate limiting
- An activity log of sign-ins, permission changes, imports and deletions
- Webhook signing keys encrypted in the database

**Later:** two-factor codes, passkeys, Google sign-in, single sign-on.

**Handling untrusted content**

- Formatted text is sanitised before display
- Uploads are checked by content, size-limited, and served so they can't run as scripts
- Zip imports are limited in size and can't write outside their folder

## 14. Roles and permissions

| | Owner | Admin | Editor | Writer | Viewer |
|---|---|---|---|---|---|
| View content | Yes | Yes | Yes | Yes | Yes |
| Create entries | Yes | Yes | Yes | Yes | |
| Edit entries | All | All | All | Own | |
| Mark as sent | Yes | Yes | Yes | | |
| Delete entries, import | Yes | Yes | Yes | | |
| Change types, languages, channels | Yes | Yes | | | |
| Manage people, branding, API tokens, webhooks | Yes | Yes | | | |
| Transfer or delete the workspace | Yes | | | | |

Roles apply per workspace. One person has one account and can be an Admin for one brand and a Viewer for another.

The account created at first run also administers the install: it can add workspaces and change install-wide settings. It can pass that ability to others.

Roles are stored as lists of permissions, and the server checks the permission, never the role name. Custom roles, or limits such as "French only", can then be added without reworking the app.

Every check happens on the server, in the API, so people and tokens go through the same rules.

## 15. White label

Each workspace has its own branding. The install has branding too, used on the shared sign-in page and set from settings or environment variables:

- Name, logo, favicon, colours
- Sign-in page, browser tab, emails
- Names of types, fields and channels
- "Powered by" line, which can be turned off
- Custom domain per workspace, which then shows that brand's own sign-in page

The interface text goes through a translation layer from the start, so the admin itself can be offered in French and other languages.

## 16. Data model

**Shared by the install**

| Table | Holds |
|---|---|
| `users`, `sessions`, `accounts` | Sign-in |
| `workspaces` | Name, address, domain, branding, time zone, default language |
| `members`, `invitations` | Who belongs to which workspace, with which role |
| `install_settings` | Install branding, email server |
| `jobs` | Scheduled work, claimed by one running copy at a time |

**Belonging to a workspace**

| Table | Holds |
|---|---|
| `types` | Name, key, field definitions (JSON), writing guidance |
| `languages`, `channels` | The workspace's lists |
| `entries` | Type, slug, creator, shared field values (JSON) |
| `versions` | Entry, language, per-language values (JSON) |
| `releases` | Version, channel, planned, sent, link, note, channel text |
| `references` | Links between entries, so deletions can warn |
| `revisions` | Earlier copies of entries, for undo |
| `files` | Name, type, size, location |
| `tokens` | Name, access level, hash, expiry, last used |
| `webhooks` | Address, events, limits, signing key |
| `events`, `deliveries` | Messages to send, and the result of each attempt |
| `activity` | Which person or token did what, when |

Field values are stored as JSON keyed by the field's permanent ID. That lets users reshape types without altering database tables. Rich text is stored as Markdown inside those values. Both engines can filter and index values inside JSON; the few places where they differ, such as search, sit behind one small layer.

## 17. Plan

**Phase 1: usable core.** Container, setup, sign-in, workspaces, permissions, types, entries, the editor, languages, channels, release grid. Both database engines are tested from the first migration, and the admin is built on the API.

**Phase 2: in and out.** API tokens and reference, webhooks, Markdown export, import with preview, suggested types, guide for AI agents.

**Phase 3: public release.** Uploads, calendar, branding, custom domains, revisions, backup and restore, published Docker image, deploy button, documentation, final name.

**Later.** S3 and Vercel Blob storage, then Vercel, then managed AWS. An MCP server for AI agents, reminders, more sign-in options, custom roles.

**Hosted version.** Each customer gets their own install with its own database. Hosting then adds sign-up, billing and limits around the same app everyone can self-host, and the backup archive lets customers leave with everything.

## 18. Decisions and open questions

### Decided

| Question | Decision |
|---|---|
| Backend | Our own, built into the app. No dependency on a backend platform |
| Database | SQLite built in, PostgreSQL as the outside option |
| Hosting | Docker in version 1. Vercel, then managed AWS, afterwards |
| Text per channel | Optional. Channels use the main text unless given their own |
| API | Read and write, in version 1 |
| Webhooks | In version 1 |
| Brands per install | Several, separated inside one database |
| Permissions | Five fixed roles, per workspace |
| Markdown | Import and export only, with no folder sync |
| Editor | Visual only. Markdown is never shown |
| Formatting | Only what Markdown can hold, so no colours, font sizes or columns |
| Licence | MIT |

### Open

Only the final name. CMessy is a working name, to be checked for conflicts before the first public release.

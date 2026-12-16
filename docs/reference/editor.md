# The editor

Writing, saving, history, comments and working at the same time.

## Writing

The editor is built on Tiptap, as ours will be. It is visual, with a toolbar, a "/" menu, a small menu on selected text and drag handles for moving blocks.

It handles headings, lists, quotes, code, tables, dividers, images, galleries, video, embeds, raw HTML and reusable sections. Images can be dropped or pasted in. A pasted video link becomes an embed. Anything that would run someone else's script waits for a click before showing a preview.

## How rich text is stored

Text is stored as Portable Text, a public JSON format that describes a document as a list of typed blocks. It isn't Markdown or HTML. The editor has its own internal format, so every open and save converts in both directions.

Three rules protect people's writing:

- **Unknown blocks survive.** A block the editor doesn't understand, perhaps from a removed plugin, shows as a read-only placeholder and is saved back untouched.
- **Blocks keep their identity.** Each block has an ID that stays the same across edits, so comments and history can point at it.
- **The round trip is checked.** Conversion is compared against the original, because a document that changes just by being opened would appear edited.

The API accepts and returns Markdown for rich text, as a convenience for scripts and AI agents. Some block kinds have no Markdown form.

## Saving

- The editor saves two seconds after typing stops. This starts after the first manual save of a new entry.
- Automatic saves replace one another. Saves made by a person are kept as history.
- If a save fails, the text stays on screen with a banner. Leaving the page with unsaved work asks first.

## History

Opening an old version shows it in the normal editor, read-only, with additions highlighted and deletions struck through. A list beside it describes each edit in a short sentence, for example that the title was reworded. Versions are grouped by day and show who made them. Restoring one makes it the new draft and never changes what is live.

They rebuilt this screen. The first version showed the raw stored data side by side, where one changed word marked the whole field as changed. Their reasoning was that people open history to ask one question: what changed?

The newest 50 versions of each entry are kept. Older ones are removed in small batches by a background job.

## Comments for the team

People can comment on an entry, a field, a block or a selected phrase. Comments form threads that can be resolved, can mention someone, and can send email. They are stored apart from the text, so commenting never counts as editing and never reaches a website. A comment on a phrase remembers the words around it, so it can find its place again after edits.

People who can read drafts but not change them can still comment, which makes review possible.

## Two people at once

There are two systems.

**Edit locks** apply whenever live editing is off, unless an administrator turns them off for a type. Opening an entry reserves that language version. Others see who has it, and choose between reading only and taking over. The lock renews while the page is open and expires seven minutes after the last renewal, so a closed laptop doesn't block anyone for long. All times come from the database's clock, because computers' clocks differ.

**Live co-editing** is optional, and people see each other's cursors. It uses Yjs, a library that merges simultaneous edits, with one shared "room" per entry on the server. Rooms save two seconds after the last change and at least every ten seconds. At most 25 browser tabs can join, and entries over 1 MB can't be co-edited.

Co-editing was expensive. It needs a permanent connection that proxies must be set up to pass through, one server process per room, and rules for merging changes that arrive through the API. It also needs a fallback to locks, a clean shutdown that saves open rooms, and a recovery copy for edits that can't be merged. It is one of the largest parts of their core.

## For PocketOrganizer

**Same idea**

- Tiptap, a "/" menu, automatic saving and one history copy per editing session.
- Unknown content becomes a locked block and is saved back untouched.
- Opening an entry never changes it.

**Different on purpose**

- We store Markdown. Files are our way in and out, and one format means one less conversion. The price is fewer block kinds: no galleries, columns or raw layout.
- Version 1 shows who else has the text open and lets the second person choose on a conflict. No locks and no live co-editing. Sending the version marker with each save is enough to prevent lost work.

**Worth adding**

- **Show history in plain words**, with changes marked in the text. Skip the raw comparison entirely.
- **Set a limit on history.** Suggested: the newest 50 per language, plus any copy belonging to a send, which is kept for good.
- **Keep failed saves on screen**, and warn before leaving with unsaved work.
- **Team comments**, after version 1. Viewers should be able to comment too. Nothing needs to change now, but giving blocks stable IDs while editing would help later.

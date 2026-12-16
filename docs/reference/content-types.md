# Content types and fields

How users define what they want to track.

## Where definitions live

Type definitions are rows in the database, not code. One table lists the types and another lists each type's fields. Admins change them in the interface, through the API or with an AI agent, and the change applies at once.

Each type then gets **its own database table with a real column per field**. A "posts" type with a price field has a numeric price column. The alternative, which we chose, is to store all field values together as JSON.

| | A table per type | Values as JSON (ours) |
|---|---|---|
| Sorting and filtering on any field | Fast, with ordinary indexes | Needs an index on an expression, or a scan |
| Database checks the value's kind | Yes | No, the app must |
| Adding a field | Changes the database's structure while running | Changes one row |
| Changing a field's kind | Refused; the user makes a new field | Convert the values in the app |
| Deleting a field | Destroys its data at once | Can hide it and keep the values |
| Differences between database engines | Many, in every structural change | Few |
| Moving to another database | Must rebuild every table first | Copy rows |

The reference app pays for its choice with a lot of supporting code: safe handling of table names, recovering tables that lost their definition, and keeping structure and definitions in step when one of them fails.

## What a type has

- A name, a singular name, a description and an icon
- Which field is the title and which is the main date
- Which fields show as columns in the list, and the default sort order
- A place in the navigation, with optional grouping, and an option to hide it
- A web address pattern for its entries
- Switches for optional features: history, search, scheduling, comments, edit locks and search engine settings
- A note of where it came from: made by hand, by a template, by an import or by a plugin

## Field kinds

Short text, long text, rich text, web address, number, whole number, toggle, date and time, single choice, multiple choice, image, file, reference to another entry, raw JSON, slug, repeater (a list of small groups of fields) and blocks (a page built from predefined sections).

Every field has a label, a key, help text, required, unique, default value, limits (length, range or pattern), whether it varies by language, whether it is searchable and whether it is indexed for filtering.

Details worth knowing:

- **Dates with times** must say which time zone they are in, and are stored in UTC. The picker uses the site's time zone. Plain calendar dates, such as a birthday, should be stored as text, because converting them to UTC can move them to the day before.
- **Web addresses** refuse schemes that can run code in a browser.
- **Choices** are plain text. The stored value is also the label people see, so rewording an option doesn't update entries that already use it.
- **References** can hold one or many entries, in order. Links are stored in their own table and point at the entry as a whole, not at one translation, so all languages share them.

## Relationships

A reference isn't owned by one field. An administrator first defines a relationship between two types, such as posts and authors, with a name for each side and a limit on how many entries each side can link. A field on either type can then show and edit the same set of links. The post lists its authors, the author lists their posts, and the two can't disagree.

- The two types are fixed once the relationship exists. The names and limits can change.
- Lowering a limit keeps existing links, but the next save must fit the new limit.
- Changing links on a published entry waits in the draft like any other edit.
- Deleting a relationship removes its links and the fields on both sides. The confirmation lists them.
- Lists can't be filtered or searched by a reference.

## Validation

Rules are built from the field definitions when they are needed, so there is one source of truth. The same rules apply to the interface, the API, imports and AI agents. An unknown field name is an error, not something to ignore. Forms show the problem beside the field, and a live character count when there is a limit.

## Changing a type later

- **Adding** a field is always allowed.
- **Relabelling, reordering** and changing limits are allowed.
- Changing the **kind**, whether it is **unique**, or whether it **varies by language** is refused when it would need a rebuild. The documented route is to add a new field, copy the data across and remove the old one.
- **Removing** a field or type deletes its data immediately. The interface warns first and says what will be lost.

## Starter templates

A starter is one JSON file with types, settings and sample entries. It is applied once during setup. Running it again skips whatever already exists. The setup wizard offers sample content, an empty start or an import.

A command can also write TypeScript definitions from the live types, so a website's code knows the shape of the content.

## For PocketOrganizer

**Same idea**

- Types are data, editable in the interface, with one set of validation rules used everywhere.
- References point at the entry, not at one language.
- Unknown field names are reported, never dropped silently.

**Different on purpose**

- Values are stored as JSON under each field's permanent ID. It suits swapping databases, renaming safely and removing fields without losing data.
- Changing a field's kind is possible, with a preview of which values won't convert.
- Every field can be filtered, sorted and grouped, links included, with nothing to mark in advance. JSON storage makes this harder for us, so phase 1 tests it with 10,000 entries.
- Links work in both directions without setting up a relationship first.
- Fields can be running, and any single entry can have extra fields. They have neither.
- No repeater or page-building blocks. Page layouts don't survive a trip through Markdown files, and running fields cover most lists of values.

**Worth adding**

- **Store plain dates as text**, never as a moment in time.
- **Let each type choose its title field and main date.** The list, calendar and links between entries all need them.
- **Keep choice values separate from labels**, so an option can be reworded without touching old entries.


# Admin interface

What people see, and the habits that keep it consistent.

## Layout

A sidebar lists the content types, then the calendar, files, people and settings. A top bar shows where you are and how to go up a level. The dashboard shows counts, recent changes and what is scheduled. [Calendar and dashboard](calendar-and-dashboard.md) has the details.

Two changes came from watching it being used:

- **One way to go up.** Every screen had its own back link, and no two matched. They replaced them all with the same trail at the top.
- **Personal layout.** People can reorder and hide sidebar items. The choice is saved to their account, after an earlier version kept it in one browser only.

A command palette opens with Cmd+K or Ctrl+K, finds entries and jumps to any screen.

## Lists

Each type has a table with its chosen columns, sorting, filters, search and paging. Rows have a menu for edit, duplicate, view and trash. Several can be selected to publish, trash or tag together. A separate tab shows the trash.

Changes to a list wait for the server before the confirmation closes, so errors appear where the person is looking.

## The entry screen

The text is in the middle, with a settings panel at the side for state, schedule, language versions, author, categories and history. The panel can be resized and its sections reordered. On a phone it becomes a sheet that slides up. Save and publish always stay visible.

## Habits worth copying

- **Standard parts.** Buttons, inputs and dialogs always come from one component set, never built per screen. Colours are named by purpose, so dark mode works by itself.
- **Every confirmation works the same way**, and shows the server's actual reason when something fails.
- **No empty result when access is missing.** A "not allowed" answer must never look like an empty list.
- **Languages.** All text goes through translation, with plurals handled properly and no sentences glued together from pieces. Over 40 languages are included. A test language with altered letters makes missed text stand out.
- **Right to left.** Spacing is written as "start" and "end", never "left" and "right", so Arabic and Hebrew work without separate styles.
- **Keyboard and screen readers.** Dragging always has a keyboard alternative, results are announced, and focus returns to a sensible place after a dialog closes.
- **Waiting.** Layouts keep their size while loading, so nothing jumps.

## First visit

A welcome message appears once, then stays away. Empty lists explain what the thing is for and offer a button to make the first one.

## Branding

The admin can have its own name, logo and favicon. Colours can't be changed there, and this is set in the site's code.

## For PocketOrganizer

**Same idea**

- A component set with named colours, which is also what makes our white labelling possible.
- All text goes through a translation layer from the start.
- Works on a phone, by keyboard and with a screen reader.

**Different on purpose**

- Our home screen is made of widgets that each person arranges, such as lists of their things, not totals.
- An entry centres on its fields and log. The grid of languages and channels appears only for types that are sent.
- Views can be saved, with their own filters, grouping and columns.
- Branding is in settings and includes colours and the sign-in page.
- French is the only second language planned.

**Worth adding**

- **Command palette**, after version 1 works. It is a small amount of work, and people with many entries will use it often.
- **Actions on several entries**: plan, mark as sent, hold and trash. "Mark these 12 as sent on LinkedIn" is a natural need for a tracker.
- **Duplicate an entry**, without its sends.
- **"Start" and "end" spacing from the first screen.** It costs nothing now and a lot later.
- **A test language** to find untranslated text.

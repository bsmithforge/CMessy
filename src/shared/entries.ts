// What the API says about entries, for the server and the interface alike.

import type { Kind } from './types.ts'
import type { GroupValue } from './views.ts'

/** Values by the key of their field. Empty ones are left out. */
export type Values = Record<string, unknown>

/** A field that only one entry has. */
export interface ExtraField {
  id: string
  name: string
  kind: Kind
  unit?: string
  /** Missing while it is empty. */
  value?: unknown
}

/** Kinds that need no settings. Formatted text and choices belong to a type. */
export const extraKinds = [
  'text',
  'long_text',
  'number',
  'toggle',
  'date',
  'date_time',
  'tags',
  'link',
  'url',
  'email',
  'phone',
] as const satisfies Kind[]

/** What a link points at. */
export interface Linked {
  id: string
  /** The ID of its type. */
  type: string
  title: string
  trashed: boolean
}

/** Who did something, and when. */
export interface Trace {
  at: string
  by: { id: string; name: string }
}

export interface Entry {
  id: string
  /** The ID of its type. */
  type: string
  /** Its short name in files and the API. */
  key: string
  title: string
  values: Values
  /** Everything its links point at. Entries you can't see are only counted, under "other". */
  linked: Linked[]
  /** Send it back when changing this entry. */
  marker: string
  added: Trace
  changed: Trace
  /** When it was put in the trash. */
  trashed?: string
  /** Fields that only this one has. */
  extra: ExtraField[]
}

/** An entry in a list. Formatted text is left out. In groups by tag, it is there once for each of its tags. */
export interface ListedEntry extends Entry {
  group?: GroupValue
}

export interface SearchResult extends Linked {
  /** Where the words are, unless its title has them all. */
  found?: { field: string; text: string } | undefined
}

/** Something that links to an entry, and the names of the fields it does that with. */
export interface LinkBack extends Linked {
  fields: string[]
}

/** How long deleted entries can still be brought back. */
export const daysInTrash = 30

/** Writing counts as one session until nothing changed for this long. */
export const sessionMinutes = 30

export const mostExtra = 50

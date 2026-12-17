// What the API says about earlier versions of an entry.

import type { Entry, ExtraField, Linked, Trace, Values } from './entries.ts'
import type { Kind } from './types.ts'

/** How many versions are kept of each entry. Older ones are removed after a while. */
export const mostVersions = 50

/** What happened to one field. */
export interface Change {
  /** The ID of the field, and what it is called now. */
  id: string
  name: string
  kind: Kind
  unit?: string
  /** Whether only this entry has the field. */
  extra?: true
  how: 'added' | 'removed' | 'changed' | 'renamed'
  /** Left out for long texts. Those are compared word by word when someone opens the version. */
  was?: unknown
  now?: unknown
}

export interface VersionItem extends Trace {
  id: string
  /**
   * "aside" is what someone wrote while somebody else changed the same, and then gave up.
   * "earliest" is the oldest one there is, when it isn't known what was there before.
   */
  kind: 'added' | 'changed' | 'restored' | 'aside' | 'earliest'
  /** When this person started, and "at" is when they stopped. */
  since: string
  /** When the version ended that this one brought back. */
  from?: string
  changes: Change[]
}

export interface History {
  /** What the entry is called now, and the ID of its type. */
  title: string
  type: string
  items: VersionItem[]
  next: null
  /** Whether there were more once. */
  isCut: boolean
  linked: Linked[]
}

interface Written {
  values: Values
  extra: Omit<ExtraField, 'last'>[]
}

/** An entry as it was when someone stopped working on it. Running fields are in the log instead. */
export interface Version extends VersionItem, Written, Pick<Entry, 'title' | 'linked' | 'files'> {
  /** What it said before. Missing if that isn't known, or if there was nothing. */
  was?: Written
  /** The ID of its type. */
  type: string
  /** Whether it still says this. */
  isNow: boolean
  /** Whether you can bring it back. */
  mayRestore: boolean
  /** Of the entry now. Send it back when restoring. */
  marker: string
}

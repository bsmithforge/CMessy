// What people put on their home screen.

import type { Trace } from './entries.ts'

export const mostWidgets = 20

export type Widget = {
  id: string
  /** Takes the whole width. The others stand side by side where there is room. */
  wide?: boolean | undefined
} & (
  | {
      kind: 'list'
      /** The IDs of a type and one of its views. */
      type: string
      view?: string | undefined
    }
  | { kind: 'recent' }
)
export type WidgetKind = Widget['kind']

export interface Home {
  /** Nothing until this person has arranged their own. */
  widgets: Widget[] | null
}

/** What can be told about an entry that changed. Anything else in the record of activity is for others. */
export const changes = [
  'entry_added',
  'entry_changed',
  'entry_restored',
  'version_restored',
  'log_added',
  'log_corrected',
] as const

export interface RecentChange extends Trace {
  /** Of the entry. */
  id: string
  title: string
  type: string
  action: (typeof changes)[number]
}

/** What a home screen has until someone arranges it: what they keep most of, and what changed lately. */
export function startingWidgets(types: { id: string; entries: number }[]): Widget[] {
  const used = types.filter(each => each.entries > 0)
  const lists = (used.length ? used.toSorted((a, b) => b.entries - a.entries) : types).slice(0, 4)
  return [
    ...lists.map(({ id }) => ({ id, kind: 'list' as const, type: id })),
    // Without a list beside it, half a line would look as if something were missing.
    ...(used.length ? [{ id: 'recent', kind: 'recent' as const, ...(lists.length % 2 ? {} : { wide: true }) }] : []),
  ]
}

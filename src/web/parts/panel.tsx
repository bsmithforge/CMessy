// The surfaces that things lie on. They look the same everywhere, and a theme finds them by these names.

import { cn } from 'cn'

const kinds = {
  /** Something to read or to fill in. */
  box: 'rounded-xl border bg-card p-4',
  /** Lines below each other. */
  list: 'divide-y rounded-xl border bg-card',
  /** Leads somewhere as a whole. */
  tile: 'rounded-xl border bg-card p-4 outline-none hover:border-ring focus-visible:ring-2 focus-visible:ring-ring',
  /** One thing inside a form, between its fields. */
  row: 'rounded-lg border bg-card p-3',
  /** Stays in view at the bottom for as long as there is something to do. */
  bar: 'sticky bottom-4 z-20 flex flex-wrap items-center gap-2 rounded-xl border bg-card p-3 shadow-lg',
  /** Says that there is nothing here yet, and what to do about it. */
  empty: 'flex flex-col items-start gap-3 rounded-xl border border-dashed p-8',
}

/** Turns any element into a panel: <ul {...panel('list')}> */
export const panel = (kind: keyof typeof kinds, className?: string) => ({
  'data-slot': 'panel',
  'data-kind': kind,
  className: cn(kinds[kind], className),
})

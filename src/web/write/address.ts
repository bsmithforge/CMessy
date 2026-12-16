// Understands the address that someone types, pastes or copies for a link.

import { rules } from '../../shared/fields/index.ts'
import { linkedEntry, linkToEntry, safeAddress } from '../../shared/text/links.ts'
import type { Field } from '../../shared/types.ts'

/** In the one form that is saved, or nothing when it isn't an address. The start of one can be left out. */
export function addressFrom(typed: string): string | undefined {
  const text = typed.trim()
  // Someone may copy the address of an entry from their browser.
  const own = URL.parse(text, location.origin)
  const [, id] = /^\/entries\/([0-9a-f-]{36})$/.exec(own?.origin === location.origin ? own.pathname : '') ?? []
  if (id) return linkToEntry(id)
  if (/^entry:/.test(text)) return linkedEntry(text) && text
  // Before looking for an email address, which may start with "mailto:" as well.
  if (/^(mailto|tel):/i.test(text)) return safeAddress(text)
  if (rules.email.check(text, {} as Field, 'UTC')) return `mailto:${text}`
  return rules.url.check(text, {} as Field, 'UTC') as string | undefined
}

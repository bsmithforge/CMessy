import type { Rules } from './rules.ts'
import { sortText } from './rules.ts'

/** Characters that can't be seen and only cause trouble, such as those that end a file. */
// biome-ignore lint/suspicious/noControlCharactersInRegex: these are exactly the ones to find
export const unseen = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g

const tidy = (text: string) => text.replace(unseen, '').replace(/\r\n?/g, '\n').trim()

export const text: Rules<string> = {
  expected: 'one line with up to 500 characters',
  check: value => {
    const line = typeof value === 'string' ? tidy(value) : undefined
    return line !== undefined && line.length <= 500 && !line.includes('\n') ? line : undefined
  },
  toText: value => value,
  fromText: value => value,
  sort: sortText,
}

export const longText: Rules<string> = {
  expected: 'text with up to 100,000 characters',
  check: value => (typeof value === 'string' && value.length <= 100_000 ? tidy(value) : undefined),
  toText: value => value,
  fromText: value => value,
}

export const url: Rules<string> = {
  expected: 'a web address, such as https://example.com',
  check: value => {
    if (typeof value !== 'string' || value.length > 2000) return undefined
    const typed = tidy(value)
    // People leave the start out. Anything else before the colon could run as a script when clicked.
    const address = /^[a-z][a-z0-9+.-]*:(?!\d)/i.test(typed) ? typed : `https://${typed}`
    const parsed = /\s/.test(address) ? null : URL.parse(address)
    const isSite = parsed && /^https?:$/.test(parsed.protocol) && /^localhost$|[.:]/.test(parsed.hostname)
    return isSite ? address : undefined
  },
  toText: value => value,
  fromText: value => value,
  sort: value => sortText(value.replace(/^https?:\/\/(www\.)?/i, '')),
}

export const email: Rules<string> = {
  expected: 'an email address, such as sam@example.com',
  check: value =>
    typeof value === 'string' && value.length <= 254 && /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(tidy(value))
      ? tidy(value)
      : undefined,
  toText: value => value,
  fromText: value => value,
  sort: sortText,
}

export const phone: Rules<string> = {
  // Kept as it was typed, because every country writes them differently.
  expected: 'a phone number',
  check: value => {
    const typed = typeof value === 'string' ? tidy(value) : ''
    const fits = /^\+?[\d\s().\-/#*]{3,40}( ?(x|ext\.?) ?\d{1,8})?$/i.test(typed)
    return fits && typed.replace(/\D/g, '').length >= 3 ? typed : undefined
  },
  toText: value => value,
  fromText: value => value,
  sort: value => value.replace(/[^\d+]/g, ''),
}

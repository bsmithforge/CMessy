// Short names for files, addresses and the API, made from what people type.

// Letters that are more than a plain letter with an accent.
const letters: Record<string, string> = { ß: 'ss', æ: 'ae', œ: 'oe', ø: 'o', ł: 'l', đ: 'd', ð: 'd', þ: 'th', ı: 'i' }

/** Removes capitals and accents, so that "Élan" and "elan" count as the same. */
export const plain = (text: string) =>
  text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[ßæœøłđðþı]/g, letter => letters[letter]!)

/** "Arrival date" becomes "arrival_date". Empty if nothing in the name can be used. */
export function makeKey(name: string, between: '-' | '_') {
  const key = plain(name)
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, between)
    .slice(0, 60)
  return key.replace(/^[-_]+|[-_]+$/g, '')
}

/** Adds a number if the key is taken: "sam-lee" becomes "sam-lee-2". */
export function freeKey(key: string, taken: Iterable<string>, between: '-' | '_') {
  const all = new Set(taken)
  if (!all.has(key)) return key
  for (let number = 2; ; number++) if (!all.has(`${key}${between}${number}`)) return `${key}${between}${number}`
}

/** Starts with a letter, so that a key never looks like a number or an ID. */
export const isKey = (text: string) => isEntryKey(text) && /^[a-z]/.test(text)

/** Entries are named after their title, which can start with a digit. */
export const isEntryKey = (text: string) => /^[a-z0-9]+([-_][a-z0-9]+)*$/.test(text) && text.length <= 60

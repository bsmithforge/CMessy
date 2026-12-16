// A pretend language for testing. It is longer than English, as many languages are,
// and has accents everywhere.

const accents: Record<string, string> = {
  a: 'á',
  c: 'ç',
  d: 'ð',
  e: 'é',
  g: 'ğ',
  i: 'î',
  l: 'ļ',
  n: 'ñ',
  o: 'ô',
  r: 'ř',
  s: 'š',
  t: 'ţ',
  u: 'û',
  y: 'ý',
  z: 'ž',
}

export function pretend<T>(text: T): T {
  if (typeof text !== 'string')
    return Object.fromEntries(Object.entries(text as object).map(([name, value]) => [name, pretend(value)])) as T
  // Names in {{braces}} and <tags> are filled in later, so they stay as they are.
  const changed = text
    .split(/(\{\{.*?\}\}|<.*?>)/)
    .map((part, i) => (i % 2 ? part : part.replace(/[a-z]/g, letter => accents[letter] ?? letter)))
    .join('')
  return `⟦${changed}${'·'.repeat(Math.ceil(text.length * 0.35))}⟧` as T
}

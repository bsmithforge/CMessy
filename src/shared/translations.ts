// What something says in other languages. Every kind of text is translated in this one way.

import type { Problem } from './errors.ts'

/** By the code of a language, then by part, such as { fr: { name: 'Chanson' } }. The original stays where it was. */
export type Translations = Record<string, Record<string, string>>

/** What a part says in a language, or the original where it has no translation. */
export function translated<T extends { translations?: Translations | undefined }>(
  thing: T,
  part: keyof T & string,
  language: string | undefined,
): string {
  return (language && thing.translations?.[language]?.[part]) || String(thing[part] ?? '')
}

/** What a part says in every language: the original first, then each translation. Search looks through all. */
export function everyWay<T extends { translations?: Translations | undefined }>(thing: T, part: keyof T & string) {
  const all = [String(thing[part] ?? ''), ...Object.values(thing.translations ?? {}).map(each => each[part] ?? '')]
  return all.filter(Boolean)
}

/**
 * Adds what was sent to what was there. An empty part takes its translation away. A language that
 * isn't sent stays as it was, also one that was removed from the list, in case it comes back.
 */
export function mergeTranslations(before: Translations | undefined, sent: Translations | undefined): Translations {
  const after: Translations = structuredClone(before ?? {})
  for (const [language, parts] of Object.entries(sent ?? {})) {
    const mine = { ...after[language] }
    for (const [part, text] of Object.entries(parts)) {
      if (text.trim()) mine[part] = text.trim()
      else delete mine[part]
    }
    if (Object.keys(mine).length) after[language] = mine
    else delete after[language]
  }
  return after
}

/** The languages that were sent but aren't the place's. */
export const strangers = (sent: Translations | undefined, languages: string[]) =>
  Object.keys(sent ?? {}).filter(each => !languages.includes(each))

export const isTranslated = (translations: Translations | undefined) => Object.keys(translations ?? {}).length > 0

/** Translations can only be in the place's languages. */
export const checkTranslations = (sent: Translations | undefined, languages: string[], at: string): Problem[] =>
  strangers(sent, languages).map(code => ({
    code: 'invalid_value',
    field: `${at}.${code}`,
    message: `There is no language "${code}" here. Add it to the languages first.`,
  }))

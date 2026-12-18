// The languages a place writes in. Each is known by its code, and its name comes from the browser.

export interface Languages {
  /** Their codes, such as "en" or "pt-BR", in order. */
  languages: string[]
  /** The one shown first, and that new types start in. */
  language: string
}

export const mostLanguages = 50

/** The usual way to write a code, such as "pt-BR" for "pt-br", or nothing for what isn't one. */
export function codeOf(code: string): string | undefined {
  // A language has two or three letters. Four are kept for the future, and more are rare names of their own.
  if (!/^[a-z]{2,3}(-[a-z0-9]{1,8})*$/i.test(code)) return undefined
  try {
    return Intl.getCanonicalLocales(code)[0]
  } catch {
    return undefined
  }
}

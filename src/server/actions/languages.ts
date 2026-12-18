// The languages a place writes in.

import type { Problem } from '../../shared/errors.ts'
import { codeOf, type Languages } from '../../shared/languages.ts'
import { levelFor, needs, type Person } from '../access.ts'
import { record } from '../data/activity.ts'
import { save } from '../data/database.ts'
import { writeLanguages } from '../data/languages.ts'
import { listTypes } from '../data/types.ts'
import type { Tools } from '../tools.ts'
import { refuse } from './types.ts'

export const languagesOf = ({ brand }: Person): Languages => ({ languages: brand.languages, language: brand.language })

/** Sets them in order. One that is left out keeps its text, hidden, until it is added again. */
export async function setLanguages({ db }: Tools, person: Person, input: Languages): Promise<Languages> {
  needs(person, 'types')
  return save(db, async db => {
    const problems: Problem[] = []
    const wrong = (field: string, message: string, code: Problem['code'] = 'invalid_value') =>
      problems.push({ code, field, message })
    const languages = input.languages.map((each, i) => {
      const code = codeOf(each)
      if (!code) wrong(`languages.${i}`, `"${each}" isn't the code of a language, such as "fr" or "pt-BR".`)
      return code ?? each
    })
    if (new Set(languages).size < languages.length) wrong('languages', 'A language is there twice.', 'already_exists')
    const language = codeOf(input.language) ?? input.language
    if (!languages.includes(language)) wrong('language', 'The default language has to be one of them.')
    const removed = person.brand.languages.filter(each => !languages.includes(each))
    const types = await listTypes(db, person.brand.id)
    for (const code of removed) {
      const written = types.filter(each => each.language === code)
      const seen = written.filter(each => levelFor(person, each.id) !== 'none').map(each => each.plural)
      if (written.length)
        wrong(
          'languages',
          seen.length
            ? `${seen.join(', ')} ${seen.length > 1 ? 'are' : 'is'} first written in "${code}". Change that first.`
            : `A type is first written in "${code}". Change that first.`,
        )
    }
    refuse(problems)
    await writeLanguages(db, person.brand.id, languages, language)
    const before = languagesOf(person)
    if (before.language !== language || before.languages.join() !== languages.join())
      await record(db, {
        action: 'settings_changed',
        brand: person.brand.id,
        user: person.id,
        details: { changed: ['languages'] },
      })
    return { languages, language }
  })
}

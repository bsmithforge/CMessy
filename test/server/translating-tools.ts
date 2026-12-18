// What the tests of writing in more than one language share.

import { expect } from 'vitest'
import type { Database } from '../../src/server/data/database.ts'
import type { Entry } from '../../src/shared/entries.ts'
import type { EntryType } from '../../src/shared/types.ts'
import { type Browser, setUpInstall } from './browser.ts'
import { makeType } from './history-tools.ts'

export const fields = [
  { name: 'Name', kind: 'text', title: true },
  { name: 'Code', kind: 'text' },
  { name: 'Blurb', kind: 'long_text' },
  { name: 'Body', kind: 'rich_text' },
]
const query = (language?: string) => (language ? `?language=${language}` : '')

/** A place that writes in English, French and German, and a type that shows them. */
export async function setUp(db: Database) {
  const install = await setUpInstall(db)
  const { owner } = install
  const set = await owner.ask('PUT', '/languages', { languages: ['en', 'fr', 'de'], language: 'en' })
  expect(set.status).toBe(200)
  const type = await makeType(owner, { name: 'Doc', plural: 'Docs', languages: true, fields })
  const read = async (id: string, language?: string) =>
    (await owner.ask('GET', `/entries/${id}${query(language)}`)).json as Entry
  /** Saves as the entry stands in that language now, and says what is wrong if it can't. */
  const save = async (id: string, values: object, language?: string, more: object = {}) => {
    const { marker } = await read(id, language)
    const { status, json, codes } = await owner.ask('PATCH', `/entries/${id}${query(language)}`, {
      ...{ marker, values },
      ...more,
    })
    if (status !== 200) throw new Error(`Not saved: ${status} ${codes}`)
    return json as Entry
  }
  const make = async (values: object) => {
    const { status, json, codes } = await owner.ask('POST', '/entries', { type: type.id, values })
    if (status !== 201) throw new Error(`Not added: ${status} ${codes}`)
    return json as Entry
  }
  const retype = async (changes: object) => {
    const now = (await owner.ask('GET', `/types/${type.id}`)).json as EntryType
    const answer = await owner.ask('PATCH', `/types/${type.id}`, { marker: now.marker, ...changes })
    return answer
  }
  /** Makes a field vary between languages or not, by its key. */
  const vary = async (key: string, perLanguage: boolean) => {
    const now = (await owner.ask('GET', `/types/${type.id}`)).json as EntryType
    const sent = now.fields.map(each => (each.key === key ? { ...each, perLanguage } : each))
    const answer = await retype({ fields: sent })
    if (answer.status !== 200) throw new Error(`Not set: ${answer.codes}`)
    return answer.json as EntryType
  }
  return { ...install, db, type, read, save, make, retype, vary }
}
export type World = Awaited<ReturnType<typeof setUp>>
export const asked = (who: Browser, id: string, language: string) => who.ask('GET', `/entries/${id}${query(language)}`)

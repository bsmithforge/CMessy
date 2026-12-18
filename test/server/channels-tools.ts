// What the tests of channels and the grid share.

import { expect } from 'vitest'
import type { Database } from '../../src/server/data/database.ts'
import type { Channel, Grid, Release } from '../../src/shared/sending.ts'
import type { EntryType } from '../../src/shared/types.ts'
import { type Browser, setUpInstall } from './browser.ts'
import { makeType } from './history-tools.ts'

export const fields = [
  { name: 'Name', kind: 'text', title: true },
  { name: 'Body', kind: 'long_text' },
]

export async function makeChannel(who: Browser, input: object): Promise<Channel> {
  const { status, json, codes } = await who.ask('POST', '/channels', input)
  if (status !== 201) throw new Error(`Channel not made: ${status} ${codes}`)
  return json
}

export const channelsOf = async (who: Browser) => (await who.ask('GET', '/channels')).json.items as Channel[]

export async function changeChannel(who: Browser, id: string, change: object) {
  const now = (await channelsOf(who)).find(each => each.id === id)!
  return who.ask('PATCH', `/channels/${id}`, { marker: now.marker, ...change })
}

export const typeOf = async (who: Browser, id: string) => (await who.ask('GET', `/types/${id}`)).json as EntryType

export async function changeType(who: Browser, id: string, change: object) {
  const now = await typeOf(who, id)
  return who.ask('PATCH', `/types/${id}`, { marker: now.marker, ...change })
}

/** A place with English and French, two channels, and a type that sends in both of them. */
export async function setUp(db: Database) {
  const install = await setUpInstall(db)
  const { owner, add } = install
  expect((await owner.ask('PUT', '/languages', { languages: ['en', 'fr'], language: 'en' })).status).toBe(200)
  const blog = await makeChannel(owner, { name: 'Blog' })
  const social = await makeChannel(owner, { name: 'Social', formatted: false })
  const type = await makeType(owner, {
    ...{ name: 'Post', plural: 'Posts', languages: true, sending: true },
    channels: [{ id: blog.id }, { id: social.id }],
    fields,
  })
  const make = async (values: object = { name: 'Hello' }, of: EntryType = type) => {
    const { status, json, codes } = await owner.ask('POST', '/entries', { type: of.id, values })
    if (status !== 201) throw new Error(`Not added: ${status} ${codes}`)
    return json as { id: string }
  }
  const grid = async (who: Browser, id: string) => who.ask('GET', `/entries/${id}/releases`)
  const gridOf = async (who: Browser, id: string) => (await grid(who, id)).json as Grid
  /** Changes a cell as it stands now. */
  const plan = async (who: Browser, id: string, language: string, channel: string, body: object, marker?: number) => {
    const now =
      marker ??
      (await gridOf(owner, id)).releases.find(r => r.language === language && r.channel === channel)?.marker ??
      0
    return who.ask('PATCH', `/entries/${id}/releases/${language}/${channel}`, { marker: now, ...body })
  }
  const cell = async (id: string, language: string, channel: string) =>
    (await gridOf(owner, id)).releases.find(r => r.language === language && r.channel === channel) as
      | Release
      | undefined
  return { ...install, db, blog, social, type, make, grid, gridOf, plan, cell, add }
}
export type World = Awaited<ReturnType<typeof setUp>>

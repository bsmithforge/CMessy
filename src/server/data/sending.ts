// Channels, and the releases of each entry.

import { sql } from 'kysely'
import type { Channel, Release } from '../../shared/sending.ts'
import type { Database } from './database.ts'
import { newId } from './ids.ts'
import { readJson } from './tables.ts'

/** Every channel of a place, also those that were removed, in the order they were added. */
export async function listChannels(db: Database, brand: string): Promise<Channel[]> {
  const rows = await db
    .selectFrom('channels')
    .select(['id', 'name', 'translations', 'languages', 'formatted', 'marker', 'removed_at'])
    .where('brand_id', '=', brand)
    .orderBy('id')
    .execute()
  return rows.map(each => ({
    id: each.id,
    name: each.name,
    translations: readJson(each.translations),
    languages: readJson(each.languages),
    formatted: each.formatted === 1,
    removed: each.removed_at !== null,
    marker: each.marker,
  }))
}

type Content = Pick<Channel, 'name' | 'translations' | 'languages' | 'formatted'>
const columns = ({ name, translations, languages, formatted }: Content) => ({
  name,
  translations: JSON.stringify(translations),
  languages: JSON.stringify(languages),
  formatted: formatted ? 1 : 0,
})

export async function addChannel(db: Database, brand: string, channel: Content) {
  const id = newId()
  await db
    .insertInto('channels')
    .values({ id, brand_id: brand, ...columns(channel), marker: 1, created_at: new Date().toISOString() })
    .execute()
  return id
}

/** Returns false when someone else changed it first. */
export async function changeChannel(db: Database, brand: string, { id, marker, removed, ...channel }: Channel) {
  const { numUpdatedRows } = await db
    .updateTable('channels')
    .set({
      ...columns(channel),
      // A channel that stays removed keeps the time it was removed.
      removed_at: removed ? sql<string>`coalesce(removed_at, ${new Date().toISOString()})` : null,
      marker: marker + 1,
    })
    .where('brand_id', '=', brand)
    .where('id', '=', id)
    .where('marker', '=', marker)
    .executeTakeFirst()
  return numUpdatedRows > 0n
}

/** A release as it is stored, with its language as a key. See languages.ts. */
export interface StoredRelease extends Omit<Release, 'changed'> {
  changed: { at: string; by: { id: string; name: string } }
}

/** The releases of an entry that someone changed, with their language as it is stored. */
export async function readReleases(db: Database, entry: string): Promise<StoredRelease[]> {
  const rows = await db
    .selectFrom('releases')
    .innerJoin('users', 'users.id', 'releases.changed_by')
    .select(['language', 'channel_id', 'going', 'planned_on', 'planned_at', 'hold', 'text', 'marker'])
    .select(['changed_at', 'changed_by', 'users.name as by'])
    .where('entry_id', '=', entry)
    .orderBy('channel_id')
    .orderBy('language')
    .execute()
  return rows.map(each => ({
    language: each.language,
    channel: each.channel_id,
    going: each.going === 1,
    planned: each.planned_on ? { day: each.planned_on, ...(each.planned_at ? { at: each.planned_at } : {}) } : null,
    hold: each.hold === 1,
    text: each.text,
    marker: each.marker,
    changed: { at: each.changed_at, by: { id: each.changed_by, name: each.by } },
  }))
}

/**
 * Stores a release, with its language as a key. Returns false when someone else changed it first,
 * or added it when it wasn't there yet.
 */
export async function writeRelease(
  db: Database,
  brand: string,
  entry: string,
  { language, channel, going, planned, hold, text, marker }: Omit<Release, 'changed'>,
  by: string,
) {
  const values = {
    going: going ? 1 : 0,
    planned_on: planned?.day ?? null,
    planned_at: planned?.at ?? null,
    hold: hold ? 1 : 0,
    text,
    marker: marker + 1,
    changed_by: by,
    changed_at: new Date().toISOString(),
  }
  if (marker === 0) {
    const added = await db
      .insertInto('releases')
      .values({ brand_id: brand, entry_id: entry, language, channel_id: channel, ...values })
      .onConflict(conflict => conflict.columns(['entry_id', 'language', 'channel_id']).doNothing())
      .executeTakeFirst()
    return (added.numInsertedOrUpdatedRows ?? 0n) > 0n
  }
  const { numUpdatedRows } = await db
    .updateTable('releases')
    .set(values)
    .where('entry_id', '=', entry)
    .where('language', '=', language)
    .where('channel_id', '=', channel)
    .where('marker', '=', marker)
    .executeTakeFirst()
  return numUpdatedRows > 0n
}

/** So that a restored entry can't go out by surprise. */
export async function clearPlans(db: Database, entry: string) {
  await db
    .updateTable('releases')
    .set(({ eb }) => ({ planned_on: null, planned_at: null, marker: eb('marker', '+', 1) }))
    .where('entry_id', '=', entry)
    .where('planned_on', 'is not', null)
    .execute()
}

import type { Kysely } from 'kysely'
import { json } from '../column-types.ts'

export async function up(db: Kysely<unknown>) {
  // The places things are sent. One that is removed keeps everything, hidden, in case it comes back.
  await db.schema
    .createTable('channels')
    .addColumn('id', 'text', column => column.primaryKey())
    .addColumn('brand_id', 'text', column => column.notNull().references('brands.id').onDelete('cascade'))
    .addColumn('name', 'text', column => column.notNull())
    .addColumn('translations', json(db), column => column.notNull().defaultTo('{}'))
    // The codes of the languages it takes. Empty for all of them.
    .addColumn('languages', json(db), column => column.notNull().defaultTo('[]'))
    .addColumn('formatted', 'integer', column => column.notNull())
    .addColumn('marker', 'integer', column => column.notNull())
    .addColumn('created_at', 'text', column => column.notNull())
    .addColumn('removed_at', 'text')
    .execute()

  // Whether a type sends, and its usual channels in order, each with the time from which it counts.
  const types = () => db.schema.alterTable('types')
  await types()
    .addColumn('sending', 'integer', column => column.notNull().defaultTo(0))
    .execute()
  await types()
    .addColumn('channels', json(db), column => column.notNull().defaultTo('[]'))
    .execute()

  // One entry, in one language, headed for one channel. Kept only once someone changed something.
  await db.schema
    .createTable('releases')
    .addColumn('brand_id', 'text', column => column.notNull())
    .addColumn('entry_id', 'text', column => column.notNull().references('entries.id').onDelete('cascade'))
    // "main" for the language the type was first written in, as everywhere else.
    .addColumn('language', 'text', column => column.notNull())
    .addColumn('channel_id', 'text', column => column.notNull().references('channels.id'))
    .addColumn('going', 'integer', column => column.notNull())
    // The day in the place's time zone, and the moment too when it has a time.
    .addColumn('planned_on', 'text')
    .addColumn('planned_at', 'text')
    .addColumn('hold', 'integer', column => column.notNull())
    .addColumn('text', 'text')
    .addColumn('marker', 'integer', column => column.notNull())
    .addColumn('changed_by', 'text', column => column.notNull().references('users.id'))
    .addColumn('changed_at', 'text', column => column.notNull())
    .addPrimaryKeyConstraint('releases_key', ['entry_id', 'language', 'channel_id'])
    .execute()
  await db.schema.createIndex('releases_planned').on('releases').columns(['brand_id', 'planned_on']).execute()

  // Those who could do everything, and Editors, can plan, hold and record sends, as new ones can.
  const people = db as Kysely<{
    members: { brand_id: string; user_id: string; access: string | Access }
    invitations: { id: string; access: string | Access }
  }>
  const withSend = (stored: string | Access) => {
    const access = typeof stored === 'string' ? (JSON.parse(stored) as Access) : stored
    if (!['admin', 'editor'].includes(access.role) || access.permissions.includes('send')) return undefined
    return JSON.stringify({ ...access, permissions: [...access.permissions, 'send'] })
  }
  for (const each of await people.selectFrom('members').select(['brand_id', 'user_id', 'access']).execute()) {
    const access = withSend(each.access)
    if (access)
      await people
        .updateTable('members')
        .set({ access })
        .where('brand_id', '=', each.brand_id)
        .where('user_id', '=', each.user_id)
        .execute()
  }
  for (const each of await people.selectFrom('invitations').select(['id', 'access']).execute()) {
    const access = withSend(each.access)
    if (access) await people.updateTable('invitations').set({ access }).where('id', '=', each.id).execute()
  }
}

/** As it was stored before this change. */
interface Access {
  role: string
  permissions: string[]
}

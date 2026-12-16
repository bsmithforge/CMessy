import type { Kysely } from 'kysely'
import { fromPlain } from '../../../shared/fields/rich-text.ts'
import { readJson, type Tables } from '../tables.ts'

/** Notes were plain text until now. Written as Markdown, they go on saying exactly the same. */
export async function up(db: Kysely<Tables>) {
  const notes = await db.selectFrom('log').select(['id', 'text', 'earlier']).where('field_id', 'is', null).execute()
  for (const { id, text, earlier } of notes) {
    const before = readJson(earlier).map(each => ({ ...each, text: fromPlain(each.text) }))
    await db
      .updateTable('log')
      .set({ text: fromPlain(text), earlier: JSON.stringify(before) })
      .where('id', '=', id)
      .execute()
  }
}

// The home screens that people arranged.

import type { Widget } from '../../shared/home.ts'
import type { Database } from './database.ts'
import { readJson } from './tables.ts'

export async function readHome(db: Database, brand: string, user: string): Promise<Widget[] | undefined> {
  const row = await db
    .selectFrom('homes')
    .select('widgets')
    .where('brand_id', '=', brand)
    .where('user_id', '=', user)
    .executeTakeFirst()
  return row && readJson(row.widgets)
}

export async function writeHome(db: Database, brand: string, user: string, widgets: Widget[]) {
  const text = JSON.stringify(widgets)
  await db
    .insertInto('homes')
    .values({ brand_id: brand, user_id: user, widgets: text })
    .onConflict(conflict => conflict.columns(['brand_id', 'user_id']).doUpdateSet({ widgets: text }))
    .execute()
}

export const removeHome = (db: Database, brand: string, user: string) =>
  db.deleteFrom('homes').where('brand_id', '=', brand).where('user_id', '=', user).execute()

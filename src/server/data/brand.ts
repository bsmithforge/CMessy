// What people chose for the whole place.

import type { Database } from './database.ts'

export interface BrandChange {
  name: string
  timeZone: string
  color: string | null
  versions: number
}

/** Returns false if someone else changed it since the marker was read. */
export async function changeBrand(db: Database, id: string, marker: number, change: BrandChange) {
  const { name, timeZone, color, versions } = change
  const { numUpdatedRows } = await db
    .updateTable('brands')
    .set({ name, time_zone: timeZone, color, versions, marker: marker + 1 })
    .where('id', '=', id)
    .where('marker', '=', marker)
    .executeTakeFirst()
  return numUpdatedRows > 0n
}

/** The file that is the logo now. Waits for anyone else who is changing it. */
export async function holdLogo(db: Database, id: string) {
  // Writing it as it is makes others wait, in both databases.
  const row = await db
    .updateTable('brands')
    .set(({ ref }) => ({ logo: ref('logo') }))
    .where('id', '=', id)
    .returning('logo')
    .executeTakeFirstOrThrow()
  return row.logo
}

export const changeLogo = (db: Database, id: string, logo: string | null) =>
  db.updateTable('brands').set({ logo }).where('id', '=', id).execute()

/** Whether a file is the logo of any brand. Anyone may see those. */
export const isLogo = async (db: Database, file: string) =>
  (await db.selectFrom('brands').select('id').where('logo', '=', file).executeTakeFirst()) !== undefined

// Starts a save and never finishes it. start.test.ts kills this process halfway.

import { save } from '../../src/server/data/database.ts'
import { openFolder } from '../../src/server/data/folder.ts'

const { db } = await openFolder(process.argv[2]!)
const add = (name: string, size = 1) => ({ name, value: JSON.stringify('x'.repeat(size)) })
await db.insertInto('install_settings').values(add('finished')).execute()
await save(db, async db => {
  // Large enough that part of it is already written to the disk.
  for (let i = 0; i < 100; i++)
    await db
      .insertInto('install_settings')
      .values(add(`half-${i}`, 100_000))
      .execute()
  await db.deleteFrom('install_settings').where('name', '=', 'finished').execute()
  console.log('halfway')
  await new Promise(resolve => setTimeout(resolve, 60_000))
})

// Claiming a new install.

import { createHash, randomInt, timingSafeEqual } from 'node:crypto'
import { startingAccess } from '../../shared/access.ts'
import { Refused } from '../../shared/errors.ts'
import { record } from '../data/activity.ts'
import { save } from '../data/database.ts'
import { readInstall, removeInstall, writeInstall } from '../data/install.ts'
import { addBrand, addMember, addUser, firstBrand } from '../data/people.ts'
import { hashPassword } from '../data/sign-in.ts'
import type { Tools } from '../tools.ts'
import { allowTry } from './tries.ts'

// Without letters and digits that look alike.
const letters = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
const part = () => Array.from({ length: 4 }, () => letters[randomInt(letters.length)]).join('')

/** Makes sure a new install has a code, and returns it. Returns nothing once it is set up. */
export async function prepareSetup({ db }: Pick<Tools, 'db'>, chosen = ''): Promise<string | undefined> {
  if (await firstBrand(db)) return undefined
  const code = chosen || (await readInstall(db, 'setup_code')) || `${part()}-${part()}`
  await writeInstall(db, 'setup_code', code)
  return code
}

/** Capitals and dashes don't matter, because the code is often typed by hand. */
const tidy = (code: string) => createHash('sha256').update(code.toUpperCase().replace(/[\s-]/g, '')).digest()

const alreadySetUp = () =>
  new Refused({ code: 'already_set_up', message: 'This has already been set up. Sign in instead.' })

export interface Setup {
  code: string
  name: string
  email: string
  password: string
  place: string
  timeZone: string
}

/** Creates the first account, which becomes the Owner. Returns their session. */
export async function setUp({ db, sessions }: Tools, setup: Setup, visitor: string) {
  await allowTry(db, `setup from ${visitor}`, 10)
  const code = await readInstall(db, 'setup_code')
  if (!code) throw alreadySetUp()
  if (!timingSafeEqual(tidy(code), tidy(setup.code)))
    throw new Refused({ code: 'wrong_code', field: 'code', message: "That isn't the setup code in the log." })

  const { name, email, password, place, timeZone } = setup
  const hash = await hashPassword(password)
  await save(db, async db => {
    // Only one request can remove the code, so only one can claim the install.
    if (!(await removeInstall(db, 'setup_code'))) throw alreadySetUp()
    const user = await addUser(db, { name, email, hash })
    const brand = await addBrand(db, { name: place, timeZone })
    await addMember(db, brand, user, startingAccess.owner)
    await record(db, { action: 'setup', brand, user })
  })
  return (await sessions.start(email, password))!
}

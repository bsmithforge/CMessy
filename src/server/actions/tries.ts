// Limits how often passwords and codes can be tried.

import { Refused } from '../../shared/errors.ts'
import { countTry, forgetTries } from '../data/limits.ts'
import type { Tools } from '../tools.ts'

type Db = Tools['db']

/** Counts first and checks after, so that many tries at the same moment all count. */
export async function allowTry(db: Db, key: string, most: number) {
  const minutes = await countTry(db, key, most, 15)
  if (minutes)
    throw new Refused({
      code: 'too_many_tries',
      minutes,
      message: `Too many tries. Wait ${minutes} ${minutes === 1 ? 'minute' : 'minutes'} and try again.`,
    })
}

/**
 * Runs a password check, unless there were too many from this visitor. Others can still sign in
 * to the same account, so nobody can be locked out by a stranger.
 */
export async function tryPassword<T>(db: Db, email: string, visitor: string, check: () => Promise<T>): Promise<T> {
  await allowTry(db, `passwords from ${visitor}`, 100)
  const key = `password of ${email} from ${visitor}`
  await allowTry(db, key, 10)
  const result = await check()
  if (result) await forgetTries(db, key)
  return result
}

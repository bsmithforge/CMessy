// What people change about themselves.

import { type Problem, Refused } from '../../shared/errors.ts'
import type { Person } from '../access.ts'
import { record } from '../data/activity.ts'
import { save } from '../data/database.ts'
import { changeUser, findUser } from '../data/people.ts'
import { changePassword, hashPassword, isPasswordOf } from '../data/sign-in.ts'
import type { Tools } from '../tools.ts'
import { tryPassword } from './tries.ts'

export interface AccountChange {
  name?: string | undefined
  email?: string | undefined
  newPassword?: string | undefined
  /** The current one. Needed for a new email or password, in case someone left their screen open. */
  password?: string | undefined
}

export async function changeAccount({ db }: Tools, person: Person, change: AccountChange, visitor: string) {
  const { name, email, newPassword, password = '' } = change
  const newEmail = email !== undefined && email !== person.email
  if (newEmail || newPassword !== undefined) {
    const problem = { field: 'password', message: 'Enter your current password to change this.' }
    if (!password) throw new Refused({ code: 'required', ...problem })
    if (!(await tryPassword(db, person.email, visitor, () => isPasswordOf(db, person.id, password))))
      throw new Refused({ code: 'wrong_password', field: 'password', message: "That isn't your current password." })
  }

  const hash = newPassword === undefined ? '' : await hashPassword(newPassword)
  const by = { brand: person.brand.id, user: person.id }
  await save(db, async db => {
    if (newEmail && (await findUser(db, { email })))
      throw new Refused({
        code: 'already_exists',
        field: 'email',
        message: 'Someone else uses this address.',
      } satisfies Problem)
    if (name !== undefined || newEmail) {
      await changeUser(db, person.id, { ...(name === undefined ? {} : { name }), ...(newEmail ? { email } : {}) })
      const changed = [...(name === undefined ? [] : ['name']), ...(newEmail ? ['email'] : [])]
      await record(db, { action: 'account_changed', ...by, details: { changed } })
    }
    if (hash) {
      await changePassword(db, person.id, hash, person.session)
      await record(db, { action: 'password_changed', ...by })
    }
  })
}

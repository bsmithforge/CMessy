// What the API says about people, for the server and the interface alike.

import type { Access } from './access.ts'
import type { Look } from './brand.ts'
import type { Languages } from './languages.ts'
import type { Theme } from './themes.ts'

export const leastPassword = 10

export interface User {
  id: string
  name: string
  email: string
}

export interface Member extends User {
  access: Access
  /** Goes up with each change. Send it back when changing this person. */
  marker: number
  /** When their link for a new password runs out, if one is waiting. */
  passwordLink?: string
  /** Whether you may change or remove them. Not yourself, nor anyone with access that you lack. */
  canChange: boolean
}

export interface Invitation {
  id: string
  email: string
  access: Access
  expires: string
  madeBy: { id: string; name: string }
  /** Whether you may replace or cancel it. */
  canChange: boolean
}

/** A link that was just made. It can't be shown again, because only its hash is kept. */
export interface NewLink {
  link: string
  expires: string
}

/** Who is asking, and what the interface should open with. */
export type Session =
  | { state: 'setup' }
  | { state: 'signed_out'; place: string; look: Look; themes: Theme[] }
  | ({
      state: 'signed_in'
      place: string
      look: Look
      /** Those that whoever runs the server has added. */
      themes: Theme[]
      /** Times are shown in this time zone, unless one has its own. */
      timeZone: string
      person: User
      access: Access
      /** The most that one file can have, in bytes. */
      mostUpload: number
    } & Languages)

/** What a link is for. Looking at it never uses it up. */
export type LinkPurpose =
  | {
      kind: 'invitation'
      place: string
      email: string
      madeBy: string
      /** Whether this person already has an account, and so a password. */
      hasAccount: boolean
    }
  | { kind: 'password'; place: string; name: string; email: string }

export interface List<Item> {
  items: Item[]
  /** Ask for the next items with ?after= this. Empty at the end. */
  next: string | null
}

// The record of who did what. Written in the same save as the change itself.

import type { Database } from './database.ts'
import { newId } from './ids.ts'

export type Action =
  | 'setup'
  | 'signed_in'
  | 'account_changed'
  | 'password_changed'
  | 'invited'
  | 'invitation_cancelled'
  | 'joined'
  | 'access_changed'
  | 'person_removed'
  | 'password_link_made'
  | 'password_link_cancelled'
  | 'type_added'
  | 'type_changed'
  | 'type_removed'
  | 'field_converted'
  | 'field_deleted'
  | 'entry_added'
  | 'entry_changed'
  | 'entry_trashed'
  | 'entry_restored'
  | 'version_restored'
  | 'entry_deleted'
  | 'log_added'
  | 'log_corrected'
  | 'log_removed'
  | 'log_restored'
  | 'log_deleted'
  | 'file_added'
  | 'file_changed'
  | 'file_deleted'
  | 'view_added'
  | 'view_changed'
  | 'view_deleted'

export interface Activity {
  action: Action
  brand?: string
  user?: string
  /** Who or what it happened to. */
  subject?: string
  /** What changed, but never someone's personal details. */
  details?: Record<string, unknown>
}

export async function record(db: Database, { action, brand, user, subject, details = {} }: Activity) {
  await db
    .insertInto('activity')
    .values({
      id: newId(),
      brand_id: brand ?? null,
      user_id: user ?? null,
      action,
      subject: subject ?? null,
      details: JSON.stringify(details),
      at: new Date().toISOString(),
    })
    .execute()
}

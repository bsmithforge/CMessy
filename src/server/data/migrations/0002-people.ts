import type { Kysely } from 'kysely'
import { json, libraryFlag, libraryTime } from '../column-types.ts'

export async function up(db: Kysely<unknown>) {
  const time = libraryTime(db)

  // The first four belong to the sign-in library, which decides their columns and checks them.
  await db.schema
    .createTable('users')
    .addColumn('id', 'text', column => column.primaryKey())
    .addColumn('name', 'text', column => column.notNull())
    .addColumn('email', 'text', column => column.notNull().unique())
    .addColumn('email_verified', libraryFlag(db), column => column.notNull())
    .addColumn('image', 'text')
    .addColumn('created_at', time, column => column.notNull())
    .addColumn('updated_at', time, column => column.notNull())
    .execute()
  await db.schema
    .createTable('sessions')
    .addColumn('id', 'text', column => column.primaryKey())
    .addColumn('user_id', 'text', column => column.notNull().references('users.id').onDelete('cascade'))
    .addColumn('token', 'text', column => column.notNull().unique())
    .addColumn('expires_at', time, column => column.notNull())
    .addColumn('ip_address', 'text')
    .addColumn('user_agent', 'text')
    .addColumn('created_at', time, column => column.notNull())
    .addColumn('updated_at', time, column => column.notNull())
    .execute()
  await db.schema.createIndex('sessions_of_user').on('sessions').column('user_id').execute()
  await db.schema
    .createTable('accounts')
    .addColumn('id', 'text', column => column.primaryKey())
    .addColumn('user_id', 'text', column => column.notNull().references('users.id').onDelete('cascade'))
    .addColumn('account_id', 'text', column => column.notNull())
    .addColumn('provider_id', 'text', column => column.notNull())
    .addColumn('password', 'text')
    .addColumn('access_token', 'text')
    .addColumn('refresh_token', 'text')
    .addColumn('id_token', 'text')
    .addColumn('access_token_expires_at', time)
    .addColumn('refresh_token_expires_at', time)
    .addColumn('scope', 'text')
    .addColumn('created_at', time, column => column.notNull())
    .addColumn('updated_at', time, column => column.notNull())
    .execute()
  await db.schema.createIndex('accounts_of_user').on('accounts').column('user_id').execute()
  // For emailed codes, which aren't used yet.
  await db.schema
    .createTable('verifications')
    .addColumn('id', 'text', column => column.primaryKey())
    .addColumn('identifier', 'text', column => column.notNull())
    .addColumn('value', 'text', column => column.notNull())
    .addColumn('expires_at', time, column => column.notNull())
    .addColumn('created_at', time, column => column.notNull())
    .addColumn('updated_at', time, column => column.notNull())
    .execute()

  await db.schema
    .createTable('password_links')
    .addColumn('user_id', 'text', column => column.primaryKey().references('users.id').onDelete('cascade'))
    .addColumn('hash', 'text', column => column.notNull().unique())
    .addColumn('made_by', 'text', column => column.references('users.id'))
    .addColumn('expires_at', 'text', column => column.notNull())
    .execute()

  await db.schema
    .createTable('rate_limits')
    .addColumn('key', 'text', column => column.primaryKey())
    .addColumn('count', 'integer', column => column.notNull())
    .addColumn('until', 'text', column => column.notNull())
    .execute()

  await db.schema
    .createTable('brands')
    .addColumn('id', 'text', column => column.primaryKey())
    .addColumn('name', 'text', column => column.notNull())
    .addColumn('time_zone', 'text', column => column.notNull())
    .addColumn('default_language', 'text', column => column.notNull())
    .addColumn('created_at', 'text', column => column.notNull())
    .execute()

  await db.schema
    .createTable('members')
    .addColumn('brand_id', 'text', column => column.notNull().references('brands.id'))
    .addColumn('user_id', 'text', column => column.notNull().references('users.id'))
    .addColumn('role', 'text', column => column.notNull())
    .addColumn('access', json(db), column => column.notNull())
    .addColumn('marker', 'integer', column => column.notNull())
    .addColumn('created_at', 'text', column => column.notNull())
    .addPrimaryKeyConstraint('members_key', ['brand_id', 'user_id'])
    .execute()
  await db.schema.createIndex('members_of_user').on('members').column('user_id').execute()

  await db.schema
    .createTable('invitations')
    .addColumn('id', 'text', column => column.primaryKey())
    .addColumn('brand_id', 'text', column => column.notNull().references('brands.id'))
    .addColumn('email', 'text', column => column.notNull())
    .addColumn('access', json(db), column => column.notNull())
    .addColumn('hash', 'text', column => column.notNull().unique())
    .addColumn('made_by', 'text', column => column.notNull().references('users.id'))
    .addColumn('created_at', 'text', column => column.notNull())
    .addColumn('expires_at', 'text', column => column.notNull())
    // "used" or "cancelled", and when. Both are empty while it waits.
    .addColumn('ended', 'text')
    .addColumn('ended_at', 'text')
    .execute()
  await db.schema.createIndex('invitations_of_brand').on('invitations').columns(['brand_id', 'ended']).execute()

  await db.schema
    .createTable('activity')
    .addColumn('id', 'text', column => column.primaryKey())
    .addColumn('brand_id', 'text', column => column.references('brands.id'))
    .addColumn('user_id', 'text', column => column.references('users.id'))
    .addColumn('action', 'text', column => column.notNull())
    .addColumn('subject', 'text')
    .addColumn('details', json(db), column => column.notNull())
    .addColumn('at', 'text', column => column.notNull())
    .execute()
  await db.schema.createIndex('activity_of_brand').on('activity').columns(['brand_id', 'at']).execute()
}

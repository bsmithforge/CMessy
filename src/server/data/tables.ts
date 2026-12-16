// The shape of every table, as the code sees it.

import type { ColumnType, Generated } from 'kysely'

/** Stored as text in SQLite and jsonb in PostgreSQL. Read it with readJson. */
export type Json<T> = ColumnType<string | T, string, string>

export interface Tables {
  install_settings: { name: string; value: Json<unknown> }
  jobs: {
    id: string
    kind: string
    /** Stops the same job being added twice. */
    key: string | null
    details: Json<unknown>
    /** Empty once it has failed too often. */
    run_at: string | null
    claimed_until: string | null
    attempts: Generated<number>
    error: string | null
  }
}

export const readJson = <T>(value: string | T): T => (typeof value === 'string' ? JSON.parse(value) : value)

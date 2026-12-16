import { plain } from '../keys.ts'
import type { Field } from '../types.ts'

/** What one kind of field knows about its values. */
export interface Rules<Value = unknown> {
  /** Completes the sentence "It must be ...". */
  expected: string
  /** Returns a value in its one standard form, or nothing if it doesn't fit. Never sees an empty value. */
  check(value: unknown, field: Field, zone: string): Value | undefined
  /** The value in words. Kinds that hold several give each one apart. Links and files have none. */
  toText?(value: Value, field: Field, zone: string): string | string[]
  /** Understands words, or gives nothing rather than guess. */
  fromText?(text: string, field: Field, zone: string): unknown
  /** Short text to sort and compare by, without capitals or accents. Other kinds use their value. */
  sort?(value: Value): string
}

export const sortText = (text: string) => plain(text).trim().slice(0, 200)

/** Nothing was filled in. Such values aren't stored at all. */
export const isEmpty = (value: unknown) =>
  value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0)

// Changing what a field is, and deleting one with its values.

import { Refused } from '../../shared/errors.ts'
import { convert, inWords, partsOf } from '../../shared/fields/index.ts'
import { freeKey, plain } from '../../shared/keys.ts'
import {
  type Conversion,
  canConvert,
  type EntryType,
  type Kind,
  most,
  type Option,
  settingsOf,
} from '../../shared/types.ts'
import { needs, notFound, type Person } from '../access.ts'
import { record } from '../data/activity.ts'
import { save } from '../data/database.ts'
import { newId } from '../data/ids.ts'
import type { StoredField, StoredType } from '../data/types.ts'
import { clearField, type FieldValue, readField, titlesOf, writeField } from '../data/values.ts'
import type { Tools } from '../tools.ts'
import { findType, oneType, saveType } from './types.ts'

type Db = Tools['db']

const findField = (type: StoredType, id: string) => {
  const field = type.fields.find(each => each.id === id)
  if (!field) throw notFound()
  return field
}

export interface ConversionInput {
  kind: Kind
  unit?: string | undefined
  marker: number
  /** Only shows what would happen, unless this is true. */
  apply: boolean
}

/** Changes the kind of a field and converts its values, or shows what that would do. */
export async function convertField(
  { db }: Tools,
  person: Person,
  typeId: string,
  fieldId: string,
  input: ConversionInput,
): Promise<{ conversion: Conversion; type: EntryType }> {
  needs(person, 'types')
  return save(db, async db => {
    const type = await findType(db, person, typeId, 'edit')
    const from = findField(type, fieldId)
    if (from.title || !canConvert(from.kind, input.kind))
      throw new Refused({
        code: 'invalid_value',
        field: 'kind',
        message: from.title ? 'The title is always short text.' : `"${from.kind}" can't become "${input.kind}".`,
      })
    const zone = person.brand.timeZone
    const values = await readField(db, typeId, from)
    const to = targetField(from, input, values, zone)
    const results = values.map(each => ({ ...each, made: convert(each.value, from, to, zone) }))
    const kept = results.filter(each => !each.made || each.made.loses)

    if (input.apply) {
      await clearField(db, typeId, from)
      await writeField(
        db,
        to,
        results.flatMap(({ made, ...each }) => (made ? [{ ...each, value: made.value }] : [])),
      )
      const fields = type.fields.map(each => (each.id === from.id ? to : each))
      if (kept.length) {
        // What didn't fit stays in a hidden field of the old kind, so nothing is lost.
        const old = beforeField(from, type.fields)
        await writeField(db, old, kept)
        fields.push(old)
      }
      await saveType(db, person, { ...type, fields, marker: input.marker })
      const details = { from: from.kind, to: to.kind, kept: kept.length }
      await record(db, { action: 'field_converted', brand: person.brand.id, user: person.id, subject: typeId, details })
    }
    return {
      conversion: {
        fits: results.length - kept.length,
        loses: kept.filter(each => each.made).length,
        fails: kept.filter(each => !each.made).length,
        examples: await examples(db, type, from, kept, zone),
      },
      type: await oneType({ db }, person, typeId),
    }
  })
}

/** The same field, as the new kind. A choice gets an option for each different value there is. */
function targetField(
  from: StoredField,
  { kind, unit }: ConversionInput,
  values: FieldValue[],
  zone: string,
): StoredField {
  const { options, unit: _, default: start, ...same } = from
  const to: StoredField = { ...same, kind, perLanguage: from.perLanguage || kind === 'rich_text' }
  if (kind === 'number' && unit) to.unit = unit
  if (kind === 'choice' || kind === 'choices') to.options = options ?? optionsFrom(from, kind, values, zone)
  // "now" only means something for dates.
  const now = start === 'now'
  const converted = start === undefined || now ? undefined : convert(start, from, to, zone)
  if (now && (kind === 'date' || kind === 'date_time')) to.default = start
  else if (converted && settingsOf[kind].includes('default')) to.default = converted.value
  return to
}

function optionsFrom(from: StoredField, kind: Kind, values: FieldValue[], zone: string): Option[] {
  const names = new Map<string, string>()
  for (const { value } of values) {
    const parts = partsOf(value, from, zone)
    // A single choice can't hold several, so those values make no options either.
    if (kind === 'choice' && parts.length > 1) continue
    for (const part of kind === 'choices'
      ? parts.flatMap(each => (from.kind === 'tags' ? each : each.split(/[,;\n]/)))
      : parts) {
      const name = part.trim()
      if (name && name.length <= most.name && !name.includes('\n') && !names.has(plain(name)))
        names.set(plain(name), name)
    }
  }
  if (names.size > most.options)
    throw new Refused({
      code: 'too_many_options',
      field: 'kind',
      most: most.options,
      message: `There are ${names.size} different values, and a choice can have up to ${most.options} options.`,
    })
  return [...names.values()].map(name => ({ id: newId(), name, hidden: false }))
}

function beforeField(from: StoredField, fields: StoredField[]): StoredField {
  const taken = fields.map(each => each.key)
  const key = freeKey(`${from.key.slice(0, 50)}_before`, taken, '_')
  const name = `${from.name.slice(0, most.name - 9)} (before)`
  return { ...from, id: newId(), key, name, hidden: true, required: false, inList: false }
}

/** A few entries that would lose something. Those that don't fit at all come first. */
async function examples(
  db: Db,
  type: StoredType,
  from: StoredField,
  kept: (FieldValue & { made: unknown })[],
  zone: string,
): Promise<Conversion['examples']> {
  if (!kept.length) return []
  const titles = await titlesOf(db, type.id, type.fields)
  return kept
    .toSorted((a, b) => Number(Boolean(a.made)) - Number(Boolean(b.made)))
    .slice(0, 10)
    .map(each => ({
      entry: titles.get(each.entry) ?? '',
      value: inWords(each.value, from, zone).slice(0, 100),
      loses: Boolean(each.made),
    }))
}

/** Deletes a hidden field and every value it has. This can't be undone. */
export async function deleteField({ db }: Tools, person: Person, typeId: string, fieldId: string, marker: number) {
  needs(person, 'types')
  needs(person, 'purge')
  await save(db, async db => {
    const type = await findType(db, person, typeId, 'edit')
    const field = findField(type, fieldId)
    if (!field.hidden)
      throw new Refused({
        code: 'not_hidden',
        message: 'Hide this field first. Its values can then be deleted for good.',
      })
    await clearField(db, typeId, field)
    await saveType(db, person, { ...type, fields: type.fields.filter(each => each.id !== fieldId), marker })
    await record(db, { action: 'field_deleted', brand: person.brand.id, user: person.id, subject: typeId })
  })
}

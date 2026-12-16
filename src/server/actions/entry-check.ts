// Turns the values someone sends into what is stored, or says everything that is wrong.

import { type ExtraField, extraKinds, mostExtra } from '../../shared/entries.ts'
import type { Problem } from '../../shared/errors.ts'
import { findOption } from '../../shared/fields/choice.ts'
import { isEmpty, rules } from '../../shared/fields/index.ts'
import { plain } from '../../shared/keys.ts'
import type { Field } from '../../shared/types.ts'
import { levelFor, type Person } from '../access.ts'
import type { Database } from '../data/database.ts'
import { nameEntries, type StoredEntry, type StoredValues, type Writing } from '../data/entries.ts'
import { newId } from '../data/ids.ts'
import type { StoredField, StoredType } from '../data/types.ts'
import { placeOf } from '../data/values.ts'

/** A field of its own for one entry. Those that aren't mentioned stay as they are. */
export interface ExtraInput {
  id?: string | undefined
  name?: string | undefined
  kind?: ExtraField['kind'] | undefined
  unit?: string | undefined
  value?: unknown
  remove?: boolean | undefined
}

export interface ValuesInput {
  /** By the key or the ID of a field. null empties one, and those left out stay as they are. */
  values: Record<string, unknown>
  extra: ExtraInput[]
}

type Change = Pick<Writing, 'shared' | 'own' | 'sort' | 'extra' | 'texts' | 'links'>
type Wrong = (code: Problem['code'], field: string, message: string) => void

export async function checkValues(
  db: Database,
  person: Person,
  type: StoredType,
  { values, extra }: ValuesInput,
  before: StoredEntry | undefined,
): Promise<{ change: Change; problems: Problem[] }> {
  const problems: Problem[] = []
  const wrong: Wrong = (code, field, message) => problems.push({ code, field, message })
  const zone = person.brand.timeZone
  const shared: StoredValues = { ...before?.shared }
  const own: StoredValues = { ...before?.own }
  const texts: Record<string, string> = {}
  const links: Record<string, string[]> = {}

  const set = (record: StoredValues, id: string, value: unknown) => {
    if (value === undefined) delete record[id]
    else record[id] = value
  }

  const seen = new Set<string>()
  const title = type.fields.find(each => each.title)!
  for (const [name, given] of Object.entries(values)) {
    const at = `values.${name}`
    const field = type.fields.find(each => !each.hidden && (each.id === name || each.key === name))
    if (!field) {
      wrong('unknown_name', at, `There is no field called "${name}".`)
      continue
    }
    if (seen.has(field.id)) wrong('invalid_value', at, 'This field is there twice.')
    seen.add(field.id)
    if (field.kind === 'link') {
      links[field.id] = await checkLinks(db, person, field, given, before, message =>
        wrong('invalid_value', at, message),
      )
      continue
    }
    const value = isEmpty(given) ? undefined : checkOne(field, given, zone, before)
    if (!isEmpty(given) && value === undefined)
      wrong('invalid_value', at, `"${field.name}" must be ${rules[field.kind].expected}.`)
    else if (field.title && isEmpty(value)) wrong('required', at, `"${title.name}" can't be empty.`)
    const place = placeOf(field)
    if (place === 'texts') texts[field.id] = (value as string | undefined) ?? ''
    else set(place === 'versions' ? own : shared, field.id, isEmpty(value) ? undefined : value)
  }

  if (!before && !seen.has(title.id)) wrong('required', `values.${title.key}`, `"${title.name}" can't be empty.`)

  const extras = await checkExtra(db, person, type, extra, before, links, wrong)
  return { change: { shared, own, sort: sortOf(type.fields, shared, own), extra: extras, texts, links }, problems }
}

/** Checks one value, where choices can also be given by name. */
function checkOne(field: Field, given: unknown, zone: string, before: StoredEntry | undefined) {
  if (field.kind === 'file') return undefined
  if (!field.options) return rules[field.kind].check(given, field, zone)
  const byName = (each: unknown) => (typeof each === 'string' && findOption(field, each)?.id) || each
  const value = rules[field.kind].check(Array.isArray(given) ? given.map(byName) : byName(given), field, zone)
  // An option that was removed can stay where it is, but can't be picked again.
  const had = [before?.shared[field.id] ?? before?.own[field.id] ?? []].flat()
  const removed = field.options.filter(each => each.hidden && !had.includes(each.id)).map(each => each.id)
  return [value ?? []].flat().some(each => removed.includes(each as string)) ? undefined : value
}

/** "other" stands for the entries this field links to that this person can't see, and keeps them. */
async function checkLinks(
  db: Database,
  person: Person,
  field: Pick<Field, 'id' | 'name' | 'to' | 'many'>,
  given: unknown,
  before: StoredEntry | undefined,
  wrong: (message: string) => void,
): Promise<string[]> {
  if (isEmpty(given)) return []
  const had = before?.links[field.id] ?? []
  const sent = [given].flat()
  if (!sent.every(each => typeof each === 'string')) {
    wrong(`"${field.name}" must be a list of the IDs of entries.`)
    return had
  }
  const known = await nameEntries(db, person.brand.id, [...new Set([...had, ...sent])])
  const seen = known.filter(each => levelFor(person, each.type) !== 'none')
  const ids = [
    ...new Set(sent.flatMap(each => (each === 'other' ? had.filter(id => !seen.some(one => one.id === id)) : [each]))),
  ]
  for (const id of ids) {
    if (had.includes(id)) continue
    const target = seen.find(each => each.id === id)
    if (!target || target.trashed) wrong(`"${field.name}" links to something that isn't there.`)
    else if (field.to?.length && !field.to.includes(target.type)) wrong(`"${field.name}" can't link to that type.`)
    else if (id === before?.id) wrong(`"${field.name}" can't link to the entry it is in.`)
  }
  if (!field.many && ids.length > 1) wrong(`"${field.name}" can only link to one entry.`)
  return ids
}

async function checkExtra(
  db: Database,
  person: Person,
  type: StoredType,
  inputs: ExtraInput[],
  before: StoredEntry | undefined,
  links: Record<string, string[]>,
  wrong: Wrong,
): Promise<ExtraField[]> {
  const extras = [...(before?.extra ?? [])]
  for (const [i, input] of inputs.entries()) {
    const at = `extra.${i}`
    const index = extras.findIndex(each => each.id === input.id)
    const old = extras[index]
    if (input.remove) {
      if (old) extras.splice(index, 1)
      if (old?.kind === 'link') links[old.id] = []
      continue
    }
    const kind = input.kind ?? old?.kind
    const name = input.name ?? old?.name
    if (!kind || !name) {
      wrong('required', `${at}.${kind ? 'name' : 'kind'}`, 'A field needs a name and a kind.')
      continue
    }
    if (!(extraKinds as readonly string[]).includes(kind))
      wrong('invalid_value', `${at}.kind`, 'This kind of field has to be part of the type.')
    if (old && old.kind !== kind) {
      wrong('invalid_value', `${at}.kind`, "This can't change. Remove the field and add another.")
      continue
    }
    const unit = input.unit ?? old?.unit
    if (unit && kind !== 'number') wrong('unknown_name', `${at}.unit`, 'Only a number can have a unit.')

    const field = { id: old?.id ?? input.id ?? newId(), name, kind, ...(unit ? { unit } : {}) }
    if (type.fields.some(each => each.id === field.id)) {
      wrong('invalid_value', `${at}.id`, 'A field of the type has this ID. Send its value with the others.')
      continue
    }
    let value: unknown = old?.value
    if (kind === 'link') {
      if ('value' in input)
        links[field.id] = await checkLinks(db, person, { ...field, many: true }, input.value, before, message =>
          wrong('invalid_value', `${at}.value`, message),
        )
      value = undefined
    } else if ('value' in input) {
      value = isEmpty(input.value) ? undefined : rules[kind].check(input.value, field as Field, person.brand.timeZone)
      if (!isEmpty(input.value) && value === undefined)
        wrong('invalid_value', `${at}.value`, `"${name}" must be ${rules[kind].expected}.`)
    }
    const next = { ...field, ...(isEmpty(value) ? {} : { value }) }
    if (old) extras[index] = next
    else extras.push(next)
  }
  // Only looked at when something was sent, because the type may have gained a field with the same name since.
  const names = type.fields.filter(each => !each.hidden).map(each => plain(each.name))
  for (const [i, { id, name }] of inputs.entries()) {
    if (name === undefined) continue
    const taken = [...names, ...extras.filter(each => each.id !== id).map(each => plain(each.name))]
    if (id ? taken.includes(plain(name)) : taken.filter(each => each === plain(name)).length > 1)
      wrong('already_exists', `extra.${i}.name`, 'Another field has this name.')
  }
  if (extras.length > mostExtra)
    wrong('invalid_value', 'extra', `An entry can have up to ${mostExtra} fields of its own.`)
  return extras
}

/** Worked out again from every value, so it can't fall out of step. */
function sortOf(fields: StoredField[], shared: StoredValues, own: StoredValues): Writing['sort'] {
  const sort: Writing['sort'] = { shared: {}, own: {} }
  for (const field of fields) {
    const make = rules[field.kind].sort
    if (!make) continue
    if (shared[field.id] !== undefined) sort.shared[field.id] = make(shared[field.id])
    if (own[field.id] !== undefined) sort.own[field.id] = make(own[field.id])
  }
  return sort
}

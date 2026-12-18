// A type while someone is working on it, before anything is saved.

import { number } from '../../shared/fields/number.ts'
import type { Translations } from '../../shared/translations.ts'
import {
  canRun,
  type EntryType,
  type Field,
  type Kind,
  type Option,
  settingsOf,
  variesFirst,
} from '../../shared/types.ts'

/** Like a type, but what was just added has a temporary ID, and an empty key means "make one". */
export interface Draft {
  key: string
  name: string
  plural: string
  icon: string
  color: string
  private: boolean
  guidance: string
  languages: boolean
  /** Empty for a new type, which starts in the default language. */
  language: string
  translations: Translations
  sending: boolean
  channels: DraftChannel[]
  fields: Field[]
}

/** One of the usual channels. One that is added here counts from when it is saved, unless it is given to every entry. */
export interface DraftChannel {
  id: string
  since: string | null
  added?: true
}

let count = 0
const newId = () => `new-${++count}`
/** Not saved yet, so it can still become anything, and nothing is lost by taking it out. */
export const isNew = ({ id }: { id: string }) => id.startsWith('new-')

export const newOption = (name = ''): Option => ({ id: newId(), name, hidden: false })

/** What a kind of field starts with. */
const startOf = (kind: Kind): Partial<Field> => ({
  ...(settingsOf[kind].includes('options') ? { options: [] } : {}),
  ...(settingsOf[kind].includes('to') ? { to: [] } : {}),
  ...(settingsOf[kind].includes('many') ? { many: false } : {}),
})

export const newField = (kind: Kind, more: Partial<Field> = {}): Field => ({
  id: newId(),
  key: '',
  name: '',
  kind,
  title: false,
  help: '',
  required: false,
  inList: false,
  hidden: false,
  perLanguage: variesFirst(kind),
  shared: false,
  ...startOf(kind),
  ...more,
})

/** Another kind for a field that isn't saved yet. Keeps its options between the two kinds of choice. */
export const withKind = (
  { default: _, options, unit: __, to: ___, many: ____, running, ...field }: Field,
  kind: Kind,
): Field => {
  const start = startOf(kind)
  return {
    ...field,
    kind,
    perLanguage: field.title || variesFirst(kind),
    ...start,
    ...(start.options && options ? { options } : {}),
    ...(running && canRun(kind) ? { running } : {}),
  }
}

export const draftOf = ({
  key,
  name,
  plural,
  icon,
  color,
  private: closed,
  guidance,
  languages,
  language,
  translations,
  sending,
  channels,
  fields,
}: EntryType): Draft => ({
  ...{ key, name, plural, icon, color, private: closed, guidance },
  ...{ languages, language, translations, sending, channels, fields },
})

/** The form the API expects. Temporary IDs stay here, and options without a name were never meant. */
export function toSend({ key, language, fields, channels, ...draft }: Draft) {
  return {
    ...draft,
    channels: channels.map(({ id, since }) => (since === null ? { id, since } : { id })),
    ...(key.trim() ? { key: key.trim() } : {}),
    ...(language ? { language } : {}),
    fields: fields.map(field => {
      const { id, key, kind, options, default: start, unit, running, ...rest } = field
      const value = defaultToSend(field, start)
      return {
        ...rest,
        kind,
        ...(isNew(field) ? {} : { id }),
        ...(key.trim() ? { key: key.trim() } : {}),
        ...(unit?.trim() ? { unit: unit.trim() } : {}),
        ...(running ? { running } : {}),
        ...(value === undefined ? {} : { default: value }),
        ...(options
          ? {
              options: options
                .filter(each => each.name.trim())
                .map(({ id, ...each }) => (id.startsWith('new-') ? each : { id, ...each })),
            }
          : {}),
      }
    }),
  }
}

function defaultToSend({ kind, options = [], unit }: Field, value: unknown): unknown {
  if (value === undefined || value === '' || value === false || (Array.isArray(value) && !value.length))
    return undefined
  // What isn't a number is sent as it is, so that the server says so.
  if (kind === 'number' && typeof value === 'string')
    return number.fromText!(value.trim(), { unit } as Field, '') ?? value
  // New options are known by their name until they are saved.
  const named = (id: unknown) => {
    const option = options.find(each => each.id === id)
    return option && isNew(option) ? option.name : id
  }
  if (kind === 'choice') return named(value)
  if (kind === 'choices') return (value as unknown[]).map(named)
  return value
}

/** Moves one item of a list to another place. */
export function moved<Item>(items: Item[], from: number, to: number): Item[] {
  const others = items.toSpliced(from, 1)
  return others.toSpliced(to, 0, items[from]!)
}

/** A guess at what several of something are called, for someone to correct. */
export function pluralOf(name: string) {
  const text = name.trim()
  if (!text || !/[a-z]$/i.test(text)) return text
  if (/[^aeiou]y$/i.test(text)) return `${text.slice(0, -1)}ies`
  return /(s|x|z|ch|sh)$/i.test(text) ? `${text}es` : `${text}s`
}

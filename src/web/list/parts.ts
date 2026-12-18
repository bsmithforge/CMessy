// What a list of one type can be shaped by, and how to read that from an entry.

import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import type { Entry, Linked } from '../../shared/entries.ts'
import type { List } from '../../shared/people.ts'
import type { EntryType } from '../../shared/types.ts'
import {
  type Condition,
  checkValue,
  type ExtraPart,
  extraKey,
  isFact,
  needsValue,
  type Part,
  partsOf,
  type Shape,
  writtenPart,
} from '../../shared/views.ts'
import { ask } from '../api.ts'
import { useWords } from '../entry/words.ts'
import { useLanguages } from '../screens/shell.tsx'
import { formatDate, formatWhen, languageName } from '../text/format.ts'

export type Named = Part & { name: string }

/** Every field of a type, those that only some of its entries have, and what is known about any entry. */
export function useParts(type: EntryType, withExtras = true): Named[] {
  const { t } = useTranslation()
  const { data } = useQuery({
    queryKey: ['entries', 'extra-fields', type.id],
    queryFn: () => ask<List<ExtraPart>>(`/types/${type.id}/extra-fields`),
    enabled: withExtras,
  })
  const extras = data?.items ?? []
  const languages = useLanguages(type)
  const all = partsOf({ ...type, languages: type.languages && languages.length > 0 }, extras)
  return all.map(part => {
    if (isFact(part.ref)) return { ...part, name: t(`list.${part.ref.replace('entry:', '') as 'added'}`) }
    if (part.ref === writtenPart) {
      const options = languages.map(code => ({ id: code, name: languageName(code), hidden: false }))
      return { ...part, name: t('list.written'), options }
    }
    // When a running field last got a value is named after that field.
    const of = part.ref.startsWith('log:') ? all.find(each => `log:${each.ref}` === part.ref) : part
    const name = part.name!
    // The same name can stand for two kinds of field.
    const twice = all.some(each => each !== of && each.kind !== 'last' && each.name === name)
    const shown = twice && of ? `${name} (${t(`kinds.${of.kind as 'text'}`)})` : name
    return { ...part, name: of === part ? shown : t('list.lastOf', { name: shown }) }
  })
}

export const findPart = (parts: Named[], ref: string) => parts.find(each => each.ref === ref)

/** The columns a type starts with: those it says, and when an entry last changed. */
export const startingColumns = ({ fields }: EntryType) => [
  ...fields
    .filter(each => each.inList && !each.title && !each.hidden && !['rich_text', 'file'].includes(each.kind))
    .map(each => each.id),
  'entry:changed',
]

/** Whether a condition says enough to be used. */
export const isComplete = (parts: Named[], { field, is, value }: Condition) => {
  const part = findPart(parts, field)
  return Boolean(part) && (!needsValue(is) || checkValue(part!, is, value) !== undefined)
}

export const isShaped = ({ conditions }: Shape, text: string) => conditions.length > 0 || text !== ''

/** The text in one cell. */
export function useCell(type: EntryType) {
  const words = useWords()
  return (part: Part, entry: Entry): string => {
    switch (part.ref) {
      case 'entry:added':
      case 'entry:changed':
        return formatDate(entry[part.ref === 'entry:added' ? 'added' : 'changed'].at)
      case 'entry:added_by':
      case 'entry:changed_by':
        return entry[part.ref === 'entry:added_by' ? 'added' : 'changed'].by.name
    }
    const ref = part.ref.replace(/^log:/, '')
    const field = type.fields.find(each => each.id === ref)
    const extra = entry.extra.find(each => `extra:${extraKey(each.kind, each.name)}` === ref)
    if (part.kind === 'last') {
      const last = part.ref === 'entry:noted' ? entry.lastNote : field ? entry.last[field.key] : extra?.last
      return last ? formatWhen(last.at) : ''
    }
    const value = field ? entry.values[field.key] : extra?.value
    return words((field ?? extra ?? part) as never, value, entry.linked as Linked[])
  }
}

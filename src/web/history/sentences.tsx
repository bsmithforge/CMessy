// Says in plain words what changed in a version.

import { useTranslation } from 'react-i18next'
import type { Linked } from '../../shared/entries.ts'
import { isEmpty } from '../../shared/fields/index.ts'
import type { Change } from '../../shared/history.ts'
import type { EntryType } from '../../shared/types.ts'
import { useWords } from '../entry/value.tsx'

const longest = 60
const shorten = (text: string) => {
  const letters = [...text]
  return letters.length > longest ? `${letters.slice(0, longest).join('').trimEnd()}…` : text
}

export function Sentences({ changes, type, linked }: { changes: Change[]; type: EntryType; linked: Linked[] }) {
  const { t } = useTranslation()
  const words = useWords()

  const say = (change: Change): string[] => {
    const { id, name, kind, how, was, now, extra } = change
    const field = { ...change, options: type.fields.find(each => each.id === id)?.options ?? [] }
    const inWords = (value: unknown) => shorten(words(field, value, linked))
    if (how === 'renamed') return [t('history.fieldRenamed', { name, was })]
    const about: string[] =
      extra && how !== 'changed' ? [t(`history.field${how === 'added' ? 'Added' : 'Removed'}`, { name })] : []
    switch (kind) {
      case 'long_text':
      case 'rich_text':
        if (about.length) return about
        return [
          t(how === 'added' ? 'history.wrote' : how === 'removed' ? 'history.emptied' : 'history.edited', { name }),
        ]
      case 'choices':
      case 'tags':
      case 'link':
      case 'file': {
        const [before, after] = [was ?? [], now ?? []] as [string[], string[]]
        const added = after.filter(each => !before.includes(each))
        const removed = before.filter(each => !after.includes(each))
        if (!added.length && !removed.length && how === 'changed') return [t('history.reordered', { name })]
        if (kind === 'file')
          return [
            ...about,
            ...(added.length ? [t('history.filesAdded', { name, count: added.length })] : []),
            ...(removed.length && !about.length ? [t('history.filesRemoved', { name, count: removed.length })] : []),
          ]
        return [
          ...about,
          ...(added.length ? [t('history.listAdded', { name, now: inWords(added) })] : []),
          ...(removed.length && !about.length ? [t('history.listRemoved', { name, was: inWords(removed) })] : []),
        ]
      }
      default:
        if (how === 'removed') return about.length ? about : [t('history.emptiedFrom', { name, was: inWords(was) })]
        if (how === 'changed') return [t('history.changed', { name, was: inWords(was), now: inWords(now) })]
        return [...about, ...(isEmpty(now) ? [] : [t('history.set', { name, now: inWords(now) })])]
    }
  }

  const said = changes.flatMap(say)
  if (!said.length) return null
  return (
    <ul className="flex flex-col gap-0.5">
      {said.map(each => (
        <li key={each} className="break-words">
          {each}
        </li>
      ))}
    </ul>
  )
}

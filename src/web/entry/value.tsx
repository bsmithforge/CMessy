// Shows what was written in a field, for reading.

import { Link } from '@tanstack/react-router'
import { LockIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { Linked } from '../../shared/entries.ts'
import type { Moment } from '../../shared/fields/date.ts'
import { isEmpty } from '../../shared/fields/index.ts'
import type { Field } from '../../shared/types.ts'
import { useTypes } from '../api.ts'
import { Files } from '../files/view.tsx'
import { TypeIcon } from '../parts/type-icon.tsx'
import { useMe } from '../screens/shell.tsx'
import { formatDay, formatMoment, formatNumber } from '../text/format.ts'
import { Formatted } from '../write/formatted.tsx'

export type Kindly = Pick<Field, 'kind' | 'options' | 'unit'>

/** A short value in words, for lists. Links are named by what they point at. */
export function useWords() {
  const { t } = useTranslation()
  const { timeZone } = useMe()
  return ({ kind, options = [], unit }: Kindly, value: unknown, linked: Linked[] = []): string => {
    if (isEmpty(value)) return ''
    const option = (id: unknown) => options.find(each => each.id === id)?.name ?? ''
    const list = (Array.isArray(value) ? value : [value]) as string[]
    switch (kind) {
      case 'number':
        return typeof value === 'number' ? `${formatNumber(value)}${unit ? ` ${unit}` : ''}` : String(value)
      case 'toggle':
        return t(value ? 'entry.yes' : 'entry.no')
      case 'date':
        return /^\d{4}-\d\d-\d\d$/.test(String(value)) ? formatDay(String(value)) : String(value)
      case 'date_time':
        return typeof value === 'object' ? formatMoment(value as Moment, timeZone) : String(value)
      case 'choice':
      case 'choices':
        return list.map(option).join(', ')
      case 'tags':
        return list.join(', ')
      case 'link':
        return list
          .map(id =>
            id === 'other' ? t('entry.hidden') : linked.find(each => each.id === id)?.title || t('entry.untitled'),
          )
          .join(', ')
      default:
        return String(value)
    }
  }
}

const chip = 'inline-flex max-w-full items-center rounded-md bg-secondary px-2 py-0.5 text-sm break-words'

export function Value({ field, value, linked = [] }: { field: Kindly; value: unknown; linked?: Linked[] }) {
  const words = useWords()
  const text = words(field, value, linked)
  const link = 'text-link underline underline-offset-4 break-words'
  switch (field.kind) {
    case 'rich_text':
      return <Formatted text={text} linked={linked} />
    case 'long_text':
      return <p className="max-w-prose break-words whitespace-pre-wrap">{text}</p>
    case 'choice':
      return <span className={chip}>{text}</span>
    case 'choices':
    case 'tags':
      return (
        <span className="flex flex-wrap gap-1.5">
          {((value ?? []) as string[]).map(each => (
            <span key={each} className={chip}>
              {words(
                { ...field, kind: field.kind === 'tags' ? 'tags' : 'choice' },
                field.kind === 'tags' ? [each] : each,
              )}
            </span>
          ))}
        </span>
      )
    case 'link':
      return (
        <span className="flex flex-col items-start gap-1">
          {((value ?? []) as string[]).map(id => (
            <LinkedName key={id} id={id} linked={linked} />
          ))}
        </span>
      )
    case 'file':
      return <Files ids={(value ?? []) as string[]} />
    case 'url':
      // Checked by the server too, so it can't be anything but a web address.
      return /^https?:/i.test(text) ? (
        <a href={text} target="_blank" rel="noreferrer" className={link}>
          {text}
        </a>
      ) : (
        text
      )
    case 'email':
      return (
        <a href={`mailto:${text}`} className={link}>
          {text}
        </a>
      )
    case 'phone':
      return (
        <a href={`tel:${text.replace(/[^\d+]/g, '')}`} className={link}>
          {text}
        </a>
      )
    default:
      return <span className="break-words">{text}</span>
  }
}

/** Something that is linked to, which leads there. What someone can't see is only mentioned. */
export function LinkedName({ id, linked }: { id: string; linked: Linked[] }) {
  const { t } = useTranslation()
  const { data: types = [] } = useTypes()
  const found = linked.find(each => each.id === id)
  const type = types.find(each => each.id === found?.type)
  if (!found)
    return (
      <span className="flex items-center gap-2 text-muted-foreground">
        <LockIcon aria-hidden className="size-4" />
        {t('entry.hidden')}
      </span>
    )
  return (
    <span className="flex min-w-0 items-center gap-2">
      {type && <TypeIcon {...type} className="size-5 rounded" />}
      <Link to="/entries/$id" params={{ id }} className="min-w-0 truncate text-link hover:underline">
        {found.title || t('entry.untitled')}
      </Link>
      {found.trashed && <span className="shrink-0 text-sm text-muted-foreground">{t('entry.inTrash')}</span>}
    </span>
  )
}

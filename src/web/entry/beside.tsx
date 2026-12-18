// Writing another language than the first: the text it comes from beside each field, and a way to start from it.
// Only loaded by someone who writes in more than one language.

import { useMutation } from '@tanstack/react-query'
import { type ReactNode, useId } from 'react'
import { useTranslation } from 'react-i18next'
import { type Entry, type ExtraField, isTranslatable, type Values } from '../../shared/entries.ts'
import { isEmpty } from '../../shared/fields/index.ts'
import type { EntryType, Field } from '../../shared/types.ts'
import { send } from '../api.ts'
import { Button } from '../parts/button.tsx'
import { FieldDescription } from '../parts/field.tsx'
import { ProblemText } from '../parts/form.tsx'
import { Select } from '../parts/select.tsx'
import { languageName } from '../text/format.ts'
import { fieldIn, useEntryIn, useLanguages } from './languages.tsx'
import type { Saver } from './saver.ts'
import { Value } from './value.tsx'

const addressOf = (id: string, type: EntryType, code: string) =>
  `/entries/${id}${code === type.language ? '' : `?language=${encodeURIComponent(code)}`}`

const useSource = (id: string, type: EntryType, from: string) => useEntryIn(id, type, from, true)

/** Which language is beside it, the headings of the two columns, and the button to start from the other one. */
export default function SourceBar({
  entry,
  type,
  language,
  from,
  onFrom,
  saver,
}: {
  entry: Entry
  type: EntryType
  /** The one being written. */
  language: string
  from: string
  onFrom: (code: string) => void
  saver: Saver
}) {
  const { t } = useTranslation()
  const id = useId()
  const source = useSource(entry.id, type, from)
  const others = useLanguages(type).filter(each => each !== language)
  const isStarted = entry.translated?.includes(language) ?? true
  const start = useMutation({ mutationFn: () => startFrom(saver, type, source!, language) })
  // On a phone there is only something to show while the language is still empty.
  return (
    <div className={`flex-col gap-4 ${isStarted ? 'hidden lg:flex' : 'flex'}`}>
      {!isStarted && source && (
        <div className="flex flex-col items-start gap-1.5">
          <Button type="button" variant="outline" disabled={start.isPending} onClick={() => start.mutate()}>
            {t('entry.startFrom', { name: languageName(from) })}
          </Button>
          <FieldDescription>{t('entry.startHint')}</FieldDescription>
          <ProblemText error={start.error} />
        </div>
      )}
      <div className="hidden grid-cols-2 gap-8 border-b pb-2 text-sm font-medium lg:grid">
        {others.length > 1 ? (
          <div className="flex items-center gap-2">
            <label htmlFor={id} className="text-muted-foreground">
              {t('entry.beside')}
            </label>
            <Select id={id} value={from} onChange={({ target }) => onFrom(target.value)} className="w-auto">
              {others.map(code => (
                <option key={code} value={code}>
                  {languageName(code)}
                </option>
              ))}
            </Select>
          </div>
        ) : (
          <span>{languageName(from)}</span>
        )}
        <span>{languageName(language)}</span>
      </div>
    </div>
  )
}

/** A field that differs by language, with what it says in the other language beside it on a wide screen. */
export function Beside({
  entry,
  type,
  field,
  from,
  children,
}: {
  entry: string
  type: EntryType
  /** A field of the type, or text that the entry has for itself. */
  field: Field | ExtraField
  from: string
  children: ReactNode
}) {
  const { t } = useTranslation()
  const source = useSource(entry, type, from)
  const isExtra = !('key' in field)
  const value = isExtra ? source?.extra.find(each => each.id === field.id)?.value : source?.values[field.key]
  const shown = isExtra ? field : fieldIn(field, from === type.language ? undefined : from)
  return (
    <div className="flex flex-col gap-8 lg:grid lg:grid-cols-2">
      <div className="hidden min-w-0 flex-col gap-2 lg:flex" lang={from}>
        <span className="text-sm font-medium text-muted-foreground">{shown.name}</span>
        {isEmpty(value) ? (
          <span className="text-sm text-muted-foreground">{t('entry.empty')}</span>
        ) : (
          <Value field={shown} value={value} linked={source?.linked ?? []} />
        )}
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  )
}

/** Copies what the other language says into every field that is still empty here, and saves it. */
async function startFrom(saver: Saver, type: EntryType, source: Entry, language: string) {
  await saver.finish()
  const entry = saver.state().entry
  if (!entry) return
  const values: Values = {}
  for (const field of type.fields)
    if (field.perLanguage && !field.hidden && !field.running && isEmpty(entry.values[field.key]))
      if (!isEmpty(source.values[field.key])) values[field.key] = source.values[field.key]
  const extra = entry.extra.flatMap(each => {
    const original = source.extra.find(one => one.id === each.id)?.value
    return isTranslatable(each) && isEmpty(each.value) && !isEmpty(original) ? [{ id: each.id, value: original }] : []
  })
  if (!Object.keys(values).length && !extra.length) return
  await send('PATCH', addressOf(entry.id, type, language), { marker: entry.marker, values, extra })
  await saver.refresh()
}

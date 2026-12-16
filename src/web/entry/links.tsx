// Choosing what an entry links to.

import { Combobox } from '@base-ui/react/combobox'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { LinkIcon, SearchIcon, XIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Linked } from '../../shared/entries.ts'
import type { List } from '../../shared/people.ts'
import type { Field } from '../../shared/types.ts'
import { ask, useTypes } from '../api.ts'
import { Button } from '../parts/button.tsx'
import { ProblemText } from '../parts/form.tsx'
import { Input } from '../parts/input.tsx'
import { TypeIcon } from '../parts/type-icon.tsx'
import type { InputAttributes } from './input.tsx'
import { LinkedName } from './value.tsx'

interface Props {
  field: Pick<Field, 'to' | 'many' | 'name'>
  value: string[]
  onChange: (value: string[]) => void
  linked: Linked[]
  /** Keeps what something is called, until the server says it. */
  onPicked: (picked: Linked) => void
  /** This entry, which can't link to itself. */
  self: string | undefined
  attributes: InputAttributes
  /** For choosing without linking, such as in a filter. */
  words?: { button: string; search: string } | undefined
}

export function Links({ field, value, onChange, linked, onPicked, self, attributes, words }: Props) {
  const { t } = useTranslation()
  return (
    <div className="flex flex-col gap-2">
      {value.length > 0 && (
        <ul className="divide-y rounded-lg border bg-card">
          {value.map(id => {
            const name =
              id === 'other' ? t('entry.hidden') : linked.find(each => each.id === id)?.title || t('entry.untitled')
            return (
              <li key={id} className="flex items-center justify-between gap-2 py-1 ps-2.5 pe-1 text-sm">
                <LinkedName id={id} linked={linked} />
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="shrink-0 text-muted-foreground"
                  aria-label={t('entry.unlink', { name })}
                  onClick={() => onChange(value.filter(each => each !== id))}
                >
                  <XIcon />
                </Button>
              </li>
            )
          })}
        </ul>
      )}
      {(field.many || !value.length) && (
        <Picker
          to={field.to ?? []}
          without={self ? [...value, self] : value}
          attributes={attributes}
          words={words ?? { button: t('entry.link'), search: t('entry.linkSearch') }}
          onPick={picked => {
            onPicked(picked)
            onChange([...value, picked.id])
          }}
        />
      )}
    </div>
  )
}

function Picker({
  to,
  without,
  attributes,
  words,
  onPick,
}: {
  to: string[]
  without: string[]
  attributes: Props['attributes']
  words: NonNullable<Props['words']>
  onPick: (picked: Linked) => void
}) {
  const { t } = useTranslation()
  const { data: types = [] } = useTypes()
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const allowed = to.length ? types.filter(each => to.includes(each.id)) : types
  const search = new URLSearchParams({
    text,
    title: 'true',
    ...(to.length ? { types: allowed.map(each => each.id).join(',') } : {}),
  })
  const { data, error, isPending, isPlaceholderData } = useQuery({
    queryKey: ['search', search.toString()],
    queryFn: () => ask<List<Linked>>(`/search?${search}`),
    enabled: open && allowed.length > 0,
    placeholderData: keepPreviousData,
    staleTime: 5000,
  })
  // "Nothing found" would be wrong when there may be something that this person just can't see.
  if (!allowed.length) return <p className="text-sm text-muted-foreground">{t('entry.linkNotAllowed')}</p>
  const items = (data?.items ?? []).filter(each => !without.includes(each.id))
  const nothing = !error && !isPending && !isPlaceholderData && !items.length
  return (
    <Combobox.Root
      items={items}
      filter={null}
      autoHighlight
      value={null}
      open={open}
      onOpenChange={open => {
        setOpen(open)
        if (!open) setText('')
      }}
      inputValue={text}
      onInputValueChange={(text, { reason }) => setText(reason === 'item-press' ? '' : text)}
      itemToStringLabel={(each: Linked) => each.title}
      onValueChange={(picked: Linked | null) => {
        if (picked) onPick(picked)
        setText('')
      }}
    >
      <Combobox.Trigger
        {...attributes}
        // Its own text says what it does, and the label which field it is for.
        aria-labelledby={`${attributes.id}-label ${attributes.id}`}
        render={<Button variant="outline" size="sm" className="self-start bg-card" />}
      >
        <LinkIcon data-icon="inline-start" />
        {words.button}
      </Combobox.Trigger>
      <Combobox.Portal>
        <Combobox.Positioner sideOffset={4} align="start" className="z-50 outline-none">
          <Combobox.Popup
            aria-label={words.search}
            className="max-h-(--available-height) w-80 max-w-(--available-width) overflow-y-auto rounded-lg bg-popover p-1 text-sm text-popover-foreground shadow-md ring-1 ring-foreground/10"
          >
            <div className="relative mb-1">
              <SearchIcon
                aria-hidden
                className="pointer-events-none absolute start-2.5 top-2 size-4 text-muted-foreground"
              />
              <Combobox.Input
                render={<Input className="ps-8" />}
                aria-label={words.search}
                placeholder={words.search}
              />
            </div>
            <Combobox.Status className="px-2 py-1.5 text-muted-foreground empty:hidden">
              {error ? (
                <ProblemText error={error} />
              ) : (
                nothing && t(text.trim() ? 'entry.linkNothing' : 'entry.linkEmpty')
              )}
            </Combobox.Status>
            <Combobox.List>
              {(each: Linked) => {
                const type = types.find(one => one.id === each.type)
                return (
                  <Combobox.Item
                    key={each.id}
                    value={each}
                    className="flex cursor-default items-center gap-2 rounded-md px-2 py-1.5 outline-none data-highlighted:bg-accent"
                  >
                    {type && <TypeIcon {...type} className="size-5 rounded" />}
                    <span className="min-w-0 flex-1 truncate">{each.title || t('entry.untitled')}</span>
                    {type && allowed.length > 1 && (
                      <span className="shrink-0 text-xs text-muted-foreground">{type.name}</span>
                    )}
                  </Combobox.Item>
                )
              }}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  )
}

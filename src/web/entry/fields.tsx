// The form of an entry: the fields of its type, and those that only it has.

import { PlusIcon, XIcon } from 'lucide-react'
import { type ReactNode, useId, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { extraKinds, type Linked, mostExtra } from '../../shared/entries.ts'
import type { Problem } from '../../shared/errors.ts'
import { isEmpty } from '../../shared/fields/index.ts'
import { type Field, type Kind, most } from '../../shared/types.ts'
import { kindIcons } from '../builder/kinds.tsx'
import { Button } from '../parts/button.tsx'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '../parts/dropdown-menu.tsx'
import { FieldDescription, FieldError, FieldLabel, Field as Row } from '../parts/field.tsx'
import { problemText } from '../parts/form.tsx'
import { Input } from '../parts/input.tsx'
import { current, type Draft, type ExtraPart, extrasOf, newId } from './draft.ts'
import { ValueInput } from './input.tsx'
import { Value } from './value.tsx'

export interface FormState {
  draft: Draft
  onChange: (part: string, value: unknown) => void
  onDecide: (part: string, whose: 'mine' | 'theirs') => void
  linked: Linked[]
  onPicked: (picked: Linked) => void
  /** The entry, once it was saved. */
  self: string | undefined
}

export function EntryField({ field, form, autoFocus }: { field: Field; form: FormState; autoFocus?: boolean }) {
  const { t } = useTranslation()
  const id = useId()
  const value = current(form.draft, field.id)
  const refused = form.draft.refused[field.id]
  const label = (
    <FieldLabel id={`${id}-label`} htmlFor={id}>
      {field.name}
      {field.required && isEmpty(value) && field.kind !== 'file' && (
        <span className="font-normal text-muted-foreground">{t('entry.needed')}</span>
      )}
    </FieldLabel>
  )
  const input = (
    <ValueInput
      field={field}
      value={value}
      onChange={value => form.onChange(field.id, value)}
      linked={form.linked}
      onPicked={form.onPicked}
      self={form.self}
      attributes={describe(id, refused, field.help, autoFocus)}
    />
  )
  return (
    <Row {...(refused ? { 'data-invalid': true } : {})} data-part={field.id}>
      {field.kind === 'toggle' ? (
        <div className="flex items-center gap-3">
          {input}
          {label}
        </div>
      ) : (
        <>
          {label}
          {input}
        </>
      )}
      <Refusal id={id} refused={refused} as={`value_${field.kind}`} />
      {field.help && <FieldDescription id={`${id}-help`}>{field.help}</FieldDescription>}
      <Clash part={field.id} form={form}>
        {theirs => (isEmpty(theirs) ? undefined : <Value field={field} value={theirs} linked={form.linked} />)}
      </Clash>
    </Row>
  )
}

const describe = (id: string, refused: Draft['refused'][string] | undefined, help = '', autoFocus = false) => {
  const described = [refused && `${id}-problem`, help && `${id}-help`].filter(Boolean).join(' ')
  return {
    id,
    ...(refused ? { 'aria-invalid': true as const } : {}),
    ...(described ? { 'aria-describedby': described } : {}),
    ...(autoFocus ? { autoFocus } : {}),
  }
}

/** What is wrong with a value, in our own words for its kind. */
function Refusal({ id, refused, as }: { id: string; refused: { problem: Problem } | undefined; as: string }) {
  const { t } = useTranslation()
  return refused && <FieldError id={`${id}-problem`}>{problemText(t, { ...refused.problem, field: as })}</FieldError>
}

/** Someone else changed the same. Shows what they made of it, so that a person decides and not the computer. */
function Clash({ part, form, children }: { part: string; form: FormState; children: (theirs: unknown) => ReactNode }) {
  const { t } = useTranslation()
  const clash = form.draft.clashes[part]
  if (!clash) return null
  const { by: name, theirs } = clash
  const shown = children(theirs)
  return (
    <div role="alert" className="flex flex-col gap-2.5 rounded-lg border border-destructive/40 bg-card p-3 text-sm">
      <p className="font-medium">{t(shown ? 'entry.clash' : 'entry.clashEmptied', { name })}</p>
      {shown && <div className="max-h-60 overflow-y-auto rounded-md bg-muted px-3 py-2">{shown}</div>}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" onClick={() => form.onDecide(part, 'mine')}>
          {t('entry.keepMine')}
        </Button>
        <Button size="sm" variant="outline" onClick={() => form.onDecide(part, 'theirs')}>
          {t('entry.useTheirs')}
        </Button>
      </div>
    </div>
  )
}

/** Fields that only this entry has, for what doesn't come up often enough to belong to the type. */
export function Extras({ form }: { form: FormState }) {
  const { t } = useTranslation()
  const list = useRef<HTMLDivElement>(null)
  const extras = extrasOf(form.draft)
  const add = (kind: Kind) => {
    const part = `extra.${newId()}`
    form.onChange(part, { name: '', kind })
    requestAnimationFrame(() => list.current?.querySelector<HTMLElement>(`[data-part="${part}"] input`)?.focus())
  }
  return (
    <section ref={list} className="flex flex-col items-start gap-3">
      {extras.length > 0 && (
        <ul className="flex w-full flex-col gap-3">
          {extras.map(([part, value]) => (
            <ExtraRow key={part} part={part} value={value} form={form} />
          ))}
        </ul>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="outline" size="sm" disabled={extras.length >= mostExtra} />}>
          <PlusIcon data-icon="inline-start" />
          {t('entry.addExtra')}
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-56">
          {extraKinds.map(kind => {
            const Icon = kindIcons[kind]
            return (
              <DropdownMenuItem key={kind} onClick={() => add(kind)}>
                <Icon className="text-muted-foreground" />
                {t(`kinds.${kind}`)}
              </DropdownMenuItem>
            )
          })}
        </DropdownMenuContent>
      </DropdownMenu>
      <p className="text-sm text-muted-foreground">{t('entry.addExtraHint')}</p>
    </section>
  )
}

function ExtraRow({ part, value, form }: { part: string; value: ExtraPart | undefined; form: FormState }) {
  const { t } = useTranslation()
  const id = useId()
  const refused = form.draft.refused[part]
  const aboutName = refused?.problem.field?.endsWith('.name')
  const change = (more: Partial<ExtraPart>) => form.onChange(part, { ...value!, ...more })
  return (
    <li data-part={part} className="relative flex flex-col gap-2 rounded-xl border p-3">
      {value && (
        <>
          <div className="flex items-center gap-2 pe-9">
            <Input
              aria-label={t('entry.extraName')}
              placeholder={t('entry.extraName')}
              className="flex-1 border-transparent font-medium not-focus:not-placeholder-shown:bg-transparent"
              maxLength={most.name}
              value={value.name}
              onChange={({ target }) => change({ name: target.value })}
              {...(aboutName ? { 'aria-invalid': true, 'aria-describedby': `${id}-problem` } : {})}
            />
            {value.kind === 'number' && (
              <Input
                aria-label={t('field.unit')}
                placeholder={t('field.unit')}
                className="w-20"
                maxLength={most.unit}
                value={value.unit ?? ''}
                onChange={({ target }) => change({ unit: target.value })}
              />
            )}
          </div>
          <ValueInput
            field={{ ...value, unit: '', many: true, to: [] }}
            value={value.value}
            onChange={value => change({ value })}
            linked={form.linked}
            onPicked={form.onPicked}
            self={form.self}
            attributes={{ ...describe(id, aboutName ? undefined : refused), 'aria-label': value.name }}
          />
          {/* Last, so that Tab goes from the name to the value. */}
          <Button
            variant="ghost"
            size="icon-sm"
            className="absolute end-2.5 top-3 text-muted-foreground"
            aria-label={t('field.remove', { name: value.name || t('field.unnamed') })}
            onClick={() => form.onChange(part, undefined)}
          >
            <XIcon />
          </Button>
          <Refusal id={id} refused={refused} as={aboutName ? 'extra_name' : `value_${value.kind}`} />
        </>
      )}
      <Clash part={part} form={form}>
        {theirs => {
          const extra = theirs as ExtraPart | undefined
          return (
            extra && (
              <>
                <p className="font-medium">{extra.name}</p>
                {!isEmpty(extra.value) && <Value field={extra} value={extra.value} linked={form.linked} />}
              </>
            )
          )
        }}
      </Clash>
    </li>
  )
}

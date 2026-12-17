// Choosing what is on the home screen, and where. Each change is kept at once.

import { PlusIcon, XIcon } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { mostWidgets, type Widget } from '../../shared/home.ts'
import { useTypes } from '../api.ts'
import { Button } from '../parts/button.tsx'
import { FieldLabel } from '../parts/field.tsx'
import { panel } from '../parts/panel.tsx'
import { Reorder } from '../parts/reorder.tsx'
import { Select } from '../parts/select.tsx'
import { Switch } from '../parts/switch.tsx'
import { useChoices } from './widgets.ts'

export function Arrange({
  widgets,
  onChange,
  onStartAgain,
  onDone,
}: {
  widgets: Widget[]
  onChange: (widgets: Widget[]) => void
  /** Missing if nothing was arranged yet. */
  onStartAgain: (() => void) | undefined
  onDone: () => void
}) {
  const { t } = useTranslation()
  const id = useId()
  const { data: types = [] } = useTypes()
  const choices = useChoices()
  const [chosen, setChosen] = useState('')
  const left = choices.filter(({ widget }) => !widgets.some(each => each.id === widget.id))
  const next = left.find(each => each.widget.id === chosen) ?? left[0]
  const groups = [...new Set(left.map(each => each.group))]

  // Some buttons go away when they are pressed. The keyboard should go on from here, not from the top.
  const section = useRef<HTMLElement>(null)
  useEffect(() => {
    if (document.activeElement === document.body) section.current?.focus()
  })
  const remove = (widget: Widget, button: HTMLElement) => {
    const all = [...section.current!.querySelectorAll<HTMLElement>('[data-remove]')]
    const at = all.indexOf(button)
    const next = all[at + 1] ?? all[at - 1]
    next?.focus()
    onChange(widgets.filter(each => each.id !== widget.id))
  }

  const nameOf = (widget: Widget) =>
    choices.find(each => each.widget.id === widget.id)?.name ??
    // Its view is gone, but its type isn't.
    t('home.goneFrom', { type: types.find(each => widget.kind === 'list' && each.id === widget.type)?.plural ?? '' })
  const change = (widget: Widget) => onChange(widgets.map(each => (each.id === widget.id ? widget : each)))

  return (
    <section
      ref={section}
      tabIndex={-1}
      aria-label={t('home.arrange')}
      {...panel('box', 'flex flex-col gap-4 outline-none')}
    >
      <p className="max-w-prose text-sm text-muted-foreground">{t('home.arrangeHint')}</p>
      <Reorder
        items={widgets}
        nameOf={nameOf}
        onMove={(from, to) => {
          const rest = widgets.toSpliced(from, 1)
          onChange(rest.toSpliced(to, 0, widgets[from]!))
        }}
        className="flex flex-col gap-2 empty:hidden"
      >
        {(widget, handle) => (
          <div {...panel('row', 'flex flex-wrap items-center gap-x-3 gap-y-1 p-2')}>
            {handle}
            <span className="min-w-32 flex-1 break-words">{nameOf(widget)}</span>
            <span className="flex items-center gap-2 text-sm text-muted-foreground">
              <span aria-hidden>{t('home.wide')}</span>
              <Switch
                aria-label={t('home.wideOf', { name: nameOf(widget) })}
                checked={widget.wide ?? false}
                onCheckedChange={wide => change({ ...widget, wide })}
              />
            </span>
            <Button
              variant="ghost"
              size="icon-sm"
              data-remove
              aria-label={t('home.remove', { name: nameOf(widget) })}
              onClick={({ currentTarget }) => remove(widget, currentTarget)}
            >
              <XIcon />
            </Button>
          </div>
        )}
      </Reorder>
      {next && widgets.length < mostWidgets && (
        <div className="flex flex-wrap items-end gap-2">
          <div className="flex min-w-48 flex-1 flex-col gap-1.5 sm:max-w-sm">
            <FieldLabel htmlFor={id}>{t('home.more')}</FieldLabel>
            <Select id={id} value={next.widget.id} onChange={({ target }) => setChosen(target.value)}>
              {groups.map(group => {
                const options = left
                  .filter(each => each.group === group)
                  .map(({ name, widget }) => (
                    <option key={widget.id} value={widget.id}>
                      {name}
                    </option>
                  ))
                return group === undefined ? (
                  options
                ) : (
                  <optgroup key={group} label={group}>
                    {options}
                  </optgroup>
                )
              })}
            </Select>
          </div>
          <Button variant="outline" onClick={() => onChange([...widgets, next.widget])}>
            <PlusIcon data-icon="inline-start" />
            {t('home.add')}
          </Button>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <Button onClick={onDone}>{t('done')}</Button>
        {onStartAgain && (
          <Button variant="ghost" onClick={onStartAgain}>
            {t('home.startAgain')}
          </Button>
        )}
      </div>
    </section>
  )
}

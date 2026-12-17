// The options of a choice.

import { PlusIcon, XIcon } from 'lucide-react'
import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import type { Field } from '../../shared/types.ts'
import { Button } from '../parts/button.tsx'
import { goTo } from '../parts/go-to.ts'
import { Input } from '../parts/input.tsx'
import { Reorder } from '../parts/reorder.tsx'
import { isNew, moved, newOption } from './draft.ts'

export function Options({ field, onChange }: { field: Field; onChange: (change: Partial<Field>) => void }) {
  const { t } = useTranslation()
  const list = useRef<HTMLDivElement>(null)
  const { options = [] } = field
  const shown = options.filter(each => !each.hidden)
  const hidden = options.filter(each => each.hidden)

  const change = (next: typeof shown) => onChange({ options: [...next, ...hidden] })
  /** Adds an option after one of them, and goes there. */
  const add = (after = shown.length - 1) => {
    goTo(
      () => change(shown.toSpliced(after + 1, 0, newOption())),
      () => list.current?.querySelectorAll('input')[after + 1],
    )
  }
  const remove = (index: number) => {
    const option = shown[index]!
    const start = field.default
    const fewer = () =>
      onChange({
        // A saved one is hidden. The server drops it for good if no entry uses it.
        options: isNew(option)
          ? options.filter(each => each !== option)
          : [...shown.toSpliced(index, 1), ...hidden, { ...option, hidden: true }],
        ...(start === option.id ? { default: undefined } : {}),
        ...(Array.isArray(start) ? { default: start.filter(each => each !== option.id) } : {}),
      })
    goTo(fewer, () => list.current?.querySelectorAll('input')[Math.max(index - 1, 0)])
  }

  return (
    <div ref={list} className="flex flex-col items-start gap-2">
      <span className="text-sm font-medium">{t('field.options')}</span>
      <Reorder
        items={shown}
        nameOf={each => each.name || t('field.unnamedOption')}
        onMove={(from, to) => change(moved(shown, from, to))}
        className="flex w-full flex-col gap-1.5 empty:hidden"
      >
        {(option, handle) => {
          const index = shown.indexOf(option)
          const name = option.name || t('field.unnamedOption')
          return (
            <div className="flex items-center gap-1 bg-card">
              {handle}
              <Input
                aria-label={t('field.optionName', { number: index + 1 })}
                value={option.name}
                maxLength={100}
                onChange={({ target }) =>
                  change(shown.map(each => (each === option ? { ...each, name: target.value } : each)))
                }
                onKeyDown={event => {
                  if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                    event.preventDefault()
                    add(index)
                  }
                  if (event.key === 'Backspace' && !option.name) {
                    event.preventDefault()
                    remove(index)
                  }
                }}
              />
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={t('field.removeOption', { name })}
                onClick={() => remove(index)}
              >
                <XIcon />
              </Button>
            </div>
          )
        }}
      </Reorder>
      <Button variant="outline" size="sm" onClick={() => add()}>
        <PlusIcon data-icon="inline-start" />
        {t('field.addOption')}
      </Button>
    </div>
  )
}

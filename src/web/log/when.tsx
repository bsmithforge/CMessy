// Choosing when something was so. Nearly always that is now, so anything else takes a click.

import { CalendarIcon, XIcon } from 'lucide-react'
import { useId, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { localTime } from '../../shared/fields/date.ts'
import { Button } from '../parts/button.tsx'
import { Input } from '../parts/input.tsx'

/** The day and time on the clock of whoever is looking, as everything else in the log shows them. */
function clock(at: string) {
  if (!at.includes('T')) return { day: at, time: '' }
  const [day = '', time = ''] = localTime(at, Intl.DateTimeFormat().resolvedOptions().timeZone).split(' ')
  return { day, time: time.slice(0, 5) }
}
const today = () => clock(new Date().toISOString()).day

export function When({
  at,
  onChange,
  canBeNow,
  invalid,
}: {
  /** A moment, or only a day. Nothing means now. */
  at: string | undefined
  onChange: (at: string | undefined) => void
  /** Not when correcting something, which always has a date. */
  canBeNow: boolean
  /** The ID of what says that this is wrong. */
  invalid: string | undefined
}) {
  const { t } = useTranslation()
  const id = useId()
  const box = useRef<HTMLDivElement>(null)
  const focus = (what: string) => requestAnimationFrame(() => box.current?.querySelector<HTMLElement>(what)?.focus())
  const { day, time } = at ? clock(at) : { day: '', time: '' }
  const set = (day: string, time: string) => onChange(time ? new Date(`${day}T${time}`).toISOString() : day)
  const wrong = invalid ? { 'aria-invalid': true, 'aria-describedby': invalid } : {}
  return (
    <div ref={box} className="flex flex-wrap items-center gap-1.5">
      {at ? (
        <>
          <Input
            id={id}
            type="date"
            className="w-36 bg-card"
            aria-label={t('log.day')}
            max={today()}
            value={day}
            // A date that is only half typed looks empty.
            onChange={({ target }) => target.value && set(target.value, time)}
            {...wrong}
          />
          <Input
            type="time"
            className="w-28 bg-card"
            aria-label={t('log.time')}
            value={time}
            onChange={({ target }) => target.validity.badInput || set(day, target.value)}
            {...wrong}
          />
          {canBeNow && (
            <Button
              variant="ghost"
              size="icon-sm"
              className="text-muted-foreground"
              aria-label={t('log.useNow')}
              onClick={() => {
                onChange(undefined)
                focus('button')
              }}
            >
              <XIcon />
            </Button>
          )}
        </>
      ) : (
        <Button
          variant="ghost"
          size="sm"
          className="text-muted-foreground"
          aria-label={t('log.whenNow')}
          onClick={() => {
            onChange(today())
            focus('input')
          }}
        >
          <CalendarIcon data-icon="inline-start" />
          {t('log.now')}
        </Button>
      )}
    </div>
  )
}

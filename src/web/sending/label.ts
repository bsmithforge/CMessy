// What a cell of the grid says, in words.

import type { TFunction } from 'i18next'
import { type Label, type Plan, today } from '../../shared/sending.ts'
import { locale } from '../text/format.ts'

/** A day in few letters, such as 16 Dec, with its year when that isn't this one. */
function shortDay(day: string) {
  const year = day.slice(0, 4) === String(new Date().getFullYear()) ? {} : { year: 'numeric' as const }
  const style = { day: 'numeric', month: 'short', timeZone: 'UTC', ...year } as const
  return new Intl.DateTimeFormat(locale(), style).format(new Date(`${day}T00:00:00Z`))
}

/** A plan's time is shown as the clocks of the place show it, where it was chosen. */
export function planText({ day, at }: Plan, zone: string, t: TFunction) {
  if (!at) return shortDay(day)
  const time = new Intl.DateTimeFormat(locale(), { timeStyle: 'short', timeZone: zone }).format(new Date(at))
  return t('sending.dayAndTime', { day: shortDay(day), time })
}

export function labelText({ is, planned, hold }: Label, zone: string, t: TFunction) {
  const said =
    is === 'due' && !planned!.at && planned!.day === today(zone)
      ? t('sending.dueToday')
      : is === 'due' || is === 'planned'
        ? t(`sending.${is}`, { day: planText(planned!, zone, t) })
        : t(`sending.${is}`)
  return hold ? t('sending.onHold', { label: said }) : said
}

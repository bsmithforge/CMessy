// Dates and numbers, the way people write them where this browser is from.

import i18next from 'i18next'
import type { Moment } from '../../shared/fields/date.ts'

/** The browser's own variety of the language the interface is in, such as British English. */
function locale() {
  const base = (code: string) => code.split('-')[0]
  return navigator.languages.find(each => base(each) === base(i18next.language)) ?? i18next.language
}

export const formatNumber = (value: number) =>
  new Intl.NumberFormat(locale(), { maximumFractionDigits: 20, useGrouping: 'min2' }).format(value)

/** Such as 2.4 MB. Counts in thousands, the way most computers show it. */
export function formatSize(bytes: number) {
  const units = ['byte', 'kilobyte', 'megabyte', 'gigabyte']
  const step = Math.min(Math.floor(Math.log2(Math.max(bytes, 1)) / 10), 3)
  return new Intl.NumberFormat(locale(), {
    style: 'unit',
    unit: units[step],
    unitDisplay: step ? 'short' : 'long',
    maximumFractionDigits: step > 1 ? 1 : 0,
  }).format(bytes / 1024 ** step)
}

/** A plain day has no time zone, so it has to stay the same everywhere. */
export const formatDay = (day: string) =>
  new Intl.DateTimeFormat(locale(), { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`))

const zoneName = (zone: string) => zone.split('/').at(-1)!.replaceAll('_', ' ')

/** A moment as the clocks in its own time zone show it. The zone is only named when it isn't the usual one. */
export function formatMoment({ at, zone }: Moment, usual: string) {
  const style = { dateStyle: 'medium', timeStyle: 'short', timeZone: zone } as const
  const text = new Intl.DateTimeFormat(locale(), style).format(new Date(at))
  return zone === usual ? text : `${text} (${zoneName(zone)})`
}

/** When something happened, as the clock of whoever is looking shows it. */
export const formatTime = (at: string) =>
  new Intl.DateTimeFormat(locale(), { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(at))
/** When something in the log was so, which can be only a day. */
export const formatWhen = (at: string) => (at.includes('T') ? formatTime(at) : formatDay(at))
export const formatDate = (at: string) =>
  new Intl.DateTimeFormat(locale(), { dateStyle: 'medium' }).format(new Date(at))

/** A month such as 2026-12. */
export const formatMonth = (month: string) =>
  new Intl.DateTimeFormat(locale(), { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${month}-01T00:00:00Z`),
  )

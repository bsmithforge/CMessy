import type { Rules } from './rules.ts'

/** A moment, and the time zone it belongs to. An event in Paris keeps Paris time wherever it is read. */
export interface Moment {
  /** In UTC, such as 2026-12-15T14:00:00.000Z */
  at: string
  zone: string
}

export function isZone(zone: unknown): zone is string {
  try {
    return typeof zone === 'string' && Boolean(new Intl.DateTimeFormat('en', { timeZone: zone }))
  } catch {
    return false
  }
}

export const isDay = (text: string) => {
  const time = /^\d{4}-\d\d-\d\d$/.test(text) ? Date.parse(`${text}T00:00:00Z`) : Number.NaN
  // Without this, 31 February would quietly become 3 March.
  return !Number.isNaN(time) && new Date(time).toISOString().startsWith(text)
}

/** Clock time in a zone, such as 2026-12-15 14:00 */
export function localTime(at: string, zone: string) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: zone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(new Date(at))
  const part = (type: string) => parts.find(each => each.type === type)!.value
  const seconds = part('second') === '00' ? '' : `:${part('second')}`
  return `${part('year').padStart(4, '0')}-${part('month')}-${part('day')} ${part('hour')}:${part('minute')}${seconds}`
}

/** The moment when a clock in some zone shows this time. */
export function momentAt(local: string, zone: string): string {
  const wanted = Date.parse(`${local.replace(' ', 'T')}Z`)
  const shown = (time: number) => Date.parse(`${localTime(new Date(time).toISOString(), zone).replace(' ', 'T')}Z`)
  // The second step settles times close to a change of clocks.
  let time = wanted - (shown(wanted) - wanted)
  time -= shown(time) - wanted
  return new Date(time).toISOString()
}

/** Plain days are stored as written, so a birthday never moves. */
export const date: Rules<string> = {
  expected: 'a date, such as 2026-12-15',
  check: value => (typeof value === 'string' && isDay(value) ? value : undefined),
  toText: value => value,
  fromText: text => text.match(/^(\d{4}-\d\d-\d\d)(?:[T ]\d\d:\d\d.*)?$/)?.[1],
}

export const dateTime: Rules<Moment> = {
  expected: 'a date and time with its offset, such as 2026-12-15T14:00:00+01:00',
  check: (value, _, zone) => {
    const moment = typeof value === 'string' ? { at: value, zone } : (value as Partial<Moment>)
    if (typeof moment.at !== 'string' || !isZone(moment.zone)) return undefined
    const isExact = /^(\d{4}-\d\d-\d\d)T\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:\d\d)$/.exec(moment.at)
    const time = isExact && isDay(isExact[1]!) ? Date.parse(moment.at) : Number.NaN
    return Number.isNaN(time) ? undefined : { at: new Date(time).toISOString(), zone: moment.zone }
  },
  // The day and the month it belongs to are those of its own time zone, as everyone sees it.
  sort: ({ at, zone }) => localTime(at, zone),
  toText: ({ at, zone }, _, usual) => localTime(at, zone) + (zone === usual ? '' : ` ${zone}`),
  fromText: (text, _, usual) => {
    const found = /^(\d{4}-\d\d-\d\d)(?:[T ](\d\d:\d\d(?::\d\d)?)(?:\.\d+)?)?(Z|[+-]\d\d:\d\d)?(?: ([\w/+-]+))?$/.exec(
      text,
    )
    if (!found) return undefined
    const [, day, time = '00:00', offset, zone = usual] = found
    if (!isDay(day!) || !/^([01]\d|2[0-3]):[0-5]\d/.test(time) || !isZone(zone)) return undefined
    return offset ? { at: `${day}T${time}${offset}`, zone } : { at: momentAt(`${day} ${time}`, zone), zone }
  },
}

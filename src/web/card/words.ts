// What a card says, in words.

import { useTranslation } from 'react-i18next'
import { daysFrom } from '../../shared/calendar.ts'
import type { Entry, ListedEntry } from '../../shared/entries.ts'
import { type Grid, today } from '../../shared/sending.ts'
import type { EntryType } from '../../shared/types.ts'
import { useWords } from '../entry/words.ts'
import { useMe } from '../screens/shell.tsx'
import { channelName, useChannels } from '../sending/read.ts'
import { languageName, locale } from '../text/format.ts'
import { type Card, cardOf, type Next } from './content.ts'

export interface Said extends Card {
  /** The values of the summary, joined. */
  line: string
  /** Each thing that comes next, in words. */
  said: string[]
}

/** An entry's card, and what it says. Lists leave formatted text out, and give their own grid. */
export function useCard(entry: Entry | ListedEntry, type: EntryType, page?: { grid?: Grid | undefined }): Said {
  const { t } = useTranslation()
  const words = useWords()
  const { timeZone } = useMe()
  const { data: channels } = useChannels(type.sending)
  const listed = !page
  const grid = page ? page.grid : (entry as ListedEntry).grid
  const card = cardOf(entry, type, { zone: timeZone, grid, channels, listed })
  const now = today(timeZone)
  const here = entry.language ?? type.language

  const say = (next: Next) => {
    switch (next.is) {
      case 'needed':
        return t('card.needed', { name: next.field.name })
      case 'unwritten':
        return t('card.unwritten', { language: languageName(next.language) })
      case 'date':
        return next.days < 2
          ? t(next.days ? 'card.dateTomorrow' : 'card.dateToday', { name: next.field.name })
          : t('card.dateIn', { name: next.field.name, count: next.days, day: dayIn(next.day, now) })
    }
    const channel = channels?.find(each => each.id === next.channel)
    const name = channel ? channelName(channel) : ''
    const where =
      next.language === here ? name : t('card.inLanguage', { channel: name, language: languageName(next.language) })
    if (next.is === 'due') return t('card.due', { where })
    const { day, at } = next.planned
    const days = daysFrom(now, day)
    const when = days === 0 ? t('card.today') : days === 1 ? t('card.tomorrow') : t('card.on', { day: dayIn(day, now) })
    const time = at && new Intl.DateTimeFormat(locale(), { timeStyle: 'short', timeZone }).format(new Date(at))
    return t('card.planned', { where, when: time ? t('card.at', { when, time }) : when })
  }

  return {
    ...card,
    line: card.summary
      .map(field => words(field, entry.values[field.key], entry.linked))
      .filter(Boolean)
      .join(' · '),
    // A channel's name comes a moment later than the entry. Until then, nothing is said about it.
    said: card.next.filter(each => !('channel' in each) || channels).map(say),
  }
}

/** A day in few letters: with its weekday within a week, and with its year when that isn't this one. */
function dayIn(day: string, now: string) {
  const days = daysFrom(now, day)
  const style: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', timeZone: 'UTC' }
  if (days > 0 && days < 7) style.weekday = 'short'
  if (day.slice(0, 4) !== now.slice(0, 4)) style.year = 'numeric'
  return new Intl.DateTimeFormat(locale(), style).format(new Date(`${day}T00:00:00Z`))
}

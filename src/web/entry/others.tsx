// Who else has an entry open, and whether they have changed it.

import { useQuery } from '@tanstack/react-query'
import { UsersIcon } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import type { Entry, Opening } from '../../shared/entries.ts'
import { ask, send } from '../api.ts'
import { formatList } from '../text/format.ts'

/** Only asks while the page is in view, so a forgotten tab doesn't count as someone being here. */
export function Others({
  entry: { id, marker },
  language,
  onChanged,
}: {
  entry: Entry
  /** Each language has a marker of its own. */
  language?: string | undefined
  onChanged: () => void
}) {
  const { t } = useTranslation()
  const { data } = useQuery({
    queryKey: ['open', id, language],
    queryFn: () =>
      send<Opening>('POST', `/entries/${id}/open${language ? `?language=${encodeURIComponent(language)}` : ''}`),
    refetchInterval: 20_000,
    gcTime: 0,
    retry: false,
  })
  const here = useRef({ marker, onChanged })
  here.current = { marker, onChanged }
  useEffect(() => {
    if (data && data.marker !== here.current.marker) here.current.onChanged()
  }, [data])
  useEffect(() => {
    const leave = () => void ask(`/entries/${id}/open`, { method: 'DELETE', keepalive: true }).catch(() => {})
    window.addEventListener('pagehide', leave)
    return () => {
      window.removeEventListener('pagehide', leave)
      leave()
    }
  }, [id])
  const names = data?.others.map(each => each.name) ?? []
  return (
    <p role="status" className="flex items-center gap-1.5 text-sm text-muted-foreground empty:hidden">
      {names.length > 0 && (
        <>
          <UsersIcon aria-hidden className="size-4 shrink-0" />
          {t('entry.alsoOpen', { count: names.length, names: formatList(names) })}
        </>
      )}
    </p>
  )
}

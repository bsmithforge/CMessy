// The earlier versions of an entry: a list of them, and one by itself.

import { useMutation, useQuery } from '@tanstack/react-query'
import { Link, useNavigate, useParams, useSearch } from '@tanstack/react-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { type Entry, sessionMinutes } from '../../shared/entries.ts'
import { isEmpty } from '../../shared/fields/index.ts'
import type { History, Version, VersionItem } from '../../shared/history.ts'
import type { EntryType } from '../../shared/types.ts'
import { ask, isAbout, queries, send, useTypes } from '../api.ts'
import { LanguageTabs } from '../entry/languages.tsx'
import { refreshLists } from '../entry/trash.tsx'
import { Value } from '../entry/value.tsx'
import type { Kindly } from '../entry/words.ts'
import { Changed } from '../history/changed.tsx'
import { Mark } from '../history/mark.tsx'
import { Sentences } from '../history/sentences.tsx'
import { Button } from '../parts/button.tsx'
import { ProblemText } from '../parts/form.tsx'
import { panel } from '../parts/panel.tsx'
import { SwitchRow } from '../parts/switch-row.tsx'
import { formatTime } from '../text/format.ts'
import { Back, NotFound, Page } from './shell.tsx'

/** Each language has a history of its own. Without one, it is that of the first language. */
const inLanguage = (language: string | undefined) => (language ? `?language=${encodeURIComponent(language)}` : '')
const searchOf = (language: string | undefined) => (language ? { language } : {})

const useHistory = (id: string, language: string | undefined) =>
  useQuery({
    queryKey: ['history', id, language],
    queryFn: () => ask<History>(`/entries/${id}/history${inLanguage(language)}`),
    // An old list would move under someone's finger once the new one arrives.
    gcTime: 0,
  })

const useTypeOf = (entry: { type: string } | undefined) => useTypes().data?.find(each => each.id === entry?.type)

/** Nothing for an ordinary change, which says enough by itself. */
function Kind({ item: { kind, from }, items = [] }: { item: VersionItem; items: VersionItem[] | undefined }) {
  const { t } = useTranslation()
  if (kind === 'changed') return null
  const time = from ? formatTime(from) : ''
  const name = items.find(each => each.at === from)?.by.name
  return <p>{name ? t('history.kinds.restoredFrom', { name, time }) : t(`history.kinds.${kind}`, { time })}</p>
}

export function HistoryScreen() {
  const { t } = useTranslation()
  const { id } = useParams({ from: '/inside/entries/$id/history' })
  const { language } = useSearch({ from: '/inside/entries/$id/history' })
  const { data: history, error } = useHistory(id, language)
  const type = useTypeOf(history)
  if (error && !history) return isAbout(error, 'not_found') ? <NotFound /> : <ProblemText error={error} />
  if (!history || !type) return null
  const { title, items, isCut, most, linked } = history
  const name = title || t('entry.untitled')
  const now = items.find(each => each.kind !== 'aside')
  return (
    <Page
      title={t('history.title')}
      before={
        <Back to="/entries/$id" params={{ id }} search={searchOf(language)}>
          {name}
        </Back>
      }
    >
      <LanguageTabs id={id} type={type} to="/entries/$id/history" />
      <div className="flex flex-col gap-3">
        <ol aria-label={t('history.of', { name })} {...panel('list')}>
          {items.map(item => (
            <li key={item.id} className="flex flex-col gap-1 px-4 py-3 text-sm">
              <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <Link
                  to="/entries/$id/history/$version"
                  params={{ id, version: item.id }}
                  search={searchOf(language)}
                  className="font-medium text-link hover:underline"
                >
                  {formatTime(item.at)}
                </Link>
                <span className="text-muted-foreground">{item.by.name}</span>
                {item === now && (
                  <span data-slot="chip" className="rounded-md bg-secondary px-2 py-0.5">
                    {t('history.now')}
                  </span>
                )}
              </p>
              <Kind item={item} items={items} />
              <Sentences changes={item.changes} type={type} linked={linked} />
            </li>
          ))}
        </ol>
        <div className="flex flex-col gap-1 text-sm text-muted-foreground">
          <p>{t('history.hint', { minutes: sessionMinutes })}</p>
          {isCut && <p>{t('history.isCut', { count: most })}</p>}
          {type.fields.some(each => each.running && !each.hidden) && <p>{t('history.inLog')}</p>}
        </div>
      </div>
    </Page>
  )
}

export function VersionScreen() {
  const { t } = useTranslation()
  const { id, version } = useParams({ from: '/inside/entries/$id/history/$version' })
  const { language } = useSearch({ from: '/inside/entries/$id/history/$version' })
  const { data, error } = useQuery({
    queryKey: ['history', id, language, version],
    queryFn: () => ask<Version>(`/entries/${id}/history/${version}${inLanguage(language)}`),
    gcTime: 0,
  })
  const { data: history } = useHistory(id, language)
  const type = useTypeOf(data)
  const [isMarking, setMarking] = useState(true)
  if (error && !data) return isAbout(error, 'not_found') ? <NotFound /> : <ProblemText error={error} />
  if (!data || !type) return null
  // What was set aside never came before or after anything.
  const line = history?.items.filter(each => each.kind !== 'aside' || each.id === version) ?? []
  const at = line.findIndex(each => each.id === version)
  const [newer, older] = [line[at - 1], at < 0 ? undefined : line[at + 1]]
  return (
    <Page
      title={data.title || t('entry.untitled')}
      before={
        <Back to="/entries/$id/history" params={{ id }} search={searchOf(language)}>
          {t('history.title')}
        </Back>
      }
    >
      <section {...panel('box', 'flex flex-col gap-4 text-sm')}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 flex-1 basis-60 flex-col gap-1">
            <p className="font-medium">{t('history.said', { name: data.by.name, time: formatTime(data.at) })}</p>
            <Kind item={data} items={history?.items} />
            {data.isNow && <p>{t('history.isNow')}</p>}
          </div>
          <nav aria-label={t('history.title')} className="flex gap-2">
            <Step id={id} language={language} to={older} text={t('history.older')} />
            <Step id={id} language={language} to={newer} text={t('history.newer')} />
          </nav>
        </div>
        {data.mayRestore && <Restore id={id} language={language} version={data} />}
        {data.was && <SwitchRow label={t('history.mark')} checked={isMarking} onChange={setMarking} />}
      </section>
      <Fields version={data} type={type} isMarking={isMarking} />
    </Page>
  )
}

function Step({
  id,
  language,
  to,
  text,
}: {
  id: string
  language: string | undefined
  to: VersionItem | undefined
  text: string
}) {
  if (!to)
    return (
      <Button variant="outline" size="sm" disabled>
        {text}
      </Button>
    )
  return (
    <Button
      variant="outline"
      size="sm"
      nativeButton={false}
      render={<Link to="/entries/$id/history/$version" params={{ id, version: to.id }} search={searchOf(language)} />}
    >
      {text}
    </Button>
  )
}

function Restore({ id, language, version }: { id: string; language: string | undefined; version: Version }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { mutate, isPending, error } = useMutation({
    mutationFn: () =>
      send<Entry>('POST', `/entries/${id}/history/${version.id}/restore${inLanguage(language)}`, {
        marker: version.marker,
      }),
    onSuccess: async () => {
      await navigate({ to: '/entries/$id', params: { id }, search: searchOf(language) })
      await Promise.all([queries.invalidateQueries({ queryKey: ['history', id] }), refreshLists()])
    },
    // Someone was faster. Loading it again brings the marker that the next try needs.
    onError: error => isAbout(error, 'changed') && queries.invalidateQueries({ queryKey: ['history', id] }),
  })
  return (
    <div className="flex flex-col items-start gap-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Button disabled={isPending} onClick={() => mutate()}>
          {t(version.kind === 'aside' ? 'history.use' : 'history.restore')}
        </Button>
        <p className="text-muted-foreground">{t('history.restoreHint')}</p>
      </div>
      {isAbout(error, 'changed') ? (
        <p role="alert" className="text-destructive">
          {t('history.meanwhile')}
        </p>
      ) : (
        <ProblemText error={error} />
      )}
    </div>
  )
}

/** Everything it said, and with marks also what it said before. */
function Fields({ version, type, isMarking }: { version: Version; type: EntryType; isMarking: boolean }) {
  const { was, linked } = version
  const isCompared = isMarking && was !== undefined
  const extras = [
    ...version.extra,
    ...(isCompared ? was.extra.filter(each => !version.extra.some(one => one.id === each.id)) : []),
  ]
  const rows: { field: Kindly & { id: string; name: string }; now: unknown; before: unknown; oldName?: string }[] = [
    ...type.fields
      .filter(each => !each.hidden && !each.running)
      .map(field => ({ field, now: version.values[field.key], before: was?.values[field.key] }))
      // The heading says it already.
      .filter(({ field, now, before }) => !field.title || (isCompared && now !== before)),
    ...extras.map(field => ({
      field,
      now: version.extra.find(each => each.id === field.id)?.value,
      before: was?.extra.find(each => each.id === field.id)?.value,
      oldName: was?.extra.find(each => each.id === field.id)?.name ?? field.name,
    })),
  ].filter(({ now, before }) => !isEmpty(now) || (isCompared && !isEmpty(before)))
  return (
    <dl className="flex flex-col gap-5">
      {rows.map(({ field, now, before, oldName = field.name }) => (
        <div key={field.id} className="flex flex-col gap-1">
          <dt className="break-words text-sm text-muted-foreground">
            {isCompared && oldName !== field.name ? (
              <>
                <Mark how="removed">{oldName}</Mark> <Mark how="added">{field.name}</Mark>
              </>
            ) : (
              field.name
            )}
          </dt>
          <dd>
            {isCompared ? (
              <Changed field={field} was={before} now={now} linked={linked} />
            ) : (
              <Value field={field} value={now} linked={linked} />
            )}
          </dd>
        </div>
      ))}
    </dl>
  )
}

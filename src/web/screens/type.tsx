// The entries of one type, and those in its trash.

import { useInfiniteQuery } from '@tanstack/react-query'
import { Link, useNavigate, useParams, useSearch } from '@tanstack/react-router'
import { ArrowUpDownIcon, Columns3Icon, ListFilterIcon, LockIcon, PlusIcon, Rows3Icon } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { can } from '../../shared/access.ts'
import type { Entry, Linked } from '../../shared/entries.ts'
import type { EntryType } from '../../shared/types.ts'
import { type EntryList, emptyShape, type Shape } from '../../shared/views.ts'
import { ask, isAbout, useTypes } from '../api.ts'
import { same } from '../entry/draft.ts'
import { DeleteForGood, daysLeft, Restore, refreshLists } from '../entry/trash.tsx'
import { ColumnPanel, GroupPanel, SortPanel } from '../list/arrange.tsx'
import { FilterPanel } from '../list/filter.tsx'
import { isShaped, useParts } from '../list/parts.ts'
import { SearchBox } from '../list/search-box.tsx'
import { Table } from '../list/table.tsx'
import { useViews, ViewActions, ViewTabs } from '../list/views.tsx'
import { Button, buttonVariants } from '../parts/button.tsx'
import { ProblemText } from '../parts/form.tsx'
import { ShowMore, useList } from '../parts/list.tsx'
import { TypeIcon } from '../parts/type-icon.tsx'
import { Back, NotFound, Page, useMe } from './shell.tsx'

/** Finds the type an address is about. */
function WithType({ children }: { children: (type: EntryType) => ReactNode }) {
  const { key } = useParams({ strict: false })
  const { data: types, error } = useTypes()
  const type = types?.find(each => each.key === key)
  if (!types) return <ProblemText error={error} />
  return type ? children(type) : <NotFound />
}

export const TypeScreen = () => <WithType>{type => <Entries key={type.id} type={type} />}</WithType>
export const TrashScreen = () => (
  <WithType>{type => (type.level === 'edit' ? <Trash key={type.id} type={type} /> : <NotFound />)}</WithType>
)

type Panel = 'filter' | 'sort' | 'group' | 'columns'

function Entries({ type }: { type: EntryType }) {
  const { t } = useTranslation()
  const { access } = useMe()
  const navigate = useNavigate()
  const { view: viewId, shape: changed, text = '' } = useSearch({ from: '/inside/t/$key' })
  const { views, error: viewsError } = useViews(type.id)
  const parts = useParts(type)
  const view = views?.find(each => each.id === viewId)
  const usual = view?.shape ?? emptyShape
  const shape = changed ?? usual
  const [panel, setPanel] = useState<Panel>()
  // What was just picked has a name here before the server answers with it.
  const [picked, setPicked] = useState<Linked[]>([])

  // A view has to arrive before its list, or everything would show for a moment.
  const isReady = !viewId || views !== undefined
  const list = useEntries(type.id, shape, text, isReady && (!viewId || view !== undefined))
  const linked = [...picked, ...list.linked]
  const canEdit = type.level === 'edit'

  const go = (next: { shape?: Shape; text?: string }) => {
    const shape = 'shape' in next ? next.shape : changed
    const words = next.text ?? text
    return navigate({
      to: '/t/$key',
      params: { key: type.key },
      search: {
        ...(viewId ? { view: viewId } : {}),
        ...(shape && !same(shape, usual) ? { shape } : {}),
        ...(words ? { text: words } : {}),
      },
      // Otherwise the back button would go through every letter that was typed.
      replace: true,
    })
  }
  const reshape = (change: Partial<Shape>) => go({ shape: { ...shape, ...change } })
  const isChanged = changed !== undefined && !same(changed, usual)
  const shaped = isShaped(shape, text)
  const { conditions, sort, group } = shape
  const buttons: [Panel, typeof ListFilterIcon, number][] = [
    ['filter', ListFilterIcon, conditions.length],
    ['sort', ArrowUpDownIcon, sort.length],
    ['group', Rows3Icon, group ? 1 : 0],
    ['columns', Columns3Icon, 0],
  ]
  const isEmptyType = list.items?.length === 0 && !shaped
  return (
    <Page
      wide
      title={type.plural}
      icon={<TypeIcon {...type} className="size-9 rounded-lg text-xl" />}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {can(access, 'types') && canEdit && (
            <Link to="/types/$id" params={{ id: type.id }} className={buttonVariants({ variant: 'outline' })}>
              {t('type.changeThis')}
            </Link>
          )}
          {canEdit && (
            <Link to="/entries/$id" params={{ id: 'new' }} search={{ type: type.key }} className={buttonVariants()}>
              <PlusIcon data-icon="inline-start" />
              {t('entry.add', { name: type.name })}
            </Link>
          )}
        </div>
      }
    >
      {type.private && (
        <p className="-mt-4 flex items-center gap-1.5 text-sm text-muted-foreground">
          <LockIcon aria-hidden className="size-4" />
          {t('type.privateHint')}
        </p>
      )}
      <ProblemText error={viewsError} />
      {views && (views.length > 0 || viewId) && <ViewTabs type={type} views={views} />}
      {viewId && views && !view ? (
        <p className="text-muted-foreground">{t('views.gone')}</p>
      ) : isEmptyType ? (
        <div className="flex flex-col items-start gap-3 rounded-xl border border-dashed p-8">
          <h2 className="font-medium">{t('entry.none')}</h2>
          <p className="max-w-prose text-sm text-muted-foreground">
            {t(canEdit ? 'entry.noneHint' : 'entry.noneHintOthers')}
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <SearchBox key={type.id} text={text} onChange={text => go({ text })} label={t('list.search')} />
            {buttons.map(([name, Icon, count]) => (
              <Button
                key={name}
                variant="outline"
                aria-expanded={panel === name}
                aria-controls="list-panel"
                onClick={() => setPanel(panel === name ? undefined : name)}
              >
                <Icon data-icon="inline-start" />
                {t(`list.${name}`)}
                {count > 0 && (
                  <span className="rounded-full bg-primary px-1.5 text-xs text-primary-foreground tabular-nums">
                    {count}
                  </span>
                )}
              </Button>
            ))}
          </div>
          {panel && (
            <section
              id="list-panel"
              aria-label={t(`list.${panel}`)}
              className="rounded-xl border bg-muted/30 p-3 sm:p-4"
            >
              {panel === 'filter' && (
                <FilterPanel
                  type={type.id}
                  parts={parts}
                  value={shape}
                  onChange={reshape}
                  linked={linked}
                  onPicked={each => setPicked(all => [...all, each])}
                />
              )}
              {panel === 'sort' && <SortPanel parts={parts} shape={shape} onChange={reshape} />}
              {panel === 'group' && <GroupPanel parts={parts} shape={shape} onChange={reshape} />}
              {panel === 'columns' && <ColumnPanel parts={parts} shape={shape} onChange={reshape} type={type} />}
            </section>
          )}
          <div className="flex min-h-7 flex-wrap items-center justify-between gap-2">
            <p role="status" className="text-sm text-muted-foreground">
              {list.total !== undefined && !list.error && t('type.entries', { count: list.total })}
            </p>
            <ViewActions
              key={viewId}
              type={type}
              view={view}
              shape={shape}
              changed={isChanged}
              onReset={() => go({ shape: usual })}
            />
          </div>
          {list.error ? (
            <ListProblem error={list.error} />
          ) : list.items?.length === 0 ? (
            <div className="flex flex-col items-start gap-3 rounded-xl border border-dashed p-8">
              <p>{t('list.nothingFits')}</p>
              <Button variant="outline" onClick={() => go({ shape: { ...shape, conditions: [] }, text: '' })}>
                {t('list.showAll')}
              </Button>
            </div>
          ) : (
            list.items && (
              <Table
                type={type}
                parts={parts}
                shape={{ ...shape, group: list.group }}
                onSort={sort => reshape({ sort })}
                items={list.items}
                groups={list.groups}
                label={view?.name ?? type.plural}
              />
            )
          )}
          {!list.error && <ShowMore list={list} />}
        </div>
      )}
      {canEdit && (
        <Link
          to="/t/$key/trash"
          params={{ key: type.key }}
          className="self-start text-sm text-muted-foreground hover:underline"
        >
          {t('trash.open')}
        </Link>
      )}
    </Page>
  )
}

/** Why there is no list, when what it is shaped by has changed since. An empty list would be misleading. */
function ListProblem({ error }: { error: unknown }) {
  const { t } = useTranslation()
  const reason = isAbout(error, 'unseen')
    ? t('list.unseen')
    : isAbout(error, 'unknown_name') || isAbout(error, 'invalid_value')
      ? t('list.broken')
      : undefined
  return reason ? (
    <p role="alert" className="rounded-xl border border-dashed p-8">
      {reason}
    </p>
  ) : (
    <ProblemText error={error} />
  )
}

/** The entries of a list, one page after another, with what else the server says about them. */
function useEntries(type: string, shape: Shape, text: string, enabled: boolean) {
  const { columns: _, ...asked } = shape
  const query = new URLSearchParams({ type, ...(text ? { text } : {}), shape: JSON.stringify(asked) }).toString()
  const { data, ...rest } = useInfiniteQuery({
    queryKey: ['entries', type, query],
    // The groups belong to what was asked then, also while the next answer is on its way.
    queryFn: async ({ pageParam }) => ({
      ...(await ask<EntryList>(`/entries?${query}&after=${pageParam}`)),
      group: shape.group,
    }),
    initialPageParam: '',
    getNextPageParam: page => page.next,
    // The list before stays until the next one is there.
    placeholderData: (before, query) => (query?.queryKey[1] === type ? before : undefined),
    enabled,
  })
  const pages = data?.pages ?? []
  return {
    ...rest,
    items: data && pages.flatMap(each => each.items),
    groups: pages.flatMap(each => each.groups),
    linked: pages.flatMap(each => each.linked),
    total: pages[0]?.total,
    group: pages[0]?.group ?? null,
  }
}

function Trash({ type }: { type: EntryType }) {
  const { t } = useTranslation()
  const { access } = useMe()
  const list = useList<Entry>('entries', `/entries?type=${type.id}&trashed=true`)
  return (
    <Page
      title={t('trash.title', { name: type.plural })}
      before={
        <Back to="/t/$key" params={{ key: type.key }}>
          {type.plural}
        </Back>
      }
    >
      <p className="-mt-4 text-muted-foreground">{t('trash.hint')}</p>
      <ProblemText error={list.error} />
      {list.items?.length === 0 && <p>{t('trash.empty')}</p>}
      {list.items && list.items.length > 0 && (
        <ul className="divide-y rounded-xl border bg-card">
          {list.items.map(entry => (
            <li key={entry.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <span className="flex min-w-0 flex-1 basis-48 flex-col">
                <Link
                  to="/entries/$id"
                  params={{ id: entry.id }}
                  className="self-start truncate font-medium hover:underline"
                >
                  {entry.title || t('entry.untitled')}
                </Link>
                <span className="text-sm text-muted-foreground">
                  {t('trash.left', { count: daysLeft(entry.trashed!) })}
                </span>
              </span>
              <Restore entry={entry} onDone={refreshLists} />
              {can(access, 'purge') && <DeleteForGood entry={entry} onDone={refreshLists} />}
            </li>
          ))}
        </ul>
      )}
      <ShowMore list={list} />
    </Page>
  )
}

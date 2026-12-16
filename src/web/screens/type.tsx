// The entries of one type, and those in its trash.

import { Link, useParams } from '@tanstack/react-router'
import { LockIcon, PlusIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { can } from '../../shared/access.ts'
import type { EntrySummary } from '../../shared/entries.ts'
import type { EntryType } from '../../shared/types.ts'
import { useTypes } from '../api.ts'
import { DeleteForGood, daysLeft, Restore, refreshLists } from '../entry/trash.tsx'
import { useWords } from '../entry/value.tsx'
import { buttonVariants } from '../parts/button.tsx'
import { ProblemText } from '../parts/form.tsx'
import { ShowMore, useList } from '../parts/list.tsx'
import { TypeIcon } from '../parts/type-icon.tsx'
import { formatDate } from '../text/format.ts'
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

function Entries({ type }: { type: EntryType }) {
  const { t } = useTranslation()
  const { access } = useMe()
  const words = useWords()
  const list = useList<EntrySummary>('entries', `/entries?type=${type.id}`)
  const canEdit = type.level === 'edit'
  const add = (
    <Link to="/entries/$id" params={{ id: 'new' }} search={{ type: type.key }} className={buttonVariants()}>
      <PlusIcon data-icon="inline-start" />
      {t('entry.add', { name: type.name })}
    </Link>
  )
  const columns = type.fields.filter(each => each.inList && !each.title && !each.hidden)
  return (
    <Page
      title={type.plural}
      icon={<TypeIcon {...type} className="size-9 rounded-lg text-xl" />}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {can(access, 'types') && canEdit && (
            <Link to="/types/$id" params={{ id: type.id }} className={buttonVariants({ variant: 'outline' })}>
              {t('type.changeThis')}
            </Link>
          )}
          {canEdit && add}
        </div>
      }
    >
      {type.private && (
        <p className="-mt-4 flex items-center gap-1.5 text-sm text-muted-foreground">
          <LockIcon aria-hidden className="size-4" />
          {t('type.privateHint')}
        </p>
      )}
      <ProblemText error={list.error} />
      {list.items?.length === 0 && (
        <div className="flex flex-col items-start gap-3 rounded-xl border border-dashed p-8">
          <h2 className="font-medium">{t('entry.none')}</h2>
          <p className="max-w-prose text-sm text-muted-foreground">
            {t(canEdit ? 'entry.noneHint' : 'entry.noneHintOthers')}
          </p>
        </div>
      )}
      {list.items && list.items.length > 0 && (
        <ul className="divide-y overflow-hidden rounded-xl border bg-card">
          {list.items.map(entry => {
            const values = columns
              .map(field => ({ ...field, text: words(field, entry.values[field.key], entry.linked) }))
              .filter(each => each.text)
            return (
              <li key={entry.id}>
                <Link
                  to="/entries/$id"
                  params={{ id: entry.id }}
                  className="flex flex-wrap items-baseline gap-x-4 gap-y-1 px-4 py-3 outline-none hover:bg-muted/60 focus-visible:bg-muted"
                >
                  <span className="flex min-w-0 flex-1 basis-60 flex-col">
                    <span className="truncate font-medium">{entry.title || t('entry.untitled')}</span>
                    {values.length > 0 && (
                      <span className="flex flex-wrap gap-x-4 text-sm text-muted-foreground">
                        {values.map(each => (
                          <span key={each.id} className="max-w-full truncate" title={each.name}>
                            <span className="sr-only">{each.name}: </span>
                            {each.text}
                          </span>
                        ))}
                      </span>
                    )}
                  </span>
                  <span className="text-sm text-muted-foreground">{formatDate(entry.changed.at)}</span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
      <ShowMore list={list} />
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

function Trash({ type }: { type: EntryType }) {
  const { t } = useTranslation()
  const { access } = useMe()
  const list = useList<EntrySummary>('entries', `/entries?type=${type.id}&trashed=true`)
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

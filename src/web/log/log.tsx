// The log of an entry: its notes and the values of its running fields together, newest first.

import { useMutation } from '@tanstack/react-query'
import { EllipsisIcon } from 'lucide-react'
import { type ReactNode, type Ref, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { can } from '../../shared/access.ts'
import type { Entry, Linked } from '../../shared/entries.ts'
import { isEmpty } from '../../shared/fields/index.ts'
import type { LogItem, Log as Page, Said } from '../../shared/log.ts'
import { translated } from '../../shared/translations.ts'
import type { EntryType } from '../../shared/types.ts'
import { queries, send } from '../api.ts'
import type { FormState } from '../entry/fields.tsx'
import type { InputField } from '../entry/input.tsx'
import { DeleteSaid } from '../entry/trash.tsx'
import { LinkedName, Value } from '../entry/value.tsx'
import { Button } from '../parts/button.tsx'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '../parts/dropdown-menu.tsx'
import { ProblemText } from '../parts/form.tsx'
import { ShowMore, useList } from '../parts/list.tsx'
import { panel } from '../parts/panel.tsx'
import { Select } from '../parts/select.tsx'
import { useMe } from '../screens/shell.tsx'
import { formatTime, formatWhen } from '../text/format.ts'
import { Formatted } from '../write/formatted.tsx'
import { linksApart } from './links.ts'
import { Say } from './say.tsx'

type LoggedField = InputField & { id: string; called: string }

/** Every field whose values can be in the log. Items call those of the type by their key. */
const fieldsOf = (type: EntryType, entry: Entry): LoggedField[] => [
  ...type.fields.filter(each => !each.hidden).map(each => ({ ...each, called: each.key })),
  ...entry.extra.map(each => ({ ...each, many: true, to: [], called: each.id })),
]

/** Every log on screen, after something was added to it or corrected. */
export const refreshLog = () => queries.invalidateQueries({ queryKey: ['log'] })

export function Log({
  type,
  entry,
  only: chosen,
  onOnly,
  form,
  onChanged = async () => {},
  place,
}: {
  type: EntryType
  entry: Entry
  /** "notes", the ID of a field, or nothing for everything. */
  only: string
  onOnly: (only: string) => void
  /** Missing for those who can only look. */
  form?: FormState
  onChanged?: () => Promise<unknown>
  place: Ref<HTMLElement>
}) {
  const { t } = useTranslation()
  const id = useId()
  const fields = fieldsOf(type, entry)
  // Read or written in another language, a note shows its translation there, if someone made one.
  const language = entry.language === type.language ? undefined : entry.language
  // One of its own that stopped running still has the values it got until then.
  const running = fields.filter(
    each => entry.last[each.called] || entry.extra.some(one => one.id === each.id && one.last),
  )
  // What it was narrowed to can be removed meanwhile.
  const only = chosen === 'notes' ? running.length > 0 && chosen : running.find(each => each.id === chosen)?.id
  const query = only === 'notes' ? '?notes=true' : only ? `?field=${only}` : ''
  const list = useList<LogItem, Page>('log', `/entries/${entry.id}/log${query}`, true, true)
  const linked = [...(list.pages?.flatMap(each => each.linked) ?? []), ...(form?.linked ?? entry.linked)]
  const isEmptyLog = list.items?.length === 0
  if (!form && !only && (isEmptyLog || !list.items)) return <ProblemText error={list.error} />
  return (
    <section ref={place} aria-labelledby={id} className="flex scroll-mt-6 flex-col gap-4 border-t pt-6">
      <div className="flex min-h-8 flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 id={id} className="font-medium">
          {t('log.title')}
        </h2>
        {running.length > 0 && (
          <Select
            className="w-auto max-w-60"
            aria-label={t('log.show')}
            value={only || ''}
            onChange={({ target }) => onOnly(target.value)}
          >
            <option value="">{t('log.everything')}</option>
            <option value="notes">{t('log.notes')}</option>
            {running.map(each => (
              <option key={each.id} value={each.id}>
                {each.name}
              </option>
            ))}
          </Select>
        )}
      </div>
      {form && (
        // Only out of sight beside the values of one field, so that a note that isn't finished stays.
        <div hidden={Boolean(only) && only !== 'notes'}>
          <Say onSend={form.onAdd} linked={linked} onPicked={form.onPicked} self={entry.id} />
        </div>
      )}
      <ProblemText error={list.error} />
      {isEmptyLog && only && <p className="text-sm text-muted-foreground">{t('log.nothing')}</p>}
      {list.items && !isEmptyLog && (
        <ol {...panel('list', list.isPlaceholderData ? 'opacity-60' : '')}>
          {list.items.map(item => (
            <Item
              key={item.id}
              entry={entry.id}
              item={item}
              field={fields.find(each => each.called === item.field)}
              linked={linked}
              form={item.from ? undefined : form}
              onChanged={onChanged}
              language={language}
            />
          ))}
        </ol>
      )}
      <ShowMore list={list} />
    </section>
  )
}

interface ItemProps {
  entry: string
  item: LogItem
  field: LoggedField | undefined
  linked: Linked[]
  form: FormState | undefined
  onChanged: () => Promise<unknown>
  language: string | undefined
}

function Item({ entry, item, field, linked, form, onChanged, language }: ItemProps) {
  const { t } = useTranslation()
  const { access } = useMe()
  const row = useRef<HTMLLIElement>(null)
  // As it was when someone started correcting it, so that the server notices a faster person.
  const [correcting, setCorrecting] = useState<LogItem>()
  const { at, added, removed, earlier, from } = item
  const path = `/entries/${entry}/log/${item.id}`
  const changed = () => Promise.all([refreshLog(), onChanged()])
  // What was clicked is gone by then, so the next place to go on from is the item itself.
  const stay = () => requestAnimationFrame(() => row.current?.focus())
  const move = useMutation({
    mutationFn: (isRemoved: boolean) => (isRemoved ? send('DELETE', path) : send('POST', `${path}/restore`)),
    onSuccess: changed,
    onSettled: stay,
  })
  const names = { time: formatWhen(at), name: added.by.name }
  const when = t(at === added.at ? 'log.said' : 'log.saidLater', { ...names, later: formatTime(added.at) })
  // What was written elsewhere is here because it links to this one.
  const links = item.links.filter(id => id !== entry)
  const shown = <Content said={{ ...item, links }} field={field} linked={linked} language={language} />
  return (
    <li
      ref={row}
      tabIndex={-1}
      className="relative flex flex-col gap-2 px-4 py-3 text-sm outline-none focus-visible:bg-muted/50"
    >
      {removed ? (
        <details>
          <summary className="cursor-pointer text-muted-foreground">
            {t('log.removedBy', { name: removed.by.name, time: formatTime(removed.at) })}
          </summary>
          <div className="mt-3 flex flex-col items-start gap-2">
            <p className="text-muted-foreground">{when}</p>
            {shown}
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" disabled={move.isPending} onClick={() => move.mutate(false)}>
                {t('log.restore')}
              </Button>
              {can(access, 'purge') && <DeleteSaid path={path} onDone={changed} />}
            </div>
          </div>
        </details>
      ) : (
        <>
          <p className={`text-muted-foreground ${form ? 'pe-9' : ''}`}>{when}</p>
          {correcting && form ? (
            <>
              {field && <p className="font-medium">{field.name}</p>}
              <Say
                autoFocus
                {...(field ? { field, label: field.name } : {})}
                before={correcting}
                onSend={said => send('PATCH', path, { ...said, marker: correcting.marker }).then(changed)}
                onSent={() => {
                  setCorrecting(undefined)
                  stay()
                }}
                onCancel={() => {
                  setCorrecting(undefined)
                  stay()
                }}
                linked={linked}
                onPicked={form.onPicked}
                self={form.self}
              />
            </>
          ) : (
            shown
          )}
          {from && (
            <p className="flex min-w-0 flex-wrap items-center gap-x-2 text-muted-foreground">
              {t('log.writtenIn')} <LinkedName id={from.id} linked={[from]} />
            </p>
          )}
          {earlier.length > 0 && !correcting && (
            <details>
              <summary className="cursor-pointer text-muted-foreground">
                {t('log.corrected', { count: earlier.length })}
              </summary>
              <ol className="mt-2 flex flex-col gap-3 border-s-2 ps-3">
                {earlier.map(each => (
                  <li key={each.corrected.at} className="flex flex-col gap-1">
                    <p className="text-muted-foreground">
                      {t('log.before', { name: each.corrected.by.name, time: formatTime(each.corrected.at) })}
                    </p>
                    {each.at !== at && <p>{formatWhen(each.at)}</p>}
                    <Content said={each} field={field} linked={linked} />
                  </li>
                ))}
              </ol>
            </details>
          )}
          {form && !correcting && (
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="absolute end-2 top-2 text-muted-foreground"
                    aria-label={t('log.change', names)}
                  />
                }
              >
                <EllipsisIcon />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => setCorrecting(item)}>{t('log.correct')}</DropdownMenuItem>
                <DropdownMenuItem onClick={() => move.mutate(true)}>{t('log.remove')}</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </>
      )}
      <ProblemText error={move.error} />
    </li>
  )
}

/** What it says: a value and perhaps a remark, or a note and what it links to. */
function Content({
  said,
  field,
  linked,
  language,
}: {
  said: Said
  field: LoggedField | undefined
  linked: Linked[]
  language?: string | undefined
}): ReactNode {
  const { t } = useTranslation()
  const { value } = said
  const text = translated(said, 'text', language)
  const links = linksApart(said)
  return (
    <>
      {field && (
        <div className={`flex flex-wrap gap-x-2 ${field.kind === 'file' ? 'items-start' : 'items-baseline'}`}>
          <span className="font-medium">{t('list.nameOf', { name: field.name })}</span>
          {isEmpty(value) ? (
            <span className="text-muted-foreground">{t('log.empty')}</span>
          ) : (
            <Value field={field} value={value} linked={linked} />
          )}
        </div>
      )}
      {text &&
        (field ? (
          <p className="max-w-prose break-words whitespace-pre-wrap">{text}</p>
        ) : (
          <Formatted text={text} linked={linked} />
        ))}
      {links.length > 0 && (
        <ul className="flex flex-col items-start gap-1">
          {links.map(id => (
            <li key={id} className="max-w-full">
              <LinkedName id={id} linked={linked} />
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

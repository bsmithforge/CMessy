// Fields that several entries have for themselves. Those may well belong to the whole type.

import { useMutation, useQuery } from '@tanstack/react-query'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import type { List } from '../../shared/people.ts'
import type { EntryType } from '../../shared/types.ts'
import type { ExtraPart } from '../../shared/views.ts'
import { ask, queries, send } from '../api.ts'
import { Button } from '../parts/button.tsx'
import { FieldError } from '../parts/field.tsx'
import { problemsIn, problemText } from '../parts/form.tsx'
import { panel } from '../parts/panel.tsx'
import { kindIcons } from './kinds.tsx'

interface Adopted {
  type: EntryType
  moved: number
  kept: number
}

export function Repeated({
  type,
  onAdopted,
  disabled,
}: {
  type: EntryType
  onAdopted: (type: EntryType) => void
  /** While other changes wait to be saved, because this saves at once. */
  disabled: boolean
}) {
  const { t } = useTranslation()
  const id = useId()
  const { data } = useQuery({
    queryKey: ['entries', 'extra-fields', type.id],
    queryFn: () => ask<List<ExtraPart>>(`/types/${type.id}/extra-fields`),
  })
  const adopt = useMutation({
    mutationFn: ({ ref }: ExtraPart) =>
      send<Adopted>('POST', `/types/${type.id}/extra-fields/adopt`, { ref, marker: type.marker }),
    onSuccess: ({ type }) => {
      onAdopted(type)
      return queries.invalidateQueries({ queryKey: ['entries'] })
    },
  })
  const repeated = data?.items.filter(each => each.entries > 1).toSorted((a, b) => b.entries - a.entries) ?? []
  const { data: done, variables: last } = adopt
  if (!repeated.length && !done) return null
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 id={id} className="font-medium">
          {t('repeated.title')}
        </h2>
        <p className="text-sm text-muted-foreground">{t(disabled ? 'convert.saveFirst' : 'repeated.hint')}</p>
      </div>
      {repeated.length > 0 && (
        <ul {...panel('list')}>
          {repeated.map(each => {
            const Icon = kindIcons[each.kind]
            return (
              <li key={each.ref} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2 text-sm">
                <Icon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1 basis-32 truncate font-medium">{each.name}</span>
                <span className="text-muted-foreground">{t('type.entries', { count: each.entries })}</span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={disabled || adopt.isPending}
                  aria-label={t('repeated.addNamed', { name: each.name })}
                  onClick={() => adopt.mutate(each)}
                >
                  {t('repeated.add')}
                </Button>
                {each.ref === last?.ref && (
                  <FieldError
                    className="basis-full"
                    errors={problemsIn(adopt.error).map(one => ({
                      message: problemText(t, one.field === 'name' ? { ...one, field: 'field_name' } : one),
                    }))}
                  />
                )}
              </li>
            )
          })}
        </ul>
      )}
      <p role="status" className="text-sm text-muted-foreground empty:hidden">
        {done && last && t('repeated.done', { name: last.name, count: done.moved })}
        {done && done.kept > 0 && ` ${t('repeated.kept', { count: done.kept })}`}
      </p>
    </section>
  )
}

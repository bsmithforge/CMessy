// Fields that were removed. Their values are kept until someone deletes them for good.

import { useMutation } from '@tanstack/react-query'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import type { EntryType, Field } from '../../shared/types.ts'
import { ask, send } from '../api.ts'
import { Button } from '../parts/button.tsx'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '../parts/dialog.tsx'
import { ProblemText } from '../parts/form.tsx'
import { panel } from '../parts/panel.tsx'
import { kindIcons } from './kinds.tsx'

export function Removed({
  type,
  fields,
  onShow,
  onDeleted,
  canDelete,
}: {
  type: EntryType
  fields: Field[]
  onShow: (field: Field) => void
  onDeleted: (type: EntryType) => void
  /** Not while changes wait to be saved, because this saves at once. */
  canDelete: boolean
}) {
  const { t } = useTranslation()
  const id = useId()
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 id={id} className="font-medium">
          {t('removed.title')}
        </h2>
        <p className="text-sm text-muted-foreground">{t('removed.hint')}</p>
      </div>
      <ul {...panel('list')}>
        {fields.map(field => {
          const Icon = kindIcons[field.kind]
          return (
            <li key={field.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2 text-sm">
              <Icon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1 basis-32 truncate font-medium">{field.name}</span>
              <span className="text-muted-foreground">{t(`kinds.${field.kind}`)}</span>
              <span className="flex gap-1">
                <Button variant="outline" size="sm" onClick={() => onShow(field)}>
                  {t('removed.show')}
                </Button>
                {canDelete && <Delete type={type} field={field} onDeleted={onDeleted} />}
              </span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function Delete({
  type,
  field: { id, name },
  onDeleted,
}: {
  type: EntryType
  field: Field
  onDeleted: (type: EntryType) => void
}) {
  const { t } = useTranslation()
  const remove = useMutation({
    mutationFn: async () => {
      await send('DELETE', `/types/${type.id}/fields/${id}?marker=${type.marker}`)
      return ask<EntryType>(`/types/${type.id}`)
    },
    onSuccess: onDeleted,
  })
  return (
    <Dialog>
      <DialogTrigger render={<Button variant="ghost" size="sm" className="text-destructive" />}>
        {t('removed.delete')}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="pe-8 leading-snug">{t('removed.sure', { name })}</DialogTitle>
          <DialogDescription>{t('removed.sureHint')}</DialogDescription>
        </DialogHeader>
        <ProblemText error={remove.error} />
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>{t('removed.keep')}</DialogClose>
          <Button variant="destructive" disabled={remove.isPending} onClick={() => remove.mutate()}>
            {t('removed.delete')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

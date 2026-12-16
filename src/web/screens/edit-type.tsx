// Changing a type, or deleting it.

import { useMutation } from '@tanstack/react-query'
import { useNavigate, useParams } from '@tanstack/react-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { can } from '../../shared/access.ts'
import type { EntryType } from '../../shared/types.ts'
import { queries, send, useTypes } from '../api.ts'
import { Builder } from '../builder/builder.tsx'
import { draftOf } from '../builder/draft.ts'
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
import { Back, NotFound, Page, useMe } from './shell.tsx'

export function EditType() {
  const { t } = useTranslation()
  const { access } = useMe()
  const { id } = useParams({ from: '/inside/types/$id' })
  const { data: types, error } = useTypes()
  const type = types?.find(each => each.id === id)
  if (!types) return <ProblemText error={error} />
  if (!type) return <NotFound />
  return (
    <Page
      title={t('type.change', { name: type.plural })}
      before={
        <Back to="/t/$key" params={{ key: type.key }}>
          {type.plural}
        </Back>
      }
    >
      {can(access, 'types') && type.level === 'edit' ? (
        <Builder key={id} type={type} start={draftOf(type)} types={types} onSaved={() => {}}>
          <Delete type={type} />
        </Builder>
      ) : (
        <p>{t('type.notAllowed')}</p>
      )}
    </Page>
  )
}

function Delete({ type: { id, name, entries } }: { type: EntryType }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const remove = useMutation({
    mutationFn: () => send('DELETE', `/types/${id}`),
    onSuccess: async () => {
      setOpen(false)
      await navigate({ to: '/', ignoreBlocker: true })
      await queries.invalidateQueries({ queryKey: ['types'] })
    },
  })
  return (
    <section className="flex flex-col items-start gap-3 border-t pt-8">
      <h2 className="text-lg font-medium">{t('type.delete')}</h2>
      <p className="max-w-prose text-sm text-muted-foreground">
        {entries ? t('type.notEmpty', { count: entries }) : t('type.deleteHint')}
      </p>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger render={<Button variant="destructive" />} disabled={entries > 0}>
          {t('type.delete')}
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="pe-8 leading-snug">{t('type.deleteSure', { name })}</DialogTitle>
            <DialogDescription>{t('type.deleteSureHint')}</DialogDescription>
          </DialogHeader>
          <ProblemText error={remove.error} />
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>{t('removed.keep')}</DialogClose>
            <Button variant="destructive" disabled={remove.isPending} onClick={() => remove.mutate()}>
              {t('type.delete')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  )
}

// One person: what they may do, helping them back in, and removing them.

import { useMutation, useQuery } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from '@tanstack/react-router'
import { ArrowLeftIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { type Access, covers } from '../../shared/access.ts'
import { Refused } from '../../shared/errors.ts'
import type { Member, NewLink } from '../../shared/people.ts'
import { ask, queries, send } from '../api.ts'
import { AccessEditor } from '../parts/access-editor.tsx'
import { Button } from '../parts/button.tsx'
import { CopyLink } from '../parts/copy-link.tsx'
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
import { useWhen } from './people.tsx'
import { NotFound, Page, useMe } from './shell.tsx'

export function PersonScreen() {
  const { t } = useTranslation()
  const { id } = useParams({ from: '/inside/people/$id' })
  const me = useMe()
  const { data: member, error } = useQuery({
    queryKey: ['people', 'one', id],
    queryFn: () => ask<Member>(`/members/${id}`),
  })
  if (error instanceof Refused && error.problems[0]?.code === 'not_found') return <NotFound />
  if (!member) return <ProblemText error={error} />

  const { name, email, access, marker } = member
  const isMe = id === me.person.id
  const canChange = !isMe && covers(me.access, access)
  return (
    <Page
      title={name}
      before={
        <Link to="/people" className="flex items-center gap-1.5 self-start text-sm text-link hover:underline">
          <ArrowLeftIcon className="size-4 rtl:rotate-180" />
          {t('person.back')}
        </Link>
      }
    >
      <p className="-mt-6 text-muted-foreground">{email}</p>
      {!canChange && (
        <p className="rounded-lg bg-muted px-4 py-3 text-sm">
          {isMe ? t('person.yourself') : t('person.more', { name })}
        </p>
      )}
      <section className="flex flex-col gap-4">
        <h2 className="text-lg font-medium">{t('person.access')}</h2>
        {/* A new marker means someone changed it, so the choices start again from what is true now. */}
        <AccessForm key={marker} member={member} mine={me.access} disabled={!canChange} />
      </section>
      {canChange && (
        <>
          <PasswordHelp member={member} />
          <Remove member={member} />
        </>
      )}
    </Page>
  )
}

const refresh = () => queries.invalidateQueries({ queryKey: ['people'] })

function AccessForm({ member, mine, disabled }: { member: Member; mine: Access; disabled: boolean }) {
  const { t } = useTranslation()
  const { id, access, marker } = member
  const [chosen, setChosen] = useState(access)
  const save = useMutation({
    mutationFn: () => send<Member>('PATCH', `/members/${id}`, { access: chosen, marker }),
    onSuccess: refresh,
  })
  const changed = JSON.stringify(chosen) !== JSON.stringify(access)
  return (
    <>
      <AccessEditor mine={mine} value={chosen} onChange={setChosen} disabled={disabled || save.isPending} />
      <ProblemText error={save.error} />
      {changed && (
        <div className="sticky bottom-4 flex gap-2 rounded-xl border bg-card p-3 shadow-lg">
          <Button disabled={save.isPending} onClick={() => save.mutate()}>
            {t('save')}
          </Button>
          <Button variant="ghost" disabled={save.isPending} onClick={() => setChosen(access)}>
            {t('cancel')}
          </Button>
        </div>
      )}
    </>
  )
}

function PasswordHelp({ member: { id, name, passwordLink } }: { member: Member }) {
  const { t } = useTranslation()
  const when = useWhen()
  const path = `/members/${id}/password-link`
  const make = useMutation({ mutationFn: () => send<NewLink>('POST', path), onSuccess: refresh })
  const cancel = useMutation({
    mutationFn: () => send('DELETE', path),
    onSuccess: () => {
      make.reset()
      return refresh()
    },
  })
  return (
    <section className="flex flex-col items-start gap-3 border-t pt-8">
      <h2 className="text-lg font-medium">{t('person.help')}</h2>
      <p className="max-w-prose text-sm text-muted-foreground">
        {t('person.helpHint', { name })}{' '}
        {passwordLink && !make.data && t('person.helpWaiting', { when: when(passwordLink) })}
      </p>
      {make.data && (
        <div className="w-full max-w-lg">
          <CopyLink link={make.data.link} label={t('person.link')} />
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {!make.data && (
          <Button variant="outline" disabled={make.isPending} onClick={() => make.mutate()}>
            {t('person.makeLink')}
          </Button>
        )}
        {passwordLink && (
          <Button variant="ghost" disabled={cancel.isPending} onClick={() => cancel.mutate()}>
            {t('person.cancelLink')}
          </Button>
        )}
      </div>
      <ProblemText error={make.error ?? cancel.error} />
    </section>
  )
}

function Remove({ member: { id, name } }: { member: Member }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const remove = useMutation({
    mutationFn: () => send('DELETE', `/members/${id}`),
    onSuccess: async () => {
      await navigate({ to: '/people' })
      await refresh()
    },
  })
  return (
    <section className="flex flex-col items-start gap-3 border-t pt-8">
      <h2 className="text-lg font-medium">{t('person.remove', { name })}</h2>
      <p className="max-w-prose text-sm text-muted-foreground">{t('person.removeHint')}</p>
      <Dialog>
        <DialogTrigger render={<Button variant="destructive" />}>{t('person.remove', { name })}</DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="pe-8 leading-snug">{t('person.removeSure', { name })}</DialogTitle>
            <DialogDescription>{t('person.removeHint')}</DialogDescription>
          </DialogHeader>
          <ProblemText error={remove.error} />
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>{t('person.keep')}</DialogClose>
            <Button variant="destructive" disabled={remove.isPending} onClick={() => remove.mutate()}>
              {t('person.remove', { name })}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  )
}

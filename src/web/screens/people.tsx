import { useInfiniteQuery, useMutation } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { PlusIcon } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { can, covers, startingAccess } from '../../shared/access.ts'
import type { Invitation, List, Member, NewLink } from '../../shared/people.ts'
import type { EntryType } from '../../shared/types.ts'
import { ask, queries, send, useTypes } from '../api.ts'
import { AccessEditor, RoleName, within } from '../parts/access-editor.tsx'
import { Button } from '../parts/button.tsx'
import { CopyLink } from '../parts/copy-link.tsx'
import { Dialog, DialogClose, DialogContent, DialogHeader, DialogTitle } from '../parts/dialog.tsx'
import { Form, ProblemText, TextField } from '../parts/form.tsx'
import { Page, useMe } from './shell.tsx'

/** When a link runs out, in words. */
export function useWhen() {
  const { t } = useTranslation()
  return (expires: string) => {
    const days = (Date.parse(expires) - Date.now()) / (24 * 60 * 60 * 1000)
    if (days <= 0) return t('links.ended')
    return days < 1 ? t('links.endsToday') : t('links.endsIn', { count: Math.round(days) })
  }
}

/** Loads a list part by part. */
function useList<Item>(path: string) {
  const { data, ...rest } = useInfiniteQuery({
    queryKey: ['people', path],
    queryFn: ({ pageParam }) => ask<List<Item>>(`${path}?after=${pageParam}`),
    initialPageParam: '',
    getNextPageParam: page => page.next,
  })
  return { items: data?.pages.flatMap(page => page.items), ...rest }
}

export function People() {
  const { t } = useTranslation()
  const { person, access } = useMe()
  const [inviting, setInviting] = useState(false)
  const { data: types } = useTypes()
  const members = useList<Member>('/members')
  const invitations = useList<Invitation>('/invitations')

  if (!can(access, 'people'))
    return (
      <Page title={t('people.title')}>
        <p>{t('people.notAllowed')}</p>
      </Page>
    )

  return (
    <Page
      title={t('people.title')}
      actions={
        <Button onClick={() => setInviting(true)}>
          <PlusIcon data-icon="inline-start" />
          {t('people.invite')}
        </Button>
      }
    >
      <Section title={t('people.here')} list={members}>
        {members.items?.map(each => (
          <li key={each.id}>
            <Link
              to="/members/$id"
              params={{ id: each.id }}
              className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 outline-none hover:bg-muted/60 focus-visible:bg-muted"
            >
              <span className="flex min-w-0 flex-1 basis-48 flex-col">
                <span className="truncate font-medium">
                  {each.name}{' '}
                  {each.id === person.id && (
                    <span className="font-normal text-muted-foreground">{t('people.you')}</span>
                  )}
                </span>
                <span className="truncate text-sm text-muted-foreground">{each.email}</span>
              </span>
              <span className="text-sm">
                <RoleName access={each.access} />
              </span>
            </Link>
          </li>
        ))}
      </Section>
      {(invitations.items?.length !== 0 || invitations.error) && (
        <Section title={t('invitations.title')} list={invitations}>
          {invitations.items?.map(each => (
            <Waiting key={each.id} invitation={each} />
          ))}
        </Section>
      )}
      <Dialog open={inviting} onOpenChange={setInviting}>
        <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-xl">
          {types && <Invite types={types} />}
        </DialogContent>
      </Dialog>
    </Page>
  )
}

function Section({
  title,
  list,
  children,
}: {
  title: string
  list: { error: unknown; hasNextPage: boolean; isFetchingNextPage: boolean; fetchNextPage: () => void }
  children: ReactNode
}) {
  const { t } = useTranslation()
  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-medium">{title}</h2>
      <ProblemText error={list.error} />
      {!list.error && <ul className="divide-y overflow-hidden rounded-xl border bg-card">{children}</ul>}
      {list.hasNextPage && (
        <Button
          variant="outline"
          className="self-start"
          disabled={list.isFetchingNextPage}
          onClick={list.fetchNextPage}
        >
          {t('showMore')}
        </Button>
      )}
    </section>
  )
}

function Waiting({ invitation }: { invitation: Invitation }) {
  const { t } = useTranslation()
  const when = useWhen()
  const { id, email, access, expires, madeBy, canChange } = invitation
  const refresh = () => queries.invalidateQueries({ queryKey: ['people', '/invitations'] })
  const [link, setLink] = useState<NewLink>()
  const replace = useMutation({
    mutationFn: () => send<NewLink>('POST', `/invitations/${id}/replace`),
    onSuccess: setLink,
  })
  const cancel = useMutation({ mutationFn: () => send('DELETE', `/invitations/${id}`), onSuccess: refresh })
  const busy = replace.isPending || cancel.isPending
  const close = () => {
    setLink(undefined)
    refresh()
  }

  return (
    <li className="flex flex-col gap-2 px-4 py-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="flex min-w-0 flex-1 basis-48 flex-col">
          <span className="truncate font-medium">{email}</span>
          <span className="text-sm text-muted-foreground">
            {t('invitations.from', { name: madeBy.name })}. {when(expires)}
          </span>
        </span>
        <span className="text-sm">
          <RoleName access={access} />
        </span>
        {canChange && (
          <span className="flex gap-2">
            <Button variant="outline" size="sm" disabled={busy} onClick={() => replace.mutate()}>
              {t('invitations.replace')}
            </Button>
            <Button variant="ghost" size="sm" disabled={busy} onClick={() => cancel.mutate()}>
              {t('invitations.cancel')}
            </Button>
          </span>
        )}
      </div>
      <ProblemText error={replace.error ?? cancel.error} />
      {/* The list changes only once this closes, because the replaced invitation holds it open. */}
      <Dialog open={link !== undefined} onOpenChange={close}>
        <DialogContent className="sm:max-w-lg">{link && <MadeLink email={email} link={link.link} />}</DialogContent>
      </Dialog>
    </li>
  )
}

function MadeLink({ email, link }: { email: string; link: string }) {
  const { t } = useTranslation()
  return (
    <>
      <DialogHeader>
        <DialogTitle className="pe-8 leading-snug">{t('invitations.made', { email })}</DialogTitle>
      </DialogHeader>
      <CopyLink link={link} label={t('invitations.link')} />
      <DialogClose render={<Button variant="outline" className="justify-self-start" />}>
        {t('invitations.done')}
      </DialogClose>
    </>
  )
}

function Invite({ types }: { types: EntryType[] }) {
  const { t } = useTranslation()
  const mine = useMe().access
  const [access, setAccess] = useState(
    () =>
      [startingAccess.editor, startingAccess.viewer]
        .map(each => within(mine, each, types))
        .find(each => covers(mine, each, types)) ?? { ...startingAccess.viewer, usual: 'none' as const },
  )
  const [made, setMade] = useState<{ email: string; link: string }>()
  if (made) return <MadeLink {...made} />
  return (
    <>
      <DialogHeader>
        <DialogTitle>{t('people.invite')}</DialogTitle>
      </DialogHeader>
      <Form
        fields={['email']}
        submit={t('invitations.submit')}
        inDialog
        onSend={async ({ email = '' }) => {
          const { link } = await send<NewLink>('POST', '/invitations', { email, access })
          await queries.invalidateQueries({ queryKey: ['people', '/invitations'] })
          setMade({ email, link })
        }}
      >
        <TextField
          name="email"
          type="email"
          label={t('invitations.email')}
          hint={t('invitations.emailHint')}
          autoComplete="off"
          autoFocus
        />
        <AccessEditor mine={mine} types={types} value={access} onChange={setAccess} />
      </Form>
    </>
  )
}

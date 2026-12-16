// Opening an invitation, or a link for a new password.

import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Refused } from '../../shared/errors.ts'
import type { LinkPurpose } from '../../shared/people.ts'
import { refreshSession, send, useSession } from '../api.ts'
import { Button, buttonVariants } from '../parts/button.tsx'
import { Entrance, Unreachable } from '../parts/entrance.tsx'
import { AccountName, Form, PasswordField, TextField } from '../parts/form.tsx'

/** The secret part of a link comes after a #, which browsers never send to a server or to other sites. */
export function OpenLink() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [token] = useState(() => location.hash.slice(1))
  const [used, setUsed] = useState(false)
  const session = useSession()
  const link = useQuery({
    queryKey: ['session', 'link', token],
    queryFn: () => send<LinkPurpose>('POST', '/links/check', { token }),
    refetchOnWindowFocus: false,
  })

  if (link.error && !(link.error instanceof Refused))
    return (
      <Unreachable>
        <Button className="self-start" onClick={() => link.refetch()}>
          {t('tryAgain')}
        </Button>
      </Unreachable>
    )
  if (link.error)
    return (
      <Entrance title={t('link.ended')} intro={t('link.endedHint')}>
        <Link to="/" className={buttonVariants({ variant: 'outline', className: 'self-start' })}>
          {t('link.goToStart')}
        </Link>
      </Entrance>
    )
  // Once used, this only waits for the next screen.
  if (!link.data || !session.data || used) return <Entrance title={t('link.checking')} />

  const { kind, place, email } = link.data
  if (session.data.state === 'signed_in')
    return (
      <Entrance
        title={t('link.signedIn', { name: session.data.person.name })}
        place={place}
        intro={t('link.signedInHint', { email })}
      >
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => send('DELETE', '/session').then(refreshSession)}>{t('link.signOut')}</Button>
          <Link to="/" className={buttonVariants({ variant: 'outline' })}>
            {t('cancel')}
          </Link>
        </div>
      </Entrance>
    )

  const use = (path: string) => async (values: Record<string, string>) => {
    await send('POST', path, { token, ...values })
    setUsed(true)
    await refreshSession()
    await navigate({ to: '/', replace: true })
  }
  if (kind === 'password')
    return (
      <Entrance
        title={t('newPassword.title')}
        place={place}
        intro={t('newPassword.intro', { name: link.data.name, email })}
      >
        <Form fields={['password']} submit={t('newPassword.submit')} onSend={use('/links/new-password')}>
          <AccountName email={email} />
          <PasswordField name="password" label={t('newPassword.password')} isNew autoFocus />
        </Form>
      </Entrance>
    )

  const { madeBy, hasAccount } = link.data
  return (
    <Entrance
      title={t('join.title', { place })}
      place={place}
      intro={t(hasAccount ? 'join.introAgain' : 'join.intro', { name: madeBy, email })}
    >
      <Form fields={['name', 'password']} submit={t('join.submit')} onSend={use('/links/join')}>
        <AccountName email={email} />
        {!hasAccount && <TextField name="name" label={t('join.name')} autoComplete="name" maxLength={100} autoFocus />}
        <PasswordField
          name="password"
          label={t(hasAccount ? 'join.passwordAgain' : 'join.password')}
          isNew={!hasAccount}
        />
      </Form>
    </Entrance>
  )
}

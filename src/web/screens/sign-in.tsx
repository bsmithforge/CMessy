import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { refreshSession, send } from '../api.ts'
import { Entrance } from '../parts/entrance.tsx'
import { Form, PasswordField, TextField } from '../parts/form.tsx'

/** Shown in place of any screen that needs someone to be signed in, so that they land there afterwards. */
export function SignIn({ place }: { place: string }) {
  const { t } = useTranslation()
  const [notKept, setNotKept] = useState(false)
  return (
    <Entrance title={t('signIn.title')} place={place}>
      <Form
        fields={['email', 'password']}
        submit={t('signIn.submit')}
        onSend={async values => {
          await send('POST', '/session', values)
          // A browser drops the cookie without a word when the address isn't the one the server expects.
          setNotKept((await refreshSession()).state !== 'signed_in')
        }}
      >
        <TextField name="email" label={t('signIn.email')} type="email" autoComplete="username" autoFocus />
        <PasswordField name="password" label={t('signIn.password')} />
        {notKept && (
          <p role="alert" className="text-sm text-destructive">
            {t('signIn.notKept')}
          </p>
        )}
      </Form>
      <p className="text-sm text-muted-foreground">{t('signIn.forgot')}</p>
    </Entrance>
  )
}

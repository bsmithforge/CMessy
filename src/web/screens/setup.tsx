import { useTranslation } from 'react-i18next'
import { refreshSession, send } from '../api.ts'
import { Entrance } from '../parts/entrance.tsx'
import { Form, PasswordField, TextField } from '../parts/form.tsx'

/** The first screen of a new install. */
export function Setup() {
  const { t } = useTranslation()
  return (
    <Entrance title={t('setup.title')} intro={t('setup.intro')}>
      <Form
        fields={['code', 'place', 'name', 'email', 'password']}
        submit={t('setup.submit')}
        onSend={async values => {
          const { timeZone } = Intl.DateTimeFormat().resolvedOptions()
          await send('POST', '/setup', { ...values, timeZone })
          await refreshSession()
        }}
      >
        <TextField
          name="code"
          label={t('setup.code')}
          hint={t('setup.codeHint')}
          autoComplete="off"
          autoCapitalize="characters"
          autoFocus
        />
        <TextField name="place" label={t('setup.place')} hint={t('setup.placeHint')} maxLength={100} />
        <TextField name="name" label={t('setup.name')} autoComplete="name" maxLength={100} />
        <TextField name="email" label={t('setup.email')} type="email" autoComplete="username" />
        <PasswordField name="password" label={t('setup.password')} isNew />
      </Form>
    </Entrance>
  )
}

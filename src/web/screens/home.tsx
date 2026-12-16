import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { can } from '../../shared/access.ts'
import { buttonVariants } from '../parts/button.tsx'
import { Page, useMe } from './shell.tsx'

export function Home() {
  const { t } = useTranslation()
  const canInvite = can(useMe().access, 'people')
  return (
    <Page title={t('home.title')}>
      <div className="flex flex-col items-start gap-3 rounded-xl border border-dashed p-8">
        <h2 className="font-medium">{t('home.empty')}</h2>
        <p className="max-w-prose text-sm text-muted-foreground">
          {canInvite ? t('home.emptyHint') : t('home.emptyHintOthers')}
        </p>
        {canInvite && (
          <Link to="/people" className={buttonVariants()}>
            {t('home.invite')}
          </Link>
        )}
      </div>
    </Page>
  )
}

import { Link } from '@tanstack/react-router'
import { PlusIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { can } from '../../shared/access.ts'
import { useTypes } from '../api.ts'
import { buttonVariants } from '../parts/button.tsx'
import { ProblemText } from '../parts/form.tsx'
import { TypeIcon } from '../parts/type-icon.tsx'
import { Page, useMe } from './shell.tsx'

export function Home() {
  const { t } = useTranslation()
  const { access } = useMe()
  const { data: types, error } = useTypes()
  const canAdd = can(access, 'types')
  return (
    <Page
      title={t('home.title')}
      actions={
        canAdd &&
        types &&
        types.length > 0 && (
          <Link to="/types/new" className={buttonVariants({ variant: 'outline' })}>
            <PlusIcon data-icon="inline-start" />
            {t('menu.addType')}
          </Link>
        )
      }
    >
      <ProblemText error={error} />
      {types && types.length > 0 && (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {types.map(type => (
            <li key={type.id}>
              <Link
                to="/t/$key"
                params={{ key: type.key }}
                className="flex h-full items-center gap-3 rounded-xl border bg-card p-4 outline-none hover:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <TypeIcon {...type} className="size-10 rounded-lg text-xl" />
                <span className="flex min-w-0 flex-col">
                  <span className="truncate font-medium">{type.plural}</span>
                  <span className="text-sm text-muted-foreground">{t('type.entries', { count: type.entries })}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {types?.length === 0 && (
        <div className="flex flex-col items-start gap-3 rounded-xl border border-dashed p-8">
          <h2 className="font-medium">{t('home.empty')}</h2>
          <p className="max-w-prose text-sm text-muted-foreground">
            {canAdd ? t('home.emptyHint') : t('home.emptyHintOthers')}
          </p>
          <div className="flex flex-wrap gap-2">
            {canAdd && (
              <Link to="/types/new" className={buttonVariants()}>
                {t('menu.addType')}
              </Link>
            )}
            {can(access, 'people') && (
              <Link to="/members" className={buttonVariants({ variant: 'outline' })}>
                {t('home.invite')}
              </Link>
            )}
          </div>
        </div>
      )}
    </Page>
  )
}

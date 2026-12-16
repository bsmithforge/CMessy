// The entries of one type. Until those can be added, it shows what each one will hold.

import { Link, useParams } from '@tanstack/react-router'
import { LockIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { can } from '../../shared/access.ts'
import { useTypes } from '../api.ts'
import { kindIcons } from '../builder/kinds.tsx'
import { buttonVariants } from '../parts/button.tsx'
import { ProblemText } from '../parts/form.tsx'
import { TypeIcon } from '../parts/type-icon.tsx'
import { NotFound, Page, useMe } from './shell.tsx'

export function TypeScreen() {
  const { t } = useTranslation()
  const { access } = useMe()
  const { key } = useParams({ from: '/inside/t/$key' })
  const { data: types, error } = useTypes()
  const type = types?.find(each => each.key === key)
  if (!types) return <ProblemText error={error} />
  if (!type) return <NotFound />
  return (
    <Page
      title={type.plural}
      icon={<TypeIcon {...type} className="size-9 rounded-lg text-xl" />}
      actions={
        can(access, 'types') &&
        type.level === 'edit' && (
          <Link to="/types/$id" params={{ id: type.id }} className={buttonVariants({ variant: 'outline' })}>
            {t('type.changeThis')}
          </Link>
        )
      }
    >
      {type.private && (
        <p className="-mt-4 flex items-center gap-1.5 text-sm text-muted-foreground">
          <LockIcon aria-hidden className="size-4" />
          {t('type.privateHint')}
        </p>
      )}
      <section className="flex flex-col gap-3">
        <h2 className="font-medium">{t('type.fields')}</h2>
        <p className="max-w-prose text-sm text-muted-foreground">{t('type.soon')}</p>
        <ul className="divide-y rounded-xl border bg-card">
          {type.fields
            .filter(each => !each.hidden)
            .map(field => {
              const Icon = kindIcons[field.kind]
              return (
                <li key={field.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                  <Icon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1 truncate font-medium">{field.name}</span>
                  <span className="text-muted-foreground">{t(`kinds.${field.kind}`)}</span>
                </li>
              )
            })}
        </ul>
      </section>
    </Page>
  )
}

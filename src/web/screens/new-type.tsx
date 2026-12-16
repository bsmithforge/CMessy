// Adding a type: from nothing, or from a starting point for something common.

import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { can } from '../../shared/access.ts'
import type { EntryType } from '../../shared/types.ts'
import { useTypes } from '../api.ts'
import { Builder } from '../builder/builder.tsx'
import { lookOf, startFrom, type Template, templates } from '../builder/templates.ts'
import { ProblemText } from '../parts/form.tsx'
import { TypeIcon } from '../parts/type-icon.tsx'
import { Back, Page, useMe } from './shell.tsx'

export function NewType() {
  const { t } = useTranslation()
  const { access } = useMe()
  const { from } = useSearch({ from: '/inside/types/new' })
  const { data: types, error } = useTypes()
  if (!can(access, 'types'))
    return (
      <Page title={t('newType.title')}>
        <p>{t('type.notAllowed')}</p>
      </Page>
    )
  if (!from)
    return (
      <Page title={t('newType.title')}>
        <p className="-mt-4 max-w-prose text-muted-foreground">{t('newType.intro')}</p>
        <ul className="grid gap-3 sm:grid-cols-2">
          {templates.map(each => (
            <li key={each}>
              <Link
                to="/types/new"
                search={{ from: each }}
                className="flex h-full items-start gap-3 rounded-xl border bg-card p-4 outline-none hover:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <TypeIcon {...lookOf(each)} className="size-9 rounded-lg" />
                <span className="flex flex-col gap-0.5">
                  <span className="font-medium">{t(`templates.${each}.name`)}</span>
                  <span className="text-sm text-muted-foreground">{t(`templates.${each}.hint`)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Page>
    )
  return (
    <Page
      title={t(from === 'blank' ? 'newType.title' : 'newType.from', { name: t(`templates.${from}.name`) })}
      before={
        <Back to="/types/new" search={{}}>
          {t('newType.back')}
        </Back>
      }
    >
      {types ? <Start key={from} template={from} types={types} /> : <ProblemText error={error} />}
    </Page>
  )
}

function Start({ template, types }: { template: Template; types: EntryType[] }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [start] = useState(() => startFrom(template, t, types))
  return (
    <Builder
      start={start}
      types={types}
      onSaved={type => navigate({ to: '/t/$key', params: { key: type.key }, replace: true })}
    />
  )
}

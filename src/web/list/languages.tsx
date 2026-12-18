// Which language a list is shown in. Only for types with languages, once the place has more than one.

import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import type { EntryType } from '../../shared/types.ts'
import { languageTab, useLanguages } from '../entry/languages.tsx'
import { languageName } from '../text/format.ts'

export function ListLanguages({ type }: { type: Pick<EntryType, 'key' | 'languages' | 'language'> }) {
  const { t } = useTranslation()
  const languages = useLanguages(type)
  if (!languages.length) return null
  return (
    <nav aria-label={t('list.languages')} data-slot="languages" className="flex flex-wrap gap-1 border-b">
      {languages.map(code => (
        <Link
          key={code}
          to="/t/$key"
          params={{ key: type.key }}
          // What the list is filtered and sorted by stays. The first language has none in the address.
          search={previous => ({ ...previous, language: code === type.language ? undefined : code })}
          activeOptions={{ explicitUndefined: true }}
          className={languageTab}
        >
          {languageName(code)}
        </Link>
      ))}
    </nav>
  )
}

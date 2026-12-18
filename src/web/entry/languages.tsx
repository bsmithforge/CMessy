// Which language of an entry is shown. Only for types with languages, once the place has more than one.

import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import type { EntryType } from '../../shared/types.ts'
import { useMe } from '../screens/shell.tsx'
import { languageName } from '../text/format.ts'

/** Those of a type, with the one it is written in first at the start. */
export function useLanguages(type: Pick<EntryType, 'languages' | 'language'> | undefined): string[] {
  const { languages } = useMe()
  if (!type?.languages || languages.length < 2) return []
  return [type.language, ...languages.filter(each => each !== type.language)]
}

export function LanguageTabs({
  id,
  type,
  to,
}: {
  /** Of the entry. */
  id: string
  type: Pick<EntryType, 'languages' | 'language'>
  to: '/entries/$id' | '/entries/$id/history'
}) {
  const { t } = useTranslation()
  const languages = useLanguages(type)
  if (!languages.length) return null
  return (
    <nav aria-label={t('entry.languages')} data-slot="languages" className="flex flex-wrap gap-1 border-b">
      {languages.map(code => (
        <Link
          key={code}
          to={to}
          params={{ id }}
          // The first language has none in its address, and only counts as shown when there is none.
          search={{ language: code === type.language ? undefined : code }}
          activeOptions={{ explicitUndefined: true }}
          className="-mb-px rounded-t-md border-transparent border-b-2 px-3 py-1.5 text-muted-foreground text-sm hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-[current=page]:border-primary aria-[current=page]:font-medium aria-[current=page]:text-foreground"
        >
          {languageName(code)}
        </Link>
      ))}
    </nav>
  )
}

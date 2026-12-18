// Searching through everything someone can see.

import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import type { SearchResult } from '../../shared/entries.ts'
import { useTypes } from '../api.ts'
import { SearchBox } from '../list/search-box.tsx'
import { ProblemText } from '../parts/form.tsx'
import { ShowMore, useList } from '../parts/list.tsx'
import { panel } from '../parts/panel.tsx'
import { TypeIcon } from '../parts/type-icon.tsx'
import { languageName } from '../text/format.ts'
import { Page } from './shell.tsx'

export function SearchScreen() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { text = '' } = useSearch({ from: '/inside/search' })
  const { data: types = [] } = useTypes()
  const list = useList<SearchResult>('search', `/search?${new URLSearchParams({ text })}`, text !== '')
  return (
    <Page title={t('search.title')}>
      <div className="flex flex-col gap-2">
        <SearchBox
          large
          text={text}
          label={t('search.box')}
          onChange={text => navigate({ to: '/search', search: text ? { text } : {}, replace: true })}
        />
        <p className="text-sm text-muted-foreground">{t('search.hint')}</p>
      </div>
      <ProblemText error={list.error} />
      {text && list.items?.length === 0 && <p role="status">{t('search.nothing')}</p>}
      {text && list.items && list.items.length > 0 && (
        <ul {...panel('list', 'overflow-hidden')}>
          {list.items.map(each => {
            const type = types.find(({ id }) => id === each.type)
            return (
              <li key={each.id} data-slot="line">
                <Link
                  to="/entries/$id"
                  params={{ id: each.id }}
                  // Where the words were found.
                  search={each.found?.language ? { language: each.found.language } : {}}
                  className="flex items-start gap-3 px-4 py-3 outline-none hover:bg-muted/60 focus-visible:bg-muted"
                >
                  {type && <TypeIcon {...type} className="mt-0.5 size-6 rounded-md" />}
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate font-medium">{each.title || t('entry.untitled')}</span>
                    {each.found && (
                      <span className="line-clamp-2 text-sm break-words text-muted-foreground">
                        {each.found.language ? (
                          <>
                            {each.found.field
                              ? t('search.foundIn', {
                                  field: each.found.field,
                                  language: languageName(each.found.language),
                                })
                              : t('search.foundInNoteIn', { language: languageName(each.found.language) })}{' '}
                            <span lang={each.found.language}>{each.found.text}</span>
                          </>
                        ) : each.found.field ? (
                          t('search.found', { field: each.found.field, text: each.found.text })
                        ) : (
                          t('search.foundInNote', { text: each.found.text })
                        )}
                      </span>
                    )}
                  </span>
                  <span className="shrink-0 text-sm text-muted-foreground">{type?.name}</span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
      {text && <ShowMore list={list} />}
    </Page>
  )
}

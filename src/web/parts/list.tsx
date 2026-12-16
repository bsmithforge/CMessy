// Lists that arrive part by part.

import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import type { List } from '../../shared/people.ts'
import { ask } from '../api.ts'
import { Button } from './button.tsx'

/**
 * The name groups lists that change together. "keep" shows the last answer until the next one is
 * there, for a list that can be narrowed. "Page" is for what comes along with the items.
 */
export function useList<Item, Page = unknown>(name: string, path: string, enabled = true, keep = false) {
  const { data, ...rest } = useInfiniteQuery({
    queryKey: [name, path],
    queryFn: ({ pageParam }) => ask<List<Item> & Page>(`${path}${path.includes('?') ? '&' : '?'}after=${pageParam}`),
    initialPageParam: '',
    getNextPageParam: page => page.next,
    enabled,
    ...(keep ? { placeholderData: keepPreviousData } : {}),
  })
  return { pages: data?.pages, items: data?.pages.flatMap(page => page.items), ...rest }
}

export function ShowMore({
  list: { hasNextPage, isFetchingNextPage, fetchNextPage },
}: {
  list: { hasNextPage: boolean; isFetchingNextPage: boolean; fetchNextPage: () => void }
}) {
  const { t } = useTranslation()
  return (
    hasNextPage && (
      <Button variant="outline" className="self-start" disabled={isFetchingNextPage} onClick={() => fetchNextPage()}>
        {t('showMore')}
      </Button>
    )
  )
}

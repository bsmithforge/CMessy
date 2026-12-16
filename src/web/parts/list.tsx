// Lists that arrive part by part.

import { useInfiniteQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import type { List } from '../../shared/people.ts'
import { ask } from '../api.ts'
import { Button } from './button.tsx'

/** The name groups lists that change together. */
export function useList<Item>(name: string, path: string, enabled = true) {
  const { data, ...rest } = useInfiniteQuery({
    queryKey: [name, path],
    queryFn: ({ pageParam }) => ask<List<Item>>(`${path}${path.includes('?') ? '&' : '?'}after=${pageParam}`),
    initialPageParam: '',
    getNextPageParam: page => page.next,
    enabled,
  })
  return { items: data?.pages.flatMap(page => page.items), ...rest }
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

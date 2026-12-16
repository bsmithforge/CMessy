import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { ask } from '../api.ts'
import { Button } from '../parts/button.tsx'
import { Mark } from '../parts/mark.tsx'
import { ThemeMenu } from '../parts/theme-menu.tsx'

/** Stands in for setting up, which arrives next. Shows whether the install works. */
export function Start() {
  const { t } = useTranslation()
  const health = useQuery({ queryKey: ['health'], queryFn: () => ask('/health'), retry: 2 })

  return (
    <div className="flex min-h-svh flex-col">
      <header className="flex justify-end p-3">
        <ThemeMenu />
      </header>
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-start justify-center gap-4 px-6 pb-28">
        <Mark className="size-14" />
        <h1 className="text-3xl font-semibold tracking-tight">
          {health.isError ? t('start.problemTitle') : t('start.title')}
        </h1>
        <p className="text-muted-foreground">{health.isError ? t('start.problem') : t('start.next')}</p>
        {health.isError ? (
          <Button onClick={() => health.refetch()} disabled={health.isFetching}>
            {t('tryAgain')}
          </Button>
        ) : (
          <p role="status" className="flex items-center gap-2 text-sm">
            <span className={`size-2 rounded-full ${health.isSuccess ? 'bg-primary' : 'animate-pulse bg-input'}`} />
            {health.isSuccess ? t('start.working') : t('start.checking')}
          </p>
        )}
      </main>
    </div>
  )
}

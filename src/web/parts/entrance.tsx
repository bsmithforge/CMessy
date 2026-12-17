import { type ReactNode, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Mark } from './mark.tsx'
import { ThemeMenu } from './theme-menu.tsx'

/** Names the browser tab. */
export function useTitle(...parts: string[]) {
  const title = parts.filter(Boolean).join(' · ')
  useEffect(() => {
    const before = document.title
    document.title = title
    return () => {
      document.title = before
    }
  }, [title])
}

/** The layout of every screen outside: setting up, signing in, and opening a link. */
export function Entrance({
  title,
  place = '',
  intro,
  children,
}: {
  title: string
  place?: string
  intro?: ReactNode
  children?: ReactNode
}) {
  useTitle(title, place)
  return (
    <div className="flex min-h-svh flex-col">
      <header className="flex justify-end p-3">
        <ThemeMenu />
      </header>
      <main
        data-slot="entrance"
        className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 px-6 pt-4 pb-24"
      >
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-2.5">
            <Mark className="size-8" />
            <span className="font-heading font-medium">{place}</span>
          </div>
          <h1 data-slot="page-title" className="text-2xl font-semibold tracking-tight">
            {title}
          </h1>
          {intro && <p className="text-muted-foreground">{intro}</p>}
        </div>
        {children}
      </main>
    </div>
  )
}

/** Shown when the server can't be reached. */
export function Unreachable({ children }: { children?: ReactNode }) {
  const { t } = useTranslation()
  return (
    <Entrance title={t('unreachable.title')} intro={t('unreachable.hint')}>
      {children}
    </Entrance>
  )
}

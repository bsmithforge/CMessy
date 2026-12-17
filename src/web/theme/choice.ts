// What someone chose about the look, remembered by their device. public/theme.js puts it in place.

import { useSyncExternalStore } from 'react'
import type { Theme } from '../../shared/themes.ts'

declare global {
  interface Window {
    /** From public/theme.js */
    showTheme(isChosen?: boolean): void
    /** Settles when the chosen theme can be seen, or can't be loaded. */
    themeReady?: Promise<void>
  }
}

type Name = 'theme' | 'style' | 'sounds'

/** Also comes after another tab chose something. */
const listen = (heard: () => void) => {
  addEventListener('chosen', heard)
  return () => removeEventListener('chosen', heard)
}

export const useChosen = (name: Name) => useSyncExternalStore(listen, () => localStorage.getItem(name))

/** Empty for whatever is usual. */
export function choose(name: Name, value: string | null, isByHand = false) {
  if (value === null) localStorage.removeItem(name)
  else localStorage.setItem(name, value)
  window.showTheme(isByHand)
}

/** The chosen theme, if the server still has it. */
export function useStyle(themes: Theme[]): Theme | undefined {
  const style = useChosen('style')
  if (!style) return undefined
  const { key } = JSON.parse(style) as Theme
  return themes.find(each => each.key === key)
}

/** The same, unless it is left out by ?plain or couldn't be loaded. */
export function useShownStyle(themes: Theme[]): Theme | undefined {
  const style = useStyle(themes)
  const shown = useSyncExternalStore(listen, () => document.documentElement.dataset.theme)
  return style?.key === shown ? style : undefined
}

export const chooseStyle = (theme: Theme | undefined) => choose('style', theme ? JSON.stringify(theme) : null, true)

import { MonitorIcon, MoonIcon, SunIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from './button.tsx'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from './dropdown-menu.tsx'

declare global {
  interface Window {
    /** From public/theme.js */
    showTheme(): void
  }
}

const themes = { system: MonitorIcon, light: SunIcon, dark: MoonIcon } as const
type Theme = keyof typeof themes

export function ThemeMenu() {
  const { t } = useTranslation()
  const [theme, setTheme] = useState<Theme>(() => (localStorage.getItem('theme') as Theme | null) ?? 'system')
  const Icon = themes[theme]

  function choose(next: Theme) {
    if (next === 'system') localStorage.removeItem('theme')
    else localStorage.setItem('theme', next)
    window.showTheme()
    setTheme(next)
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label={t('theme.label')} />}>
        <Icon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-auto">
        <DropdownMenuRadioGroup value={theme} onValueChange={choose}>
          {(Object.keys(themes) as Theme[]).map(each => {
            const Icon = themes[each]
            return (
              <DropdownMenuRadioItem key={each} value={each}>
                <Icon />
                {t(`theme.${each}`)}
              </DropdownMenuRadioItem>
            )
          })}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

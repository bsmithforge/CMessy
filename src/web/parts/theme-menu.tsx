// Light or dark, and themes if the server has any. Remembered by the device.

import { MonitorIcon, MoonIcon, SunIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useSession } from '../api.ts'
import { choose, chooseStyle, useChosen, useShownStyle } from '../theme/choice.ts'
import { Button } from './button.tsx'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from './dropdown-menu.tsx'

const looks = { system: MonitorIcon, light: SunIcon, dark: MoonIcon } as const
type Look = keyof typeof looks

export function ThemeMenu() {
  const { t } = useTranslation()
  const { data } = useSession()
  const themes = data && data.state !== 'setup' ? data.themes : []
  const style = useShownStyle(themes)
  const look = (useChosen('theme') as Look | null) ?? 'system'
  const isSilent = useChosen('sounds') === 'off'
  const Icon = looks[look]
  const hasSounds = style && Object.keys(style.sounds).length > 0

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="ghost" size="icon" aria-label={t(themes.length ? 'theme.labelAll' : 'theme.label')} />}
      >
        <Icon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-auto">
        {/* A theme made for one of them leaves nothing to choose. */}
        {(!style || style.look === 'both') && (
          <DropdownMenuRadioGroup
            value={look}
            onValueChange={(next: Look) => choose('theme', next === 'system' ? null : next)}
          >
            {(Object.keys(looks) as Look[]).map(each => {
              const Icon = looks[each]
              return (
                <DropdownMenuRadioItem key={each} value={each}>
                  <Icon />
                  {t(`theme.${each}`)}
                </DropdownMenuRadioItem>
              )
            })}
          </DropdownMenuRadioGroup>
        )}
        {themes.length > 0 && (
          <>
            {(!style || style.look === 'both') && <DropdownMenuSeparator />}
            <DropdownMenuRadioGroup
              value={style?.key ?? ''}
              onValueChange={(key: string) => chooseStyle(themes.find(each => each.key === key))}
            >
              <DropdownMenuLabel>{t('theme.themes')}</DropdownMenuLabel>
              <DropdownMenuRadioItem value="">{t('theme.usual')}</DropdownMenuRadioItem>
              {themes.map(({ key, name }) => (
                <DropdownMenuRadioItem key={key} value={key}>
                  {name}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </>
        )}
        {hasSounds && (
          <DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuCheckboxItem
              checked={!isSilent}
              onCheckedChange={isOn => choose('sounds', isOn ? null : 'off')}
            >
              {t('theme.sounds')}
            </DropdownMenuCheckboxItem>
          </DropdownMenuGroup>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

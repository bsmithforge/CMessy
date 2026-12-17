// Keeps the chosen theme up to date, and lets it be heard.

import { useEffect } from 'react'
import { useSession } from '../api.ts'
import { choose, useChosen, useStyle } from './choice.ts'

export function useTheme() {
  const { data } = useSession()
  const theme = useStyle(data && data.state !== 'setup' ? data.themes : [])
  const chosen = useChosen('style')
  const isSilent = useChosen('sounds') === 'off'

  // Its files can have moved since this device chose it.
  const now = theme && JSON.stringify(theme)
  useEffect(() => {
    if (now && now !== chosen) choose('style', now)
  }, [now, chosen])

  const sounds = theme && !isSilent && Object.keys(theme.sounds).length ? JSON.stringify(theme.sounds) : undefined
  useEffect(() => {
    if (!sounds) return
    let stop: (() => void) | undefined
    let isLeft = false
    import('./sounds.ts').then(({ playSounds }) => {
      if (!isLeft) stop = playSounds(JSON.parse(sounds))
    })
    return () => {
      isLeft = true
      stop?.()
    }
  }, [sounds])
}

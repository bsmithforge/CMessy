// What a theme is: a folder with a stylesheet, and whatever that needs. See docs/themes.md.

/** When a theme can play a sound. If two come at once, the first of these is heard. */
export const moments = ['problem', 'open', 'close', 'on', 'off', 'choose', 'move'] as const
export type Moment = (typeof moments)[number]
export type Sounds = Partial<Record<Moment, string>>

export interface Theme {
  /** The name of its folder. */
  key: string
  name: string
  /** With "both", it follows what each person chose. */
  look: 'light' | 'dark' | 'both'
  /** The addresses of its files. */
  stylesheet: string
  sounds: Sounds
}

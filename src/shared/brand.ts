// What people choose for the whole place: its name, how it looks, and a few numbers.

/** What every screen needs to look right, also before anyone has signed in. */
export interface Look {
  /** Such as "#1f7c95". Empty for the app's own. */
  color: string | null
  /** Where the logo is. Empty for the app's own. */
  logo: string | null
}

export interface Settings extends Look {
  name: string
  /** Times are shown in this time zone, unless one has its own. */
  timeZone: string
  /** How many versions are kept of each entry. */
  versions: number
  /** Goes up with each change. Send it back when changing something. */
  marker: number
}

/** Fewer than the least would make history useless, so nobody gets there by a slip of the finger. */
export const versionsKept = { least: 10, most: 200, usual: 50 }

export const logoAt = (file: string) => `/api/v1/logo/${file}`

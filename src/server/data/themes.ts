// Themes are folders that whoever runs the server puts in the data folder. They are read each time,
// so that adding or changing one takes no restart.

import { readdir, readFile, realpath, stat } from 'node:fs/promises'
import { extname, join, sep } from 'node:path'
import { z } from 'zod'
import { type Moment, moments, type Sounds, type Theme } from '../../shared/themes.ts'

export interface ThemeFile {
  content: Buffer<ArrayBuffer>
  type: string
  /** Changes whenever the file does. */
  mark: string
}

export interface Themes {
  list(): Promise<Theme[]>
  /** What is wrong with any of them, in words for whoever runs the server. */
  problems(): Promise<string[]>
  open(key: string, path: string): Promise<ThemeFile | undefined>
}

const path = z.string().regex(/^[^/\\]/, 'must be the path of a file in its folder')
// Anything else in it is left alone, because a theme can be made for a newer version.
const description = z.object({
  name: z.string().trim().min(1).max(50),
  look: z.enum(['light', 'dark', 'both']).default('both'),
  stylesheet: path.default('theme.css'),
  sounds: z.record(z.string(), path).default({}),
})

/** Nothing else is handed out, whatever a folder holds. */
const types: Record<string, string> = {
  '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.m4a': 'audio/mp4',
}

const isMoment = (name: string): name is Moment => (moments as readonly string[]).includes(name)
const isHidden = (name: string) => name.startsWith('.')

interface Found {
  /** Missing if it can't be used at all. */
  theme?: Theme
  problems: string[]
}

export function folderThemes(folder: string): Themes {
  const read = async (): Promise<Found[]> => {
    const found = await readdir(folder, { withFileTypes: true }).catch(() => [])
    const folders = found.filter(each => !each.isFile() && !isHidden(each.name)).map(each => each.name)
    return Promise.all(folders.sort().map(key => describe(folder, key)))
  }
  return {
    list: async () => (await read()).flatMap(({ theme }) => theme ?? []),
    problems: async () => (await read()).flatMap(({ problems }) => problems),
    async open(key, path) {
      const type = types[extname(path).toLowerCase()]
      if (!type || [key, ...path.split('/')].some(each => !each || isHidden(each) || /[\\\0]/.test(each)))
        return undefined
      try {
        // A link in a theme that someone downloaded must not lead to anything outside of it.
        const root = await realpath(join(folder, key))
        const place = await realpath(join(root, path))
        const { size, mtimeMs } = await stat(place)
        if (!place.startsWith(root + sep)) return undefined
        return { content: await readFile(place), type, mark: `"${size.toString(36)}-${mtimeMs.toString(36)}"` }
      } catch {
        return undefined
      }
    },
  }
}

async function describe(folder: string, key: string): Promise<Found> {
  const unusable = (why: string) => ({ problems: [`The theme "${key}" can't be used: ${why}.`] })
  const at = (path: string) => `/themes/${[key, ...path.split('/')].map(encodeURIComponent).join('/')}`
  const isThere = (path: string) =>
    stat(join(folder, key, path)).then(
      each => each.isFile(),
      () => false,
    )
  let given: ReturnType<typeof description.safeParse>
  try {
    given = description.safeParse(JSON.parse(await readFile(join(folder, key, 'theme.json'), 'utf8')))
  } catch (error) {
    return unusable(`its theme.json can't be read (${(error as Error).message})`)
  }
  if (!given.success) {
    const [{ path, message }] = given.error.issues as [z.core.$ZodIssue]
    return unusable(`"${path.join('.')}" in its theme.json is wrong (${message})`)
  }
  const { name, look, stylesheet, sounds } = given.data
  if (!(await isThere(stylesheet))) return unusable(`it has no file "${stylesheet}"`)

  const problems: string[] = []
  const heard: Sounds = {}
  for (const [moment, path] of Object.entries(sounds)) {
    if (!isMoment(moment)) problems.push(`The theme "${key}" has a sound for "${moment}", which doesn't exist.`)
    else if (!(await isThere(path)))
      problems.push(`The theme "${key}" has no file "${path}" for its sound "${moment}".`)
    else heard[moment] = at(path)
  }
  return { theme: { key, name, look, stylesheet: at(stylesheet), sounds: heard }, problems }
}

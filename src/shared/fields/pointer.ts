import type { Rules } from './rules.ts'

/** Links and files: the IDs of what they point at, in order. Whether those exist is for the server to check. */
export const pointer: Rules<string[]> = {
  expected: 'a list of IDs',
  check: (value, { many }) => {
    const ids = Array.isArray(value) ? [...new Set(value)] : []
    const fits = ids.length > 0 && ids.every(each => typeof each === 'string' && /^[0-9a-f-]{36}$/.test(each))
    return fits && (many || ids.length === 1) ? ids : undefined
  },
}

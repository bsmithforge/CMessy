import { plain } from '../keys.ts'
import type { Field } from '../types.ts'
import { type Rules, sortText } from './rules.ts'

const nameOf = ({ options = [] }: Field, id: string) => options.find(each => each.id === id)?.name ?? ''
const sameName = (a: string, b: string) => plain(a).trim() === plain(b).trim()

/** Finds an option by what it is called. One that was removed only counts if no other fits. */
export const findOption = ({ options = [] }: Field, name: string) =>
  options.filter(each => sameName(each.name, name)).sort((a, b) => Number(a.hidden) - Number(b.hidden))[0]

const unique = <T>(items: T[]) => [...new Set(items)]
const isOption = ({ options = [] }: Field, id: unknown) => options.some(each => each.id === id)

export const choice: Rules<string> = {
  expected: 'one of the options',
  check: (value, field) => (isOption(field, value) ? (value as string) : undefined),
  toText: (value, field) => nameOf(field, value),
  fromText: (text, field) => findOption(field, text)?.id,
}

export const choices: Rules<string[]> = {
  expected: 'a list of options',
  check: (value, field) =>
    Array.isArray(value) && value.every(each => isOption(field, each)) ? unique(value as string[]) : undefined,
  toText: (value, field) => value.map(each => nameOf(field, each)),
}

export const tags: Rules<string[]> = {
  expected: 'a list of up to 100 words, each with up to 50 characters',
  check: value => {
    if (!Array.isArray(value) || !value.every(each => typeof each === 'string')) return undefined
    const words = unique(value.map(each => each.replace(/\s+/g, ' ').trim()).filter(Boolean))
    return words.length <= 100 && words.every(each => each.length <= 50) ? words : undefined
  },
  toText: value => value,
  sort: value => sortText(value.join(', ')),
}

import { readdirSync, readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

test('spacing uses start and end, so the interface can be mirrored for languages read from right to left', () => {
  const folder = new URL('../../src/web/', import.meta.url)
  const found = readdirSync(folder, { recursive: true, encoding: 'utf8' })
    .filter(name => /\.(tsx|css)$/.test(name))
    .flatMap(name => {
      const text = readFileSync(new URL(name, folder), 'utf8')
      // Names of classes, and a side given on its own, as in side="left". The words are fine in a comment.
      const sided =
        /(?<![\w-])-?(?:(?:[mp][lr]|left|right)-[\w.[(]|(?:border-[lr]|rounded-[lrtb]*[lr]|text-(?:left|right)|float-(?:left|right))(?:-[\w.[(]|(?=["'\s]))|(?<=["'])(?:left|right)(?=["']))/g
      return [...text.matchAll(sided)].map(match => `${name}: ${match[0]}`)
    })
  expect(found).toEqual([])
})

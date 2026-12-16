import { describe, expect, test } from 'vitest'
import {
  entriesIn,
  filesIn,
  linkedEntry,
  linkedFile,
  linkToEntry,
  linkToFile,
  safeAddress,
} from '../../src/shared/text/links.ts'

const one = '019b2f00-0000-7000-8000-000000000001'
const two = '019b2f00-0000-7000-8000-000000000002'
const [a, b] = [`entry:${one}`, `entry:${two}`]

describe('links to entries', () => {
  test('are found in order, once, wherever a link can be', () => {
    expect(entriesIn(`[x](${b}) and [y](${a} "title") and [z](${b})`)).toEqual([two, one])
    expect(entriesIn(`[**x**](${a}) [![i](i.png)](${b})`)).toEqual([one, two])
    expect(entriesIn(`> - [x](${a})\n\n| a |\n| - |\n| [y](${b}) |\n\nNote[^1]\n\n[^1]: [z](${a})`)).toEqual([one, two])
    expect(entriesIn(`[x][r] and [y][s]\n\n[r]: ${a}\n[s]: ${b}`)).toEqual([one, two])
    expect(entriesIn(`<${a}>`)).toEqual([one])
  })

  test('are not found in anything else', () => {
    for (const text of [
      `![x](${a})`,
      `\`[x](${a})\``,
      `\`\`\`\n[x](${a})\n\`\`\``,
      `    [x](${a})`,
      `\\[x](${a})`,
      `<a href="${a}">x</a>`,
      `${a} and [x](${a}/more)`,
      `[x](${a.toUpperCase()})`,
      `[x](entry:${one.slice(1)})`,
      `[x](entry:${one}0)`,
      `[x](${a.replace(':', '%3A')})`,
      '[x](entry:)',
      '',
    ])
      expect(entriesIn(text), text).toEqual([])
  })

  // The first address of a label is the one that counts. One that nothing uses leads nowhere.
  test.each([
    ['an image', `![x][r]\n\n[r]: ${a}`, []],
    ['nothing', `[r]: ${a}`, []],
    ['the same label in another case', `[x][r]\n\n[r]: ${a}\n[R]: ${b}`, [one]],
    ['a second address for the same label', `[x][r]\n\n[r]: ${a}\n[r]: ${b}`, [one]],
  ])('an address that is kept apart is only a link when a link uses it: %s', (_, text, found) => {
    expect(entriesIn(text)).toEqual(found)
  })

  test('are written and read back by their ID', () => {
    expect(linkToEntry(one)).toBe(a)
    expect(linkedEntry(a)).toBe(one)
    expect(linkedEntry('https://example.com')).toBeUndefined()
    expect(entriesIn(`[x](${linkToEntry(two)})`)).toEqual([two])
  })
})

test.each([
  ['http://example.com/a?b=c#d', true],
  ['HTTPS://EXAMPLE.COM', true],
  ['mailto:me@example.com', true],
  ['tel:+33123456789', true],
  ['javascript:alert(1)', false],
  ['JavaScript:alert(1)', false],
  [' https://example.com', false],
  ['java\nscript:alert(1)', false],
  ['data:text/html,x', false],
  ['vbscript:x', false],
  ['entry:abc', false],
  ['//example.com', false],
  ['/entries/1', false],
  ['https:/example.com', false],
  ['https://', false],
  ['', false],
])('only a web, mail or phone address can be opened: %j', (address, opens) => {
  expect(safeAddress(address)).toBe(opens ? address : undefined)
})

describe('files in a text', () => {
  const [x, y] = ['019b2f00-0000-7000-8000-0000000000f1', '019b2f00-0000-7000-8000-0000000000f2']
  const [fx, fy] = [`file:${x}`, `file:${y}`]

  test('are found in order, once, whether they are shown or linked, wherever that can be', () => {
    expect(filesIn(`![a](${fy}) and [b](${fx}) and ![c](${fy})`)).toEqual([y, x])
    expect(filesIn(`[**a**](${fx}) [![i](${fy})](${fx})`)).toEqual([x, y])
    expect(filesIn(`> - ![a](${fx})\n\n| a |\n| - |\n| [y](${fy}) |\n\nNote[^1]\n\n[^1]: ![z](${fx})`)).toEqual([x, y])
    expect(filesIn(`![a][r] and [b][s]\n\n[r]: ${fx}\n[s]: ${fy}`)).toEqual([x, y])
    expect(filesIn(`<${fx}>`)).toEqual([x])
    expect(filesIn(`![a](${fx} "title")`)).toEqual([x])
  })

  test('are not found in anything else, and an address that is only kept apart is not enough', () => {
    for (const text of [
      `\`![x](${fx})\``,
      `\`\`\`\n![x](${fx})\n\`\`\``,
      `    ![x](${fx})`,
      `!\\[x](${fx})`,
      `<a href="${fx}">x</a>`,
      `<img src="${fx}">`,
      `${fx} and [x](${fx}/more)`,
      `![x](${fx.toUpperCase()})`,
      `![x](file:${x.slice(1)})`,
      `![x](file:${x}0)`,
      `![x](${fx.replace(':', '%3A')})`,
      `![x](entry:${x})`,
      '![x](file:)',
      `[r]: ${fx}`,
      '',
    ])
      expect(filesIn(text), text).toEqual([])
    expect(filesIn(`![x][r]\n\n[r]: ${fx}\n[R]: ${fy}`)).toEqual([x])
    expect(filesIn(`![x][r]\n\n[r]: ${fx}\n[r]: ${fy}`)).toEqual([x])
  })

  test('are not mixed up with links to entries, and each is only found by its own', () => {
    const text = `[a](entry:${x}) ![b](${fy}) [c](${fx})`
    expect(filesIn(text)).toEqual([y, x])
    expect(entriesIn(text)).toEqual([x])
    expect(entriesIn(`![a](${fx})`)).toEqual([])
    expect(filesIn(`![a](entry:${x})`)).toEqual([])
  })

  test('are written and read back by their ID', () => {
    expect(linkToFile(x)).toBe(fx)
    expect(linkedFile(fx)).toBe(x)
    expect(linkedFile(`entry:${x}`)).toBeUndefined()
    expect(linkedFile('https://example.com')).toBeUndefined()
    expect(filesIn(`![a](${linkToFile(y)})`)).toEqual([y])
  })
})

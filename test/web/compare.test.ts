// Comparing two versions of a text. Whatever is marked, both versions have to be in it completely.

import { readdirSync, readFileSync } from 'node:fs'
import type { Nodes, Root } from 'mdast'
import { describe, expect, test } from 'vitest'
import { parseMarkdown } from '../../src/shared/text/convert.ts'
import { compareLists, compareTexts, compareWords, type How } from '../../src/web/history/compare.ts'

/** Changes as "[-removed-]" and "{+added+}". */
const signs = (how: How | undefined, text: string) =>
  how === 'removed' ? `[-${text}-]` : how === 'added' ? `{+${text}+}` : text
const words = (was: string, now: string) =>
  compareWords(was, now)
    .map(({ how, text }) => signs(how, text))
    .join('')
const lists = (was: string, now: string) =>
  compareLists([...was], [...now], each => each).map(each =>
    [each.same, each.removed, each.added].map(one => one.join('')),
  )

/** A short way to write a tree, in which each block has its kind in front. */
function show(node: Nodes): string {
  const { data } = node
  const inside = () => ('children' in node ? node.children.map(show) : [])
  const said = () => {
    switch (node.type) {
      case 'text':
        return node.value
      case 'code':
        return `code(${data?.parts ? data.parts.map(each => signs(each.how, each.text)).join('') : node.value})`
      case 'inlineCode':
      case 'html':
        return `${node.type}(${node.value})`
      case 'image':
        return `image(${node.url})`
      case 'link':
        return `link(${node.url} ${inside().join('')})`
      case 'listItem':
        return `${node.checked == null ? '' : node.checked ? '[x]' : '[ ]'}(${inside().join(' ')})`
      case 'paragraph':
      case 'tableCell':
      case 'heading':
      case 'strong':
      case 'emphasis':
      case 'delete':
        return `${node.type === 'paragraph' ? 'p' : node.type}(${inside().join('')})`
      case 'root':
        return inside().join(' ')
      default:
        return `${node.type}(${inside().join(' ')})`
    }
  }
  return signs(data?.how, said())
}
const texts = (was: string, now: string) => show(compareTexts(was, now))

describe('words', () => {
  test.each([
    ['nothing changed', 'one two', 'one two', 'one two'],
    ['one word', 'The red goat', 'The brown goat', 'The [-red-]{+brown+} goat'],
    ['words next to each other are one change', 'a red goat', 'one brown goat', '[-a red-]{+one brown+} goat'],
    ['a word at the end', 'one', 'one two', 'one{+ two+}'],
    ['a sign', 'Hello.', 'Hello!', 'Hello[-.-]{+!+}'],
    ['only spaces', 'one two', 'one  two', 'one[- -]{+  +}two'],
    ['only a new line', 'one two', 'one\ntwo', 'one[- -]{+\n+}two'],
    ['from nothing', '', 'one two', '{+one two+}'],
    ['to nothing', 'one two', '', '[-one two-]'],
    ['accents', 'un café noir', 'un cafe noir', 'un [-café-]{+cafe+} noir'],
    ['German', 'Die Ziege schläft heute.', 'Die Ziege schlief heute.', 'Die Ziege [-schläft-]{+schlief+} heute.'],
    ['Russian', 'Коза спит дома', 'Коза ест дома', 'Коза [-спит-]{+ест+} дома'],
    ['Arabic', 'الماعز ينام الآن', 'الماعز يأكل الآن', 'الماعز [-ينام-]{+يأكل+} الآن'],
    ['Japanese, without spaces', '私は山羊が好きです', '私は羊が好きです', '私は[-山羊-]{+羊+}が好きです'],
    ['emoji', 'Good 👍🏽 day 👨‍👩‍👧', 'Good 👍 day 👨‍👩‍👧', 'Good [-👍🏽-]{+👍+} day 👨‍👩‍👧'],
  ])('%s', (_, was, now, expected) => {
    expect(words(was, now)).toBe(expected)
  })
  test('nothing at all', () => expect(compareWords('', '')).toEqual([]))
})

describe('lists', () => {
  test.each([
    ['the same', 'abc', 'abc', [['abc', '', '']]],
    ['empty', '', '', [['', '', '']]],
    [
      'one added in the middle',
      'ac',
      'abc',
      [
        ['a', '', 'b'],
        ['c', '', ''],
      ],
    ],
    [
      'one removed at the start',
      'abc',
      'bc',
      [
        ['', 'a', ''],
        ['bc', '', ''],
      ],
    ],
    ['everything else', 'abc', 'xy', [['', 'abc', 'xy']]],
    [
      'several places',
      'abcdef',
      'axcdyf',
      [
        ['a', 'b', 'x'],
        ['cd', 'e', 'y'],
        ['f', '', ''],
      ],
    ],
    ['the same item twice', 'aa', 'aaa', [['aa', '', 'a']]],
  ])('%s', (_, was, now, expected) => {
    expect(lists(was, now)).toEqual(expected)
  })

  test('too much to compare counts as changed, apart from how it starts and ends', () => {
    const many = (sign: string) => ['a', ...Array.from({ length: 2100 }, (_, i) => `${sign}${i}`), 'z']
    const found = compareLists(many('x'), many('y'), each => each)
    expect(found.map(each => [each.same.length, each.removed.length, each.added.length])).toEqual([
      [1, 2100, 2100],
      [1, 0, 0],
    ])
  })
})

describe('texts', () => {
  const blocks: [string, string, string | undefined, string | undefined][] = [
    ['a paragraph', 'One red goat eats.', 'One brown goat eats.', 'p(One [-red-]{+brown+} goat eats.)'],
    ['a heading', '## One red goat', '## One brown goat', 'heading(One [-red-]{+brown+} goat)'],
    ['a list', '- one red goat\n- two', '- one brown goat\n- two', 'list((p(one [-red-]{+brown+} goat)) (p(two)))'],
    [
      'a numbered list',
      '1. one red goat\n2. two',
      '1. one brown goat\n2. two',
      'list((p(one [-red-]{+brown+} goat)) (p(two)))',
    ],
    ['a checklist', '- [ ] one red goat', '- [ ] one brown goat', 'list([ ](p(one [-red-]{+brown+} goat)))'],
    ['a quote', '> one red goat', '> one brown goat', 'blockquote(p(one [-red-]{+brown+} goat))'],
    ['code', '```\nlet red = 1\n```', '```\nlet brown = 1\n```', 'code(let [-red-]{+brown+} = 1)'],
    [
      'a table',
      '| a | b |\n|---|---|\n| one red goat | 2 |',
      '| a | b |\n|---|---|\n| one brown goat | 2 |',
      'table(tableRow(tableCell(a) tableCell(b)) tableRow(tableCell(one [-red-]{+brown+} goat) tableCell(2)))',
    ],
    ['a footnote', '[^1]: one red goat', '[^1]: one brown goat', 'footnoteDefinition(p(one [-red-]{+brown+} goat))'],
    ['an image', '![x](a.png)', '![x](b.png)', 'p([-image(a.png)-]{+image(b.png)+})'],
    ['a line', '---', undefined, undefined],
    ['HTML', '<div>red</div>', '<div>brown</div>', '[-html(<div>red</div>)-] {+html(<div>brown</div>)+}'],
  ]
  test.each(blocks)('%s is added, removed and changed', (_, was, now, expected) => {
    const [start, end] = ['The start.', 'The end.']
    const between = (...each: string[]) => [start, ...each, end].join('\n\n')
    const whole = texts(was, was)
    expect(whole).not.toMatch(/\[-|\{\+/)
    expect(texts(between(), between(was))).toBe(`p(${start}) {+${whole}+} p(${end})`)
    expect(texts(between(was), between())).toBe(`p(${start}) [-${whole}-] p(${end})`)
    expect(texts('', was)).toBe(`{+${whole}+}`)
    expect(texts(was, '')).toBe(`[-${whole}-]`)
    if (now) expect(texts(between(was), between(now))).toBe(`p(${start}) ${expected} p(${end})`)
  })

  test('links and formatting are kept whole', () => {
    const line = (inside: string) => `We saw ${inside} at the farm today.`
    expect(texts(line('**the goat**'), line('the goat'))).toBe(
      'p(We saw [-strong(the goat)-]{+the goat+} at the farm today.)',
    )
    expect(texts(line('[the goat](https://a.example)'), line('[the goat](https://b.example)'))).toBe(
      'p(We saw [-link(https://a.example the goat)-]{+link(https://b.example the goat)+} at the farm today.)',
    )
    // Both words of one link changed, so it is one link before and one after, and not one for each word.
    expect(texts(line('[red goats](https://a.example)'), line('[brown cows](https://a.example)'))).toBe(
      'p(We saw [-link(https://a.example red goats)-]{+link(https://a.example brown cows)+} at the farm today.)',
    )
    expect(texts(line('**red goats**'), line('**brown cows**'))).toBe(
      'p(We saw [-strong(red goats)-]{+strong(brown cows)+} at the farm today.)',
    )
    expect(texts(line('`red`'), line('`brown`'))).toBe(
      'p(We saw [-inlineCode(red)-]{+inlineCode(brown)+} at the farm today.)',
    )
  })

  test('a line added to code marks only that line', () => {
    const code = (...lines: string[]) => ['```', ...lines, '```'].join('\n')
    expect(texts(code('let a = 1', 'let b = 2'), code('let a = 1', 'let b = 2', 'let c = 3'))).toBe(
      'code(let a = 1\nlet b = 2{+\nlet c = 3+})',
    )
    expect(texts(code('let a = 1', 'let b = 2'), code('let a = 1', 'let c = 3', 'let b = 2'))).toBe(
      'code(let a = 1\n{+let c = 3\n+}let b = 2)',
    )
    expect(texts(code('let a = 1', 'let b = 2', 'let c = 3'), code('let a = 1', 'let c = 3'))).toBe(
      'code(let a = 1\n[-let b = 2\n-]let c = 3)',
    )
  })

  test('blocks that have little in common are removed and added as a whole', () => {
    expect(texts('One red goat.', 'Nobody knows why it rains.')).toBe(
      '[-p(One red goat.)-] {+p(Nobody knows why it rains.)+}',
    )
    expect(texts('# One red goat', '## One red goat')).toBe('[-heading(One red goat)-] {+heading(One red goat)+}')
    expect(texts('- one red goat', '1. one red goat')).toBe('[-list((p(one red goat)))-] {+list((p(one red goat)))+}')
  })

  test('a list that grew or shrank is the same list', () => {
    const items = (...all: string[]) => all.map(each => `- ${each}`).join('\n')
    expect(texts(items('one'), items('one', 'two', 'three', 'four', 'five'))).toBe(
      'list((p(one)) {+(p(two))+} {+(p(three))+} {+(p(four))+} {+(p(five))+})',
    )
    expect(texts(items('one', 'two', 'three', 'four'), items('two'))).toBe(
      'list([-(p(one))-] (p(two)) [-(p(three))-] [-(p(four))-])',
    )
    expect(texts(items('a', 'b', 'c'), items('c', 'a', 'b'))).toBe('list({+(p(c))+} (p(a)) (p(b)) [-(p(c))-])')
    const nested = (...all: string[]) => `- one\n${all.map(each => `  - ${each}`).join('\n')}\n- two`
    expect(texts(nested('red goat', 'cow'), nested('red goat here', 'cow', 'cat'))).toBe(
      'list((p(one) list((p(red goat{+ here+})) (p(cow)) {+(p(cat))+})) (p(two)))',
    )
  })

  test('a ticked item is the old one removed and the new one added', () => {
    expect(texts('- [ ] feed\n- [ ] clean', '- [x] feed\n- [ ] clean')).toBe(
      'list([-[ ](p(feed))-] {+[x](p(feed))+} [ ](p(clean)))',
    )
  })

  test('tables are compared row by row, unless there is another column', () => {
    const table = (...rows: string[][]) =>
      [rows[0]!, rows[0]!.map(() => '---'), ...rows.slice(1)].map(each => `| ${each.join(' | ')} |`).join('\n')
    const [head, red, blue] = [
      ['Name', 'Size'],
      ['Red', '1'],
      ['Blue', '2'],
    ]
    const row = (...cells: string[]) => `tableRow(${cells.map(each => `tableCell(${each})`).join(' ')})`
    expect(texts(table(head, red), table(head, red, blue))).toBe(
      `table(${row('Name', 'Size')} ${row('Red', '1')} {+${row('Blue', '2')}+})`,
    )
    expect(texts(table(head, red, blue), table(head, blue))).toBe(
      `table(${row('Name', 'Size')} [-${row('Red', '1')}-] ${row('Blue', '2')})`,
    )
    // The first cell says what a row is about, so this is the same one, even if all else changed.
    const [was, now] = [
      ['Red', 'one', 'two'],
      ['Red', 'three', 'four'],
    ]
    const heads = ['Name', 'Size', 'Age']
    expect(texts(table(heads, was), table(heads, now))).toBe(
      `table(${row(...heads)} ${row('Red', '[-one-]{+three+}', '[-two-]{+four+}')})`,
    )
    expect(texts(table(heads, was), table(heads, ['Blue', 'three', 'four']))).toBe(
      `table(${row(...heads)} [-${row(...was)}-] {+${row('Blue', 'three', 'four')}+})`,
    )
    expect(texts(table(head, red), table(['Title', 'Size'], red))).toBe(
      `table(${row('[-Name-]{+Title+}', 'Size')} ${row('Red', '1')})`,
    )
    expect(texts(table(head, red), table([...head, 'Age'], [...red, '3']))).toBe(
      `[-table(${row('Name', 'Size')} ${row('Red', '1')})-] {+table(${row('Name', 'Size', 'Age')} ${row('Red', '1', '3')})+}`,
    )
  })
})

/** Everything the text says, without spaces, after taking out what was only added or only removed. */
function saying(node: Nodes, without?: How): string {
  if (without && node.data?.how === without) return ''
  if (node.type === 'code' && node.data?.parts)
    return bare(
      node.data.parts
        .filter(each => each.how !== without)
        .map(each => each.text)
        .join(''),
    )
  if ('children' in node) return node.children.map(each => saying(each, without)).join('')
  if ('url' in node) return bare(node.url)
  return 'value' in node ? bare(node.value) : ''
}
const bare = (text: string) => text.replace(/\s+/g, '')
const marks = (node: Nodes): number =>
  (node.data?.how ? 1 : 0) +
  (node.data?.parts?.filter(each => each.how).length ?? 0) +
  ('children' in node ? (node.children as Nodes[]).reduce((sum, each) => sum + marks(each), 0) : 0)

function holdsBoth(was: string, now: string, about: string) {
  const tree: Root = compareTexts(was, now)
  expect(saying(tree, 'added'), `${about}: what it said before`).toBe(saying(parseMarkdown(was)))
  expect(saying(tree, 'removed'), `${about}: what it says now`).toBe(saying(parseMarkdown(now)))
}

/** Gives the same numbers every time, so that a failure can be repeated. */
function dice(seed: number) {
  let state = seed
  return (below: number) => {
    state = (state * 1664525 + 1013904223) % 4294967296
    return Math.floor((state / 4294967296) * below)
  }
}

describe('every kind of text', () => {
  const folder = new URL('../content/', import.meta.url)
  const files = readdirSync(folder).map(name => ({ name, text: readFileSync(new URL(name, folder), 'utf8') }))

  test.each(files)('$name is the same as itself', ({ text }) => {
    const tree = compareTexts(text, text)
    expect(marks(tree)).toBe(0)
    expect(saying(tree)).toBe(saying(parseMarkdown(text)))
  })

  test('any two hold both', () => {
    for (const a of files) for (const b of files) holdsBoth(a.text, b.text, `${a.name} and ${b.name}`)
  })

  test('any one that was edited holds both', () => {
    const next = dice(7)
    const some = [
      'goat',
      ' ',
      '\n',
      '\n\n',
      '**',
      '- ',
      '> ',
      '`',
      '[x](y)',
      '山羊',
      '👍🏽',
      '| a |',
      '1. ',
      '[^1]',
      '# ',
    ]
    for (const { name, text } of files)
      for (let round = 0; round < 25; round++) {
        let edited = text
        for (let i = 0; i <= next(6); i++) {
          const at = next(edited.length + 1)
          const what = next(3)
          const added = what === 1 ? '' : some[next(some.length)]!
          edited = edited.slice(0, at) + added + edited.slice(at + (what === 0 ? 0 : next(20)))
        }
        holdsBoth(text, edited, `${name}, round ${round}`)
      }
  })

  test('a very long one takes no more than about a second', () => {
    const next = dice(3)
    const vocabulary = Array.from({ length: 800 }, (_, i) => `word${i}`)
    const sentence = (length: number) => Array.from({ length }, () => vocabulary[next(800)]).join(' ')
    const paragraphs = Array.from({ length: 250 }, () => sentence(110))
    const join = (all: string[]) => all.join('\n\n')
    const each = (text: string) =>
      text
        .split(' ')
        .map(word => (next(5) ? word : 'other'))
        .join(' ')
    const size = join(paragraphs).length
    expect(size).toBeGreaterThan(180_000)
    const cases: Record<string, [string, string]> = {
      'one word': [join(paragraphs), join(paragraphs.with(120, sentence(110)))],
      'every paragraph': [join(paragraphs), join(paragraphs.map(each))],
      'nothing in common': [join(paragraphs), join(paragraphs.map(() => sentence(110)))],
      'in another order': [join(paragraphs), join(paragraphs.toReversed())],
      'one paragraph': [sentence(26_000), sentence(26_000)],
      'one list': [paragraphs.map(one => `- ${one}`).join('\n'), paragraphs.map(one => `- ${each(one)}`).join('\n')],
      code: [`\`\`\`\n${sentence(26_000)}\n\`\`\``, `\`\`\`\n${sentence(26_000)}\n\`\`\``],
      'short lines': [
        Array.from({ length: 5000 }, () => `- ${sentence(5)}`).join('\n'),
        Array.from({ length: 5000 }, () => `- ${sentence(5)}`).join('\n'),
      ],
    }
    const took = Object.entries(cases).map(([name, [was, now]]) => {
      // Reading the text isn't part of comparing it.
      parseMarkdown(was)
      const from = performance.now()
      const tree = compareTexts(was, now)
      const time = performance.now() - from
      expect(saying(tree, 'added'), name).toBe(saying(parseMarkdown(was)))
      return [name, Math.round(time)] as const
    })
    console.info(JSON.stringify(Object.fromEntries(took)))
    // With room for a slow computer that is doing other things.
    for (const [name, time] of took) expect(time, name).toBeLessThan(3000)
  }, 60_000)
})

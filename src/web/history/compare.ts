// Finds what changed between two versions of a text. Works on its blocks first, and then on the words
// of those that are still much the same, so that the result can be shown like any other text.

import type { Nodes, Root, Table } from 'mdast'
import { parseMarkdown } from '../../shared/text/convert.ts'

export type How = 'added' | 'removed'
/** Some words. Without "how", they are in both. */
export interface Part {
  how?: How
  text: string
}

declare module 'mdast' {
  interface Data {
    how?: How
    /** Instead of the value of some code. */
    parts?: Part[]
  }
}

/** What is in both, and then what is only in one of them. */
export interface Hunk<T> {
  same: T[]
  removed: T[]
  added: T[]
}

/** More than this would take too long, so then everything in between counts as changed. */
const mostWork = 4_000_000

/** Compares two lists, keeping as many of their items as possible. */
export function compareLists<T>(was: T[], now: T[], keyOf: (item: T) => string): Hunk<T>[] {
  const [a, b] = [was.map(keyOf), now.map(keyOf)]
  // Most of a text is usually the same, so the beginning and the end need no work.
  let start = 0
  while (start < a.length && start < b.length && a[start] === b[start]) start++
  let end = 0
  while (end < a.length - start && end < b.length - start && a.at(-1 - end) === b.at(-1 - end)) end++
  const [rows, columns] = [a.length - start - end, b.length - start - end]
  const isSame = (i: number, j: number) => a[start + i] === b[start + j]

  const hunks: Hunk<T>[] = [{ same: now.slice(0, start), removed: [], added: [] }]
  const last = () => hunks.at(-1)!
  const keep = (items: T[]) => {
    if (last().removed.length || last().added.length) hunks.push({ same: [], removed: [], added: [] })
    for (const each of items) last().same.push(each)
  }
  if (rows * columns > mostWork) {
    last().removed = was.slice(start, start + rows)
    last().added = now.slice(start, start + columns)
  } else {
    // How many items the rest of both lists share, from each pair of places on.
    const width = columns + 1
    const shared = new Uint16Array((rows + 1) * width)
    const at = (i: number, j: number) => shared[i * width + j]!
    for (let i = rows - 1; i >= 0; i--)
      for (let j = columns - 1; j >= 0; j--)
        shared[i * width + j] = isSame(i, j) ? at(i + 1, j + 1) + 1 : Math.max(at(i + 1, j), at(i, j + 1))
    let [i, j] = [0, 0]
    while (i < rows || j < columns)
      if (i < rows && j < columns && isSame(i, j)) {
        keep([now[start + j]!])
        i++
        j++
      } else if (j >= columns || (i < rows && at(i + 1, j) >= at(i, j + 1))) last().removed.push(was[start + i++]!)
      else last().added.push(now[start + j++]!)
  }
  if (end) keep(now.slice(now.length - end))
  return hunks
}

/** A space or a comma between two changes is easier to read as part of one change. */
function joined<T>(hunks: Hunk<T>[], isBetween: (item: T) => boolean): Hunk<T>[] {
  const result: Hunk<T>[] = []
  for (const hunk of hunks) {
    const before = result.at(-1)
    const isOne =
      before &&
      hunk.same.every(isBetween) &&
      (hunk.removed.length || hunk.added.length) &&
      before.removed.length + hunk.removed.length &&
      before.added.length + hunk.added.length
    if (isOne) {
      before.removed = [...before.removed, ...hunk.same, ...hunk.removed]
      before.added = [...before.added, ...hunk.same, ...hunk.added]
    } else result.push(hunk)
  }
  return result
}

// Knows where words end in every language, also in those without spaces.
const splitter = new Intl.Segmenter(undefined, { granularity: 'word' })
const wordsOf = (text: string) => [...splitter.segment(text)].map(each => each.segment)
const isBetween = (text: string) => /^[\s\p{P}]*$/u.test(text)

/** Compares plain text line by line, and those that changed word by word. */
export function compareWords(was: string, now: string): Part[] {
  // Every line ends in the same way then, also the last one.
  const linesOf = (text: string) => `${text}\n`.split(/(?<=\n)/)
  const parts = hunksOf(linesOf(was), linesOf(now)).flatMap(({ same, removed, added }): Part[] => [
    { text: same.join('') },
    ...hunksOf(wordsOf(removed.join('')), wordsOf(added.join(''))).flatMap(({ same, removed, added }): Part[] => [
      { text: same.join('') },
      { how: 'removed', text: removed.join('') },
      { how: 'added', text: added.join('') },
    ]),
  ])
  const result: Part[] = []
  for (const each of parts) {
    const before = result.at(-1)
    if (before && before.how === each.how) before.text += each.text
    else if (each.text) result.push(each)
  }
  const [before, last] = [result.at(-2), result.at(-1)!]
  if (last.how && before) {
    // Lines at the end that were added or removed brought the line break before them.
    before.text = before.text.slice(0, -1)
    last.text = `\n${last.text}`
  }
  last.text = last.text.slice(0, -1)
  return result.filter(each => each.text)
}
const hunksOf = (was: string[], now: string[]) =>
  joined(
    compareLists(was, now, each => each),
    isBetween,
  )

/** Compares formatted text, and gives back one text with what was added and removed marked in it. */
export const compareTexts = (was: string, now: string): Root => ({
  type: 'root',
  children: compareBlocks(parseMarkdown(was).children, parseMarkdown(now).children) as Root['children'],
})

const keyOf = (node: Nodes) => JSON.stringify(node, (name, value) => (name === 'position' ? undefined : value))
const mark = <T extends Nodes>(node: T, how: How): T => ({ ...node, data: { ...node.data, how } })

const compareBlocks = (was: Nodes[], now: Nodes[]): Nodes[] =>
  compareLists(was, now, keyOf).flatMap(({ same, removed, added }) => [...same, ...pair(removed, added)])

/** Finds the blocks that were only changed, and leaves the others removed and added as a whole. */
function pair(removed: Nodes[], added: Nodes[]): Nodes[] {
  const result: Nodes[] = []
  const bags = new Map([...removed, ...added].map(each => [each, countWords(each)]))
  let next = 0
  let waiting: Nodes[] = []
  for (const block of added) {
    let [best, at] = [0.4, -1]
    if (removed.length * added.length <= 10_000)
      for (let i = next; i < removed.length; i++) {
        if (!isAlike(removed[i]!, block)) continue
        const likeness = isSameRow(removed[i]!, block)
          ? 1
          : compareBags(bags.get(removed[i]!)!, bags.get(block)!, 'children' in block && isBox(block))
        if (likeness > best) [best, at] = [likeness, i]
      }
    if (at < 0) {
      waiting.push(mark(block, 'added'))
      continue
    }
    result.push(...removed.slice(next, at).map(each => mark(each, 'removed')), ...waiting, merge(removed[at]!, block))
    waiting = []
    next = at + 1
  }
  return [...result, ...removed.slice(next).map(each => mark(each, 'removed')), ...waiting]
}

/** The first cell usually says what a row is about. */
function isSameRow(a: Nodes, b: Nodes) {
  if (a.type !== 'tableRow' || b.type !== 'tableRow') return false
  const [was, now] = [a.children[0]!, b.children[0]!]
  return was.children.length > 0 && keyOf(was) === keyOf(now)
}

const isBox = ({ type }: Nodes) => ['list', 'listItem', 'blockquote', 'table', 'footnoteDefinition'].includes(type)

function isAlike(a: Nodes, b: Nodes): boolean {
  if (a.type === 'heading' && b.type === 'heading') return a.depth === b.depth
  if (a.type === 'list' && b.type === 'list') return Boolean(a.ordered) === Boolean(b.ordered)
  if (a.type === 'listItem' && b.type === 'listItem') return a.checked === b.checked
  if (a.type === 'tableRow' && b.type === 'tableRow') return a.children.length === b.children.length
  if (a.type === 'table' && b.type === 'table') return a.children[0]?.children.length === b.children[0]?.children.length
  if (a.type === 'footnoteDefinition' && b.type === 'footnoteDefinition') return a.identifier === b.identifier
  return a.type === b.type && ['paragraph', 'blockquote', 'code'].includes(a.type)
}

function countWords(node: Nodes) {
  const bag = new Map<string, number>()
  const walk = (node: Nodes) => {
    if ('value' in node)
      for (const word of wordsOf(node.value)) if (!isBetween(word)) bag.set(word, (bag.get(word) ?? 0) + 1)
    if ('children' in node) node.children.forEach(walk)
  }
  walk(node)
  return bag
}

/** How much two blocks have in common, from 0 to 1. A list that only grew is still the same list. */
function compareBags(a: Map<string, number>, b: Map<string, number>, mayGrow: boolean) {
  const size = (bag: Map<string, number>) => [...bag.values()].reduce((sum, each) => sum + each, 0)
  const [x, y] = [size(a), size(b)]
  if (!x && !y) return 1
  const both = [...a].reduce((sum, [word, count]) => sum + Math.min(count, b.get(word) ?? 0), 0)
  return both / (mayGrow ? Math.min(x, y) || 1 : (x + y) / 2)
}

/** One block with the changes marked inside it. Both are of the same kind. */
function merge(was: Nodes, now: Nodes): Nodes {
  if (was.type === 'code' && now.type === 'code')
    return { ...now, data: { ...now.data, parts: compareWords(was.value, now.value) } }
  if (!('children' in was && 'children' in now)) return now
  const inside = (children: Nodes[]) => ({ ...now, children }) as Nodes
  if (now.type === 'table') {
    // The first row stays the first, because it has the headings.
    const [[wasHead, ...wasRows], [head, ...rows]] = [(was as Table).children, now.children]
    return inside([merge(wasHead!, head!), ...compareBlocks(wasRows, rows)])
  }
  if (now.type === 'tableRow') return inside(now.children.map((cell, i) => merge(was.children[i]!, cell)))
  return inside(isBox(now) ? compareBlocks(was.children, now.children) : compareInline(was.children, now.children))
}

/** A word or something else in a line, with the links and the formatting it is in. */
interface Piece {
  boxes: { node: Nodes; key: string }[]
  leaf: Nodes
  key: string
}

function piecesOf(nodes: Nodes[], boxes: Piece['boxes'] = []): Piece[] {
  const key = boxes.at(-1)?.key ?? ''
  return nodes.flatMap(node => {
    if (node.type === 'text')
      return wordsOf(node.value).map(value => ({
        boxes,
        leaf: { type: 'text' as const, value },
        key: `${key}${value}`,
      }))
    if (!('children' in node) || !node.children.length) return [{ boxes, leaf: node, key: key + keyOf(node) }]
    return piecesOf(node.children, [...boxes, { node, key: key + keyOf({ ...node, children: [] } as Nodes) }])
  })
}

/** Puts pieces back together, with those from the same link or formatting in one again. */
function together(pieces: Piece[], depth = 0): Nodes[] {
  const result: Nodes[] = []
  for (let i = 0; i < pieces.length; ) {
    const { boxes, leaf } = pieces[i]!
    const box = boxes[depth]
    if (box) {
      const from = i
      while (pieces[i]?.boxes[depth]?.key === box.key) i++
      result.push({ ...box.node, children: together(pieces.slice(from, i), depth + 1) } as Nodes)
      continue
    }
    const before = result.at(-1)
    if (leaf.type === 'text' && before?.type === 'text') before.value += leaf.value
    else result.push({ ...leaf })
    i++
  }
  return result
}

function compareInline(was: Nodes[], now: Nodes[]): Nodes[] {
  const hunks = joined(
    compareLists(piecesOf(was), piecesOf(now), each => each.key),
    ({ leaf }) => leaf.type === 'text' && isBetween(leaf.value),
  )
  return hunks.flatMap(({ same, removed, added }) => [
    ...together(same),
    ...together(removed).map(each => mark(each, 'removed')),
    ...together(added).map(each => mark(each, 'added')),
  ])
}

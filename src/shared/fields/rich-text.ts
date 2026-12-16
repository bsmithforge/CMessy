import type { Nodes, Paragraph, Root } from 'mdast'
import { toString as words } from 'mdast-util-to-string'
import { parseMarkdown, writeMarkdown } from '../text/convert.ts'
import type { Rules } from './rules.ts'
import { unseen } from './text.ts'

/** The words without their formatting, with an empty line between blocks. */
function plainWords(node: Nodes): string {
  if (node.type === 'root' || node.type === 'blockquote') return node.children.map(plainWords).join('\n\n')
  if (node.type === 'list') return node.children.map(plainWords).join('\n')
  if (node.type === 'listItem') return node.children.map(plainWords).join('\n')
  if (node.type === 'table')
    return node.children.map(row => row.children.map(cell => words(cell)).join(' | ')).join('\n')
  // A single line break in Markdown only means a space.
  if (node.type === 'paragraph')
    return node.children.map(each => (each.type === 'break' ? '\n' : words(each).replace(/\n/g, ' '))).join('')
  return 'children' in node || 'value' in node ? words(node) : ''
}

/** Writes plain text as Markdown that reads exactly the same, so that "1. one" doesn't become a list. */
export const fromPlain = (text: string) =>
  text
    .split(/\n{2,}/)
    .map(block => {
      const children: Paragraph['children'] = block
        .split('\n')
        .flatMap((value, i) => [...(i ? [{ type: 'break' as const }] : []), { type: 'text' as const, value }])
      return writeMarkdown({ type: 'paragraph', children }, { bullet: '-', number: '.' }).trim()
    })
    .join('\n\n')

/** Whether there is anything besides plain paragraphs. */
export function hasFormatting(markdown: string) {
  const check = (node: Nodes): boolean =>
    !['root', 'paragraph', 'text', 'break'].includes(node.type) || ('children' in node && node.children.some(check))
  return check(parseMarkdown(markdown))
}

/** Without the empty lines around it. Spaces at the start of the first line can mean something. */
const tidy = (markdown: string) =>
  markdown
    .replace(unseen, '')
    .replace(/^(?:[ \t]*\r?\n)+/, '')
    .trimEnd()

/** Stored as Markdown. What can be edited is decided by the editor. */
export const richText: Rules<string> = {
  expected: 'Markdown with up to 1,000,000 characters',
  check: value => (typeof value === 'string' && value.length <= 1_000_000 ? tidy(value) : undefined),
  toText: value => plainWords(parseMarkdown(value) as Root),
  fromText: fromPlain,
}

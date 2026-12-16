// Where links in formatted text lead.

import type { Nodes } from 'mdast'
import { parseMarkdown } from './convert.ts'

/** Another entry is linked to by its ID, so that the link stays right when its name changes. */
export const linkToEntry = (id: string) => `entry:${id}`
export const linkedEntry = (address: string) =>
  /^entry:([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/.exec(address)?.[1]

/** An address that can be opened, or nothing for one that means nothing here or could run as a script. */
export const safeAddress = (address: string) => (/^(https?:\/\/|mailto:|tel:)\S/i.test(address) ? address : undefined)

/** Every entry that a text links to, in order. */
export function entriesIn(markdown: string): string[] {
  // Reading a long text takes a while, and most link to nothing.
  if (!markdown.includes('entry:')) return []
  const tree = parseMarkdown(markdown)
  const found = new Set<string>()
  const add = (address = '') => {
    const id = linkedEntry(address)
    if (id) found.add(id)
  }
  // An address can also be kept apart from its link. When there are two for the same link, the first counts.
  const apart = new Map<string, string>()
  const walk = (node: Nodes, visit: (node: Nodes) => void) => {
    visit(node)
    if ('children' in node) for (const child of node.children) walk(child, visit)
  }
  walk(tree, node => {
    if (node.type === 'definition' && !apart.has(node.identifier)) apart.set(node.identifier, node.url)
  })
  walk(tree, node => {
    if (node.type === 'link') add(node.url)
    if (node.type === 'linkReference') add(apart.get(node.identifier))
  })
  return [...found]
}

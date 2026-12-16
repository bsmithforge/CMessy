// Shows formatted text for reading. Everything in it becomes an element of ours, so nothing in it can run.

import { Link } from '@tanstack/react-router'
import type { Definition, Nodes, Table } from 'mdast'
import { Fragment, memo, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { Linked } from '../../shared/entries.ts'
import { parseMarkdown } from '../../shared/text/convert.ts'
import { linkedEntry, safeAddress } from '../../shared/text/links.ts'
import { nameImage, nameLocked, nameTag } from './names.ts'

interface Props {
  text: string
  linked?: Linked[]
}

export const Formatted = memo(function Formatted({ text, linked = [] }: Props) {
  const { t } = useTranslation()
  const tree = parseMarkdown(text)
  const addresses = new Map<string, Definition>()
  const find = (node: Nodes) => {
    if (node.type === 'definition' && !addresses.has(node.identifier)) addresses.set(node.identifier, node)
    if ('children' in node) node.children.forEach(find)
  }
  find(tree)

  // biome-ignore lint/suspicious/noArrayIndexKey: nothing here moves
  const all = (nodes: Nodes[]): ReactNode => nodes.map((node, i) => <Fragment key={i}>{show(node)}</Fragment>)
  const words = (node: Nodes): string =>
    'children' in node ? node.children.map(words).join('') : 'value' in node ? node.value : ''

  const link = (address: string | undefined, children: Nodes[]) => {
    const id = linkedEntry(address ?? '')
    if (id && linked.some(each => each.id === id))
      return (
        <Link to="/entries/$id" params={{ id }}>
          {all(children)}
        </Link>
      )
    const href = safeAddress(address ?? '')
    if (!href) return all(children)
    return (
      <a href={href} target="_blank" rel="noreferrer">
        {all(children)}
      </a>
    )
  }

  const show = (node: Nodes): ReactNode => {
    switch (node.type) {
      case 'text':
        return node.value
      case 'break':
        return <br />
      case 'strong':
        return <strong>{all(node.children)}</strong>
      case 'emphasis':
        return <em>{all(node.children)}</em>
      case 'delete':
        return <s>{all(node.children)}</s>
      case 'inlineCode':
        return <code>{node.value}</code>
      case 'link':
        return link(node.url, node.children)
      case 'linkReference':
        return link(addresses.get(node.identifier)?.url, node.children)
      case 'image':
        return <span className="chip">{nameImage(t, node)}</span>
      case 'imageReference':
        return <span className="chip">{nameImage(t, { ...addresses.get(node.identifier), alt: node.alt })}</span>
      case 'footnoteReference':
        return <sup>{node.label ?? node.identifier}</sup>
      case 'paragraph':
        return <p>{inline(node.children)}</p>
      case 'heading': {
        const Heading = `h${node.depth}` as 'h1'
        return <Heading>{inline(node.children)}</Heading>
      }
      case 'blockquote':
        return <blockquote>{all(node.children)}</blockquote>
      case 'list': {
        const List = node.ordered ? 'ol' : 'ul'
        const isLoose = node.spread || node.children.some(each => each.spread)
        const isTasks = node.children.some(each => each.checked != null)
        return (
          <List
            {...(node.ordered && node.start !== 1 ? { start: node.start ?? 1 } : {})}
            {...(isLoose ? { 'data-loose': true } : {})}
            {...(isTasks ? { 'data-type': 'taskList' } : {})}
          >
            {node.children.map((item, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: nothing here moves
              <li key={i}>
                {item.checked == null ? (
                  all(item.children)
                ) : (
                  <>
                    <input type="checkbox" checked={item.checked} disabled aria-label={words(item).slice(0, 100)} />
                    <div>{all(item.children)}</div>
                  </>
                )}
              </li>
            ))}
          </List>
        )
      }
      case 'code':
        return (
          <pre>
            <code>{node.value}</code>
          </pre>
        )
      case 'thematicBreak':
        return <hr />
      case 'table':
        return <div className="tableWrapper">{table(node)}</div>
      case 'html':
        return (
          <div className="locked">
            <p>{nameLocked(t, 'html', node.value)}</p>
            <pre>{node.value}</pre>
          </div>
        )
      case 'footnoteDefinition':
        return (
          <div className="footnote">
            <sup>{node.label ?? node.identifier}</sup>
            <div>{all(node.children)}</div>
          </div>
        )
      default:
        return null
    }
  }

  /** Tags in a sentence come one by one, between the words that they are about. */
  const inline = (nodes: Nodes[]) =>
    nodes.map((node, i) => {
      // biome-ignore lint/suspicious/noArrayIndexKey: nothing here moves
      if (node.type !== 'html') return <Fragment key={i}>{show(node)}</Fragment>
      const name = nameTag(node.value)
      // biome-ignore lint/suspicious/noArrayIndexKey: nothing here moves
      return name === 'br' ? <br key={i} /> : null
    })

  const table = ({ children: [head, ...rows], align }: Table) => {
    const style = (i: number) => (align?.[i] ? { textAlign: align[i] } : {})
    return (
      <table>
        <thead>
          <tr>
            {head?.children.map((cell, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: nothing here moves
              <th key={i} style={style(i)}>
                {inline(cell.children)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: nothing here moves
            <tr key={i}>
              {head?.children.map((_, j) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: nothing here moves
                <td key={j} style={style(j)}>
                  {inline(row.children[j]?.children ?? [])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    )
  }

  return <div className="formatted max-w-prose">{all(tree.children)}</div>
})

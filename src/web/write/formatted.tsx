// Shows formatted text for reading. Everything in it becomes an element of ours, so nothing in it can run.

import { Link } from '@tanstack/react-router'
import type { Definition, Nodes, Table } from 'mdast'
import { Fragment, memo, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { Linked } from '../../shared/entries.ts'
import { parseMarkdown } from '../../shared/text/convert.ts'
import { linkedEntry, linkedFile, safeAddress } from '../../shared/text/links.ts'
import { FileLink, PictureInText } from '../files/in-text.tsx'
import { compareTexts } from '../history/compare.ts'
import { Mark } from '../history/mark.tsx'
import { nameImage, nameLocked, nameTag } from './names.ts'

interface Props {
  text: string
  /** What it said before, to show what was added and taken out since. */
  was?: string | undefined
  linked?: Linked[]
}

export const Formatted = memo(function Formatted({ text, was, linked = [] }: Props) {
  const { t } = useTranslation()
  const tree = was === undefined ? parseMarkdown(text) : compareTexts(was, text)
  const addresses = new Map<string, Definition>()
  const find = (node: Nodes) => {
    const before = node.type === 'definition' && addresses.get(node.identifier)
    if (node.type === 'definition' && (!before || before.data?.how === 'removed')) addresses.set(node.identifier, node)
    if ('children' in node) node.children.forEach(find)
  }
  find(tree)

  const all = (nodes: Nodes[]): ReactNode =>
    // biome-ignore lint/suspicious/noArrayIndexKey: nothing here moves
    nodes.map((node, i) => <Fragment key={i}>{marked(node, show(node))}</Fragment>)
  /** Only between two versions of a text. */
  const marked = ({ data }: Nodes, shown: ReactNode) =>
    data?.how && shown ? <Mark how={data.how}>{shown}</Mark> : shown
  const words = (node: Nodes): string =>
    'children' in node ? node.children.map(words).join('') : 'value' in node ? node.value : ''

  // Nothing to press fits inside something else to press.
  let inLink = false
  const picture = (alt: string | null | undefined, url = '') => {
    const id = linkedFile(url)
    if (!id) return <span className="chip">{nameImage(t, { alt, url })}</span>
    return <PictureInText id={id} alt={alt ?? ''} isStill={inLink} />
  }

  const link = (address: string | undefined, children: Nodes[], isAlone = false): ReactNode => {
    const file = linkedFile(address ?? '')
    if (file)
      return (
        <FileLink id={file} isAlone={isAlone}>
          {insideLink(children)}
        </FileLink>
      )
    const id = linkedEntry(address ?? '')
    if (id && linked.some(each => each.id === id))
      return (
        <Link to="/entries/$id" params={{ id }}>
          {insideLink(children)}
        </Link>
      )
    const href = safeAddress(address ?? '')
    if (!href) return all(children)
    return (
      <a href={href} target="_blank" rel="noreferrer">
        {insideLink(children)}
      </a>
    )
  }
  const insideLink = (children: Nodes[]) => {
    inLink = true
    const shown = all(children)
    inLink = false
    return shown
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
        return picture(node.alt, node.url)
      case 'imageReference':
        return picture(node.alt, addresses.get(node.identifier)?.url)
      case 'footnoteReference':
        return <sup>{node.label ?? node.identifier}</sup>
      case 'paragraph': {
        // Sound and video can be played where they stand by themselves.
        const [only, ...others] = node.children
        if (only?.type === 'link' && !others.length && linkedFile(only.url)) return link(only.url, only.children, true)
        return <p>{inline(node.children)}</p>
      }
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
                  marked(item, all(item.children))
                ) : (
                  <>
                    <input type="checkbox" checked={item.checked} disabled aria-label={words(item).slice(0, 100)} />
                    <div>{marked(item, all(item.children))}</div>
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
            <code>
              {node.data?.parts?.map(({ how, text }, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: nothing here moves
                <Fragment key={i}>{how ? <Mark how={how}>{text}</Mark> : text}</Fragment>
              )) ?? node.value}
            </code>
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
      if (node.type !== 'html') return <Fragment key={i}>{marked(node, show(node))}</Fragment>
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
                  {marked(row, inline(row.children[j]?.children ?? []))}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    )
  }

  return (
    <div data-slot="text" className="formatted max-w-prose">
      {all(tree.children)}
    </div>
  )
})

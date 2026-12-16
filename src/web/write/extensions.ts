// What the editor does on a page, on top of what a text can hold.

import { Extension, type Extensions, type JSONContent, markInputRule } from '@tiptap/core'
import type { LinkOptions } from '@tiptap/extension-link'
import { Placeholder, Selection } from '@tiptap/extensions'
import { Fragment, type MarkType, type Node, Slice } from '@tiptap/pm/model'
import { type EditorState, Plugin, TextSelection } from '@tiptap/pm/state'
import type { EditorView } from '@tiptap/pm/view'
import type { TFunction } from 'i18next'
import { contentOf } from '../../shared/files.ts'
import { openText } from '../../shared/text/blocks.ts'
import { linkedEntry, linkedFile, safeAddress } from '../../shared/text/links.ts'
import { textExtensions } from '../../shared/text/schema.ts'
import { findFile, onFileDeleted } from '../api.ts'
import { roomFor } from '../files/room.ts'
import { filesFrom } from '../files/upload.ts'
import { Places } from './files.ts'
import { nameImage, nameLocked, wordsOfTag } from './names.ts'
import { looksLikeMarkdown, tidyPasted } from './paste.ts'

/** An element for something that can't be edited, only moved or deleted. */
function still(tag: string, className: string, ...children: (string | HTMLElement)[]) {
  const element = document.createElement(tag)
  element.className = className
  element.contentEditable = 'false'
  element.append(...children)
  return element
}

function lockedBlock(t: TFunction, { attrs: { source, reason } }: Node) {
  const name = document.createElement('p')
  name.textContent = nameLocked(t, reason, source)
  const text = document.createElement('pre')
  text.textContent = source
  const block = still('div', 'locked', name, text)
  block.title = t('write.lockedHint')
  return block
}

function lockedPiece(t: TFunction, { attrs: { source, reason } }: Node) {
  const words = reason === 'footnote' ? source.slice(2, -1) : wordsOfTag(source)
  const piece = still(reason === 'footnote' ? 'sup' : 'span', 'chip', words || source)
  piece.title = `${t('write.lockedHint')}\n${source}`
  return piece
}

/** A picture that is here is shown. Others are only named, because showing them would tell their website who reads this. */
function picture(t: TFunction, { attrs: { src, alt } }: Node) {
  const id = linkedFile(String(src ?? ''))
  if (!id) return still('span', 'chip', nameImage(t, { alt, url: src }))
  const image = document.createElement('img')
  image.src = contentOf(id)
  image.alt = alt ?? ''
  image.draggable = false
  Object.assign(image.style, roomFor(findFile(id) ?? {}, '36rem'))
  const box = still('span', 'picture', image)
  image.addEventListener('error', () => {
    const words = image.alt ? t('files.goneNamed', { name: image.alt }) : t('files.gone')
    box.replaceChildren(still('span', 'chip', words))
  })
  return box
}

/** Typing *words* or **words**. Not for "2 * 3 * 4", where the signs mean something else. */
const typed = (sign: string) => {
  const [one, all] = [`\\${sign[0]}`, sign.replace(/./g, '\\$&')]
  return new RegExp(`(?:^|\\s)(${all}(?![\\s${one}])([^${one}]*[^\\s${one}])${all})$`)
}
const signs: Record<string, string[]> = { bold: ['**', '__'], italic: ['*', '_'], strike: ['~~'] }

/** Only says what can be linked to. What can be opened is decided where the link is shown. */
const isAllowedUri: LinkOptions['isAllowedUri'] = (address, { defaultValidate }) =>
  Boolean(linkedEntry(address) ?? linkedFile(address)) || defaultValidate(address)

/** The shared extensions, with how each part looks and behaves here. */
const onPage = (t: TFunction): Extensions =>
  textExtensions.map(each => {
    switch (each.name) {
      case 'starterKit':
        return each.extend({
          addExtensions() {
            return (this.parent?.() ?? []).map(part => {
              const own = part.type === 'mark' ? signs[part.name] : undefined
              if (!own) return part
              return part.extend({
                addInputRules() {
                  return own.map(sign => markInputRule({ find: typed(sign), type: this.type as unknown as MarkType }))
                },
              })
            })
          },
        })
      case 'locked':
        return each.extend({
          addNodeView:
            () =>
            ({ node }: { node: Node }) => ({ dom: lockedBlock(t, node) }),
        })
      case 'piece':
        return each.extend({
          addNodeView:
            () =>
            ({ node }: { node: Node }) => ({ dom: lockedPiece(t, node) }),
        })
      case 'image':
        return each.extend({
          addNodeView:
            () =>
            ({ node }: { node: Node }) => {
              const dom = picture(t, node)
              const own = linkedFile(String(node.attrs.src ?? ''))
              const destroy = onFileDeleted(id => {
                if (id === own) dom.querySelector('img')?.dispatchEvent(new Event('error'))
              })
              return {
                dom,
                destroy,
                // Only saying something else about it doesn't load it again.
                update(next: Node) {
                  const image = dom.querySelector('img')
                  if (next.type !== node.type || next.attrs.src !== node.attrs.src || !image) return false
                  image.alt = next.attrs.alt ?? ''
                  return true
                },
              }
            },
        })
      case 'link':
        return each.configure({ isAllowedUri }).extend({
          addAttributes: () => ({
            href: {
              default: null,
              parseHTML: (element: HTMLElement) => element.dataset.address ?? element.getAttribute('href'),
            },
            title: { default: null },
          }),
          parseHTML: () => [{ tag: 'a[href]' }, { tag: 'a[data-address]' }],
          renderHTML: ({ HTMLAttributes: { href, title } }: { HTMLAttributes: Record<string, string> }) => {
            const [entry, file] = [linkedEntry(href ?? ''), linkedFile(href ?? '')]
            const address = entry ? `/entries/${entry}` : file ? contentOf(file) : safeAddress(href ?? '')
            return [
              'a',
              { 'data-address': href, ...(address ? { href: address } : {}), ...(title ? { title } : {}) },
              0,
            ]
          },
        })
      case 'table':
        return each.configure({ renderWrapper: true })
      case 'taskItem':
        return each.configure({
          nested: true,
          a11y: { checkboxLabel: (node: Node) => node.firstChild?.textContent || t('write.emptyItem') },
        })
      default:
        return each
    }
  })

/** Puts right what the saved text couldn't hold, so that opening it again never shows something else. */
function tidy(state: EditorState) {
  const { tr, schema } = state
  state.doc.descendants((node, pos, parent) => {
    const isBreak = node.type.name === 'hardBreak'
    if (isBreak && (parent?.type.name === 'heading' || parent?.type.name === 'paragraph')) {
      const $pos = state.doc.resolve(pos)
      const isCell = /^table(Cell|Header)$/.test($pos.node(-1)?.type.name ?? '')
      const at = tr.mapping.map(pos)
      if (isCell || parent.type.name === 'heading') tr.replaceWith(at, at + 1, schema.text(' '))
    }
    if (node.type.name !== 'table') return
    // Only the first row has headings, and every cell is one column wide and one row high.
    node.forEach((row, rowAt, i) => {
      row.forEach((cell, cellAt) => {
        const type = schema.nodes[i ? 'tableCell' : 'tableHeader']!
        const { colspan, rowspan } = cell.attrs
        if (cell.type === type && colspan === 1 && rowspan === 1) return
        const at = tr.mapping.map(pos + 1 + rowAt + 1 + cellAt)
        tr.setNodeMarkup(at, type, { ...cell.attrs, colspan: 1, rowspan: 1 })
      })
    })
  })
  return tr.docChanged ? tr : null
}

const inCell = ({ selection: { $from } }: EditorState) =>
  $from.depth > 1 && /^table(Cell|Header)$/.test($from.node(-1).type.name)

/** Everything as one line, because a cell can't hold more. */
function oneLine({ content }: Slice, state: EditorState) {
  const parts: Node[] = []
  content.descendants(node => {
    if (node.type.name === 'hardBreak') parts.push(state.schema.text(' '))
    else if (node.isInline) parts.push(node)
    else if (parts.length && node.isTextblock) parts.push(state.schema.text(' '))
    return !node.isInline
  })
  return Fragment.from(parts)
}

/** Text without formatting. An empty line starts a paragraph, and others stay as they are. */
function fromLines(text: string, { schema }: EditorState) {
  const paragraphs = text.split(/\n[ \t]*\n\s*/).map(block => {
    const inline = block
      .split('\n')
      .flatMap((line, i) => [...(i ? [schema.nodes.hardBreak!.create()] : []), ...(line ? [schema.text(line)] : [])])
    return schema.nodes.paragraph!.create(null, inline)
  })
  return Slice.maxOpen(Fragment.from(paragraphs), false)
}

function fromMarkdown(text: string, { schema }: EditorState) {
  // These blocks come from what was pasted, not from the text they end up in.
  const own = (node: JSONContent): JSONContent => ({ ...node, attrs: { ...node.attrs, block: null } })
  const nodes = (openText(text).doc.content ?? []).map(each => schema.nodeFromJSON(own(each)))
  return Slice.maxOpen(Fragment.from(nodes), false)
}

interface PasteOptions {
  /** How many pictures had to be left out. */
  onPictures: (count: number) => void
  onFiles: (files: File[], at?: number) => void
}

const Paste = Extension.create<PasteOptions>({
  name: 'pasting',
  priority: 1000,
  addProseMirrorPlugins() {
    const { onPictures, onFiles } = this.options
    /** Copied words can come with a picture of how they looked. Then the words are what was meant. */
    const files = (data: DataTransfer | null) => {
      const found = filesFrom(data)
      const html = found.length && data?.getData('text/html')
      const { body } = new DOMParser().parseFromString(html || '', 'text/html')
      return body.textContent.trim() || (!html && data?.getData('text/plain')) ? [] : found
    }
    return [
      new Plugin({
        appendTransaction: (changes, _, state) => (changes.some(each => each.docChanged) ? tidy(state) : null),
        props: {
          transformPastedHTML: html => {
            const tidied = tidyPasted(html)
            onPictures(tidied.pictures)
            return tidied.html
          },
          clipboardTextParser: (given, _, isPlain, { state }) => {
            const text = given.replace(/\r\n?/g, '\n')
            onPictures(0)
            return !isPlain && looksLikeMarkdown(text) ? fromMarkdown(text, state) : fromLines(text, state)
          },
          handlePaste: (view, event, slice) => {
            const found = files(event.clipboardData)
            if (found.length) {
              onPictures(0)
              onFiles(found)
              return true
            }
            if (!inCell(view.state)) return false
            if (slice.content.firstChild?.type.name.startsWith('table')) return false
            const line = new Slice(oneLine(slice, view.state), 0, 0)
            view.dispatch(view.state.tr.replaceSelection(line).scrollIntoView())
            return true
          },
          handleDrop: (view, event) => {
            // Something from this text that is only moved.
            const found = view.dragging ? [] : files(event.dataTransfer)
            if (!found.length) return false
            event.preventDefault()
            onPictures(0)
            onFiles(found, view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos)
            return true
          },
        },
      }),
    ]
  },
})

/** Moves an item within its list, or else the whole block that the cursor is in. */
export function move({ state, dispatch }: EditorView, by: -1 | 1, at?: number): boolean {
  const { doc, selection, tr } = state
  const $from = at === undefined ? selection.$from : doc.resolve(at)
  const depths = at === undefined ? Array.from({ length: $from.depth }, (_, i) => $from.depth - i) : [1]
  for (const depth of depths) {
    const parent = $from.node(depth - 1)
    const index = $from.index(depth - 1)
    const isMovable = depth === 1 || /Item$/.test(parent.child(index).type.name)
    const other = parent.maybeChild(index + by)
    // The editor keeps an empty line at the end, which isn't a place to go to.
    const isEnd = depth === 1 && index + by === parent.childCount - 1 && other?.isTextblock && !other.content.size
    if (!isMovable || !other || isEnd) continue
    const node = parent.child(index)
    const start = $from.posAtIndex(index, depth - 1)
    // Moving the other one out of the way leaves the cursor where it is.
    if (by < 0) tr.delete(start - other.nodeSize, start).insert(start - other.nodeSize + node.nodeSize, other)
    else tr.delete(start + node.nodeSize, start + node.nodeSize + other.nodeSize).insert(start, other)
    dispatch(tr.scrollIntoView())
    return true
  }
  return false
}

const Keys = Extension.create({
  name: 'keys',
  priority: 1000,
  addKeyboardShortcuts() {
    const down = () => {
      const { editor } = this
      if (!inCell(editor.state)) return false
      const { $from } = editor.state.selection
      // To the same column of the next row, which is added after the last one.
      const [column, row] = [$from.index(-2), $from.index(-3)]
      if (row === $from.node(-3).childCount - 1) editor.commands.addRowAfter()
      const table = editor.state.doc.resolve(editor.state.selection.$from.before(-2))
      let at = table.posAtIndex(row + 1) + 1
      const next = table.parent.child(row + 1)
      for (let i = 0; i < Math.min(column, next.childCount - 1); i++) at += next.child(i).nodeSize
      const { tr, doc } = editor.state
      editor.view.dispatch(tr.setSelection(TextSelection.near(doc.resolve(at + 2))).scrollIntoView())
      return true
    }
    return {
      Enter: down,
      'Shift-Enter': () => down() || (this.editor.isActive('heading') && this.editor.commands.splitBlock()),
      'Alt-Shift-ArrowUp': () => move(this.editor.view, -1),
      'Alt-Shift-ArrowDown': () => move(this.editor.view, 1),
    }
  },
})

export const extensionsFor = (t: TFunction, placeholder: string, options: PasteOptions): Extensions => [
  ...onPage(t),
  Placeholder.configure({ placeholder }),
  Selection,
  Paste.configure(options),
  Places,
  Keys,
]

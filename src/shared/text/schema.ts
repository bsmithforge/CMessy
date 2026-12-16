// The formatting an entry's text can have. Only what Markdown can hold is allowed,
// so anything written in the editor can be saved and reopened unchanged.

import { Extension, type Extensions, getSchema, Node } from '@tiptap/core'
import { Code } from '@tiptap/extension-code'
import { Image } from '@tiptap/extension-image'
import { Link } from '@tiptap/extension-link'
import { TaskItem, TaskList } from '@tiptap/extension-list'
import { Table, TableCell, TableHeader, TableRow } from '@tiptap/extension-table'
import StarterKit from '@tiptap/starter-kit'

const lockedAttributes = () => ({
  source: { default: '', parseHTML: (element: HTMLElement) => element.textContent },
  reason: { default: '', parseHTML: (element: HTMLElement) => element.dataset.locked },
})

/** A block that the editor can't reproduce. It is shown as it is and saved back untouched. */
export const Locked = Node.create({
  name: 'locked',
  atom: true,
  addAttributes: lockedAttributes,
  parseHTML: () => [{ tag: 'pre[data-locked]', priority: 100 }],
  renderHTML: ({ node }) => ['pre', { 'data-locked': node.attrs.reason }, node.attrs.source],
})

/** The same for something inside a sentence, such as HTML or the marker of a footnote. */
export const Piece = Node.create({
  name: 'piece',
  group: 'inline',
  inline: true,
  atom: true,
  addAttributes: lockedAttributes,
  parseHTML: () => [{ tag: 'code[data-locked]', priority: 100 }],
  renderHTML: ({ node }) => ['code', { 'data-locked': node.attrs.reason }, node.attrs.source],
})

/** Locked blocks only go between others. Inside a list or a quote they would be read differently. */
const Document = Node.create({ name: 'doc', topNode: true, content: '(block | locked)+' })

/** Remembers which block of the saved text each part of the document came from. */
const BlockOrigin = Extension.create({
  name: 'blockOrigin',
  addGlobalAttributes: () => [
    {
      types: [
        'paragraph',
        'heading',
        'bulletList',
        'orderedList',
        'taskList',
        'blockquote',
        'codeBlock',
        'horizontalRule',
        'table',
        'locked',
      ],
      attributes: { block: { default: null, rendered: false } },
    },
    {
      // A loose list has space between its items.
      types: ['bulletList', 'orderedList', 'taskList'],
      attributes: { loose: { default: false, rendered: false } },
    },
  ],
})

export const textExtensions: Extensions = [
  Document,
  StarterKit.configure({ document: false, underline: false, code: false, link: false }),
  // Typing after a link isn't part of it.
  Link.extend({ inclusive: false }).configure({ openOnClick: false }),
  // Lets code sit inside links and bold text, which Markdown allows.
  Code.extend({ excludes: '' }),
  Image.configure({ inline: true }),
  TaskList,
  TaskItem.configure({ nested: true }),
  Table,
  TableRow,
  // Markdown tables hold one line of text in each cell.
  TableHeader.extend({ content: 'paragraph' }),
  TableCell.extend({ content: 'paragraph' }),
  Locked,
  Piece,
  BlockOrigin,
]

export const textSchema = getSchema(textExtensions)

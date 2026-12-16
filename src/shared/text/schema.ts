// The formatting an entry's text can have. Only what Markdown can hold is allowed,
// so anything written in the editor can be saved and reopened unchanged.

import { Extension, type Extensions, getSchema, Node } from '@tiptap/core'
import { Code } from '@tiptap/extension-code'
import { Image } from '@tiptap/extension-image'
import { TaskItem, TaskList } from '@tiptap/extension-list'
import { Table, TableCell, TableHeader, TableRow } from '@tiptap/extension-table'
import StarterKit from '@tiptap/starter-kit'

/** Content the editor can't reproduce. It is shown as it is and saved back untouched. */
export const Locked = Node.create({
  name: 'locked',
  group: 'block',
  atom: true,
  addAttributes: () => ({
    source: { default: '' },
    reason: { default: '' },
  }),
  parseHTML: () => [{ tag: 'pre[data-locked]' }],
  renderHTML: ({ node }) => ['pre', { 'data-locked': node.attrs.reason }, node.attrs.source],
})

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
  StarterKit.configure({ underline: false, code: false, link: { openOnClick: false } }),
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
  BlockOrigin,
]

export const textSchema = getSchema(textExtensions)

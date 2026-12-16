// The kinds of blocks someone can choose from, in the toolbar and in the "/" menu.

import type { Editor } from '@tiptap/core'
import {
  CodeIcon,
  Heading1Icon,
  Heading2Icon,
  Heading3Icon,
  ListChecksIcon,
  ListIcon,
  ListOrderedIcon,
  type LucideIcon,
  MinusIcon,
  PilcrowIcon,
  TableIcon,
  TextQuoteIcon,
} from 'lucide-react'

interface Block {
  icon: LucideIcon
  run: (editor: Editor) => void
  /** Missing for those that are only added. */
  isActive?: (editor: Editor) => boolean
}

const heading = (icon: LucideIcon, level: 1 | 2 | 3): Block => ({
  icon,
  run: editor => editor.chain().focus().setHeading({ level }).run(),
  isActive: editor => editor.isActive('heading', { level }),
})

export const blocks = {
  text: {
    icon: PilcrowIcon,
    run: editor => editor.chain().focus().clearNodes().run(),
    isActive: editor => editor.state.selection.$from.depth === 1 && editor.isActive('paragraph'),
  },
  heading1: heading(Heading1Icon, 1),
  heading2: heading(Heading2Icon, 2),
  heading3: heading(Heading3Icon, 3),
  bullets: {
    icon: ListIcon,
    run: editor => editor.chain().focus().toggleBulletList().run(),
    isActive: editor => editor.isActive('bulletList'),
  },
  numbers: {
    icon: ListOrderedIcon,
    run: editor => editor.chain().focus().toggleOrderedList().run(),
    isActive: editor => editor.isActive('orderedList'),
  },
  checks: {
    icon: ListChecksIcon,
    run: editor => editor.chain().focus().toggleTaskList().run(),
    isActive: editor => editor.isActive('taskList'),
  },
  quote: {
    icon: TextQuoteIcon,
    run: editor => editor.chain().focus().toggleBlockquote().run(),
    isActive: editor => editor.isActive('blockquote'),
  },
  code: {
    icon: CodeIcon,
    run: editor => editor.chain().focus().toggleCodeBlock().run(),
    isActive: editor => editor.isActive('codeBlock'),
  },
  table: {
    icon: TableIcon,
    run: editor => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
  },
  divider: { icon: MinusIcon, run: editor => editor.chain().focus().setHorizontalRule().run() },
} satisfies Record<string, Block>

export type BlockName = keyof typeof blocks
export const blockNames = Object.keys(blocks) as BlockName[]
export const isActive = (editor: Editor, name: BlockName) => {
  const block: Block = blocks[name]
  return block.isActive?.(editor) ?? false
}

/** What an ordinary block can become. Lists have buttons of their own. */
export const styles = ['text', 'heading1', 'heading2', 'heading3', 'quote', 'code'] as const

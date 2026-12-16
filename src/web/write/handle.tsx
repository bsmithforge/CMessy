// The grip beside a block, for dragging it elsewhere. Its menu does the same without dragging.

import type { Editor } from '@tiptap/core'
import { NodeSelection, TextSelection } from '@tiptap/pm/state'
import { ArrowDownIcon, ArrowUpIcon, GripVerticalIcon, Trash2Icon } from 'lucide-react'
import { type DragEvent, type RefObject, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../parts/button.tsx'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem } from '../parts/dropdown-menu.tsx'
import { move } from './extensions.ts'

/** Where the block at some height starts. */
function blockAt({ view, state }: Editor, y: number): number | undefined {
  const box = view.dom.getBoundingClientRect()
  const found = view.posAtCoords({ left: box.left + box.width / 2, top: y })
  if (!found) return undefined
  const $pos = state.doc.resolve(found.inside < 0 ? found.pos : found.inside)
  return $pos.depth ? $pos.before(1) : state.doc.nodeAt($pos.pos) ? $pos.pos : undefined
}

export function Handle({ editor, box }: { editor: Editor; box: RefObject<HTMLDivElement | null> }) {
  const { t } = useTranslation()
  const [over, setOver] = useState<number>()
  /** The block that the menu was opened for. Moving on to the menu leaves the text, but not this block. */
  const [opened, setOpened] = useState<number>()
  const open = opened !== undefined
  const grip = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const element = box.current!
    const find = ({ pointerType, clientY }: PointerEvent) => {
      if (pointerType === 'mouse' && !editor.view.dragging) setOver(blockAt(editor, clientY))
    }
    const leave = () => setOver(undefined)
    element.addEventListener('pointermove', find)
    element.addEventListener('pointerleave', leave)
    return () => {
      element.removeEventListener('pointermove', find)
      element.removeEventListener('pointerleave', leave)
    }
  }, [editor, box])

  // Without a mouse, the block with the cursor in it.
  const { doc, selection } = editor.state
  const { $from } = selection
  const chosen = opened ?? over
  const at = chosen !== undefined && chosen < doc.content.size ? chosen : $from.depth ? $from.before(1) : $from.pos
  const dom = editor.view.nodeDOM(at)
  const isEmpty = doc.childCount === 1 && !doc.firstChild?.content.size
  if (!(dom instanceof HTMLElement) || isEmpty) return null
  const line = Number.parseFloat(getComputedStyle(dom).lineHeight) || 24
  const top = dom.getBoundingClientRect().top - box.current!.getBoundingClientRect().top + (line - 24) / 2

  const drag = (event: DragEvent) => {
    const { view } = editor
    const node = NodeSelection.create(view.state.doc, at)
    view.dispatch(view.state.tr.setSelection(node))
    const slice = node.content()
    const { dom: copy, text } = view.serializeForClipboard(slice)
    event.dataTransfer.clearData()
    event.dataTransfer.setData('text/html', copy.innerHTML)
    event.dataTransfer.setData('text/plain', text)
    event.dataTransfer.effectAllowed = 'copyMove'
    event.dataTransfer.setDragImage(dom, 0, 0)
    // What is dropped is this very block, not a copy that was read back from HTML.
    view.dragging = { slice, move: true, node } as typeof view.dragging
  }
  const dragEnd = () => {
    const { view } = editor
    const { selection, tr } = view.state
    // Otherwise the next letter would replace the whole block.
    if (selection instanceof NodeSelection && selection.node.isTextblock)
      view.dispatch(tr.setSelection(TextSelection.create(tr.doc, selection.to - 1)))
    view.dragging = null
  }
  const remove = () => {
    const { state, view } = editor
    const { nodeSize } = state.doc.nodeAt(at)!
    const tr = state.tr.delete(at, at + nodeSize)
    view.dispatch(tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(at, tr.doc.content.size)))))
  }

  return (
    <>
      <Button
        ref={grip}
        variant="ghost"
        size="icon-xs"
        draggable
        tabIndex={-1}
        className="absolute start-0.5 w-5 cursor-grab text-muted-foreground opacity-60 hover:opacity-100"
        style={{ top }}
        aria-label={t('write.block')}
        title={t('write.blockHint')}
        aria-haspopup="menu"
        aria-expanded={open}
        onDragStart={drag}
        onDragEnd={dragEnd}
        onClick={() => setOpened(at)}
      >
        <GripVerticalIcon />
      </Button>
      <DropdownMenu open={open} onOpenChange={open => setOpened(open ? at : undefined)}>
        <DropdownMenuContent anchor={grip} finalFocus={() => editor.view.dom} className="w-44">
          <DropdownMenuItem onClick={() => move(editor.view, -1, at)}>
            <ArrowUpIcon /> {t('write.moveUp')}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => move(editor.view, 1, at)}>
            <ArrowDownIcon /> {t('write.moveDown')}
          </DropdownMenuItem>
          <DropdownMenuItem variant="destructive" onClick={remove}>
            <Trash2Icon /> {t('write.delete')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  )
}

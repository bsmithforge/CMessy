// A list that can be put in another order by dragging, or with the arrow keys.

import { cn } from 'cn'
import { GripVerticalIcon } from 'lucide-react'
import { type KeyboardEvent, type PointerEvent, type ReactNode, useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

interface Drag {
  id: string
  from: number
  to: number
  /** How far the pointer has gone, including any scrolling. */
  moved: number
  /** The space the dragged item leaves behind. */
  height: number
}

export function Reorder<Item extends { id: string }>({
  items,
  nameOf,
  onMove,
  children,
  className,
  disabled = false,
}: {
  items: Item[]
  nameOf: (item: Item) => string
  onMove: (from: number, to: number) => void
  /** Draws one item. The handle has to be somewhere in it. */
  children: (item: Item, handle: ReactNode) => ReactNode
  className?: string
  disabled?: boolean
}) {
  const { t } = useTranslation()
  const hint = useId()
  const list = useRef<HTMLUListElement>(null)
  const [drag, setDrag] = useState<Drag>()
  const [said, setSaid] = useState('')
  const stop = useRef(() => {})
  useEffect(() => () => stop.current(), [])

  const move = (from: number, to: number) => {
    if (to < 0 || to >= items.length || to === from) return
    onMove(from, to)
    setSaid(t('reorder.moved', { name: nameOf(items[from]!), place: to + 1, count: items.length }))
  }

  const withKeys = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const by = { ArrowUp: -1, ArrowDown: 1 }[event.key]
    if (!by) return
    event.preventDefault()
    move(index, index + by)
    // Moving it in the page can take the focus away.
    const { currentTarget } = event
    requestAnimationFrame(() => currentTarget.isConnected && currentTarget.focus())
  }

  const withPointer = (event: PointerEvent<HTMLButtonElement>, item: Item, from: number) => {
    if (event.button !== 0 || disabled) return
    const boxes = [...list.current!.children].map(each => each.getBoundingClientRect())
    const own = boxes[from]!
    const gap = boxes.length > 1 ? boxes[1]!.top - boxes[0]!.bottom : 0
    const start = event.clientY + scrollY
    let pointer = event.clientY
    let now: Drag = { id: item.id, from, to: from, moved: 0, height: own.height + gap }
    let frame = 0

    const update = () => {
      // Near an edge of the window, the page scrolls along.
      const edge = 60
      if (pointer < edge) scrollBy(0, -8)
      else if (pointer > innerHeight - edge) scrollBy(0, 8)
      const moved = pointer + scrollY - start
      // It takes the place of the furthest item whose middle it has passed.
      const top = own.top + moved
      const bottom = own.bottom + moved
      let to = from
      boxes.forEach((box, i) => {
        const middle = (box.top + box.bottom) / 2
        if (i < from && top < middle) to = Math.min(to, i)
        if (i > from && bottom > middle) to = Math.max(to, i)
      })
      now = { ...now, moved, to }
      setDrag(now)
      frame = requestAnimationFrame(update)
    }
    const follow = (event: globalThis.PointerEvent) => {
      pointer = event.clientY
    }
    const end = () => {
      stop.current()
      move(from, now.to)
    }
    const cancel = (event: Event) => {
      if (event.type === 'pointercancel' || (event as globalThis.KeyboardEvent).key === 'Escape') stop.current()
    }
    stop.current = () => {
      cancelAnimationFrame(frame)
      removeEventListener('pointermove', follow)
      removeEventListener('pointerup', end)
      removeEventListener('pointercancel', cancel)
      removeEventListener('keydown', cancel)
      stop.current = () => {}
      setDrag(undefined)
    }
    addEventListener('pointermove', follow)
    addEventListener('pointerup', end)
    addEventListener('pointercancel', cancel)
    addEventListener('keydown', cancel)
    update()
  }

  /** Where an item is drawn while another is dragged past it. */
  const offset = (index: number) => {
    if (!drag) return 0
    const { from, to, moved, height } = drag
    if (index === from) return moved
    if (index > from && index <= to) return -height
    if (index < from && index >= to) return height
    return 0
  }

  return (
    <>
      <ul ref={list} className={className}>
        {items.map((item, index) => (
          <li
            key={item.id}
            style={drag && { transform: `translateY(${offset(index)}px)` }}
            className={cn(
              drag && (drag.id === item.id ? 'relative z-10 rounded-xl shadow-lg' : 'transition-transform'),
            )}
          >
            {children(
              item,
              <button
                type="button"
                disabled={disabled}
                aria-label={t('reorder.move', { name: nameOf(item) })}
                aria-describedby={hint}
                className="flex h-8 w-6 shrink-0 cursor-grab! touch-none items-center justify-center rounded-md text-muted-foreground outline-none select-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 active:cursor-grabbing!"
                onKeyDown={event => withKeys(event, index)}
                onPointerDown={event => withPointer(event, item, index)}
              >
                <GripVerticalIcon className="size-4" />
              </button>,
            )}
          </li>
        ))}
      </ul>
      <p id={hint} hidden>
        {t('reorder.hint')}
      </p>
      <p role="status" className="sr-only">
        {said}
      </p>
    </>
  )
}

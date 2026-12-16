// The menu that opens when someone types "/" at the start of a word.

import { Popover } from '@base-ui/react/popover'
import type { Editor, EditorEvents } from '@tiptap/core'
import { LinkIcon } from 'lucide-react'
import { type RefObject, useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { plain } from '../../shared/keys.ts'
import { blockNames, blocks } from './blocks.ts'
import { placeOf } from './link-box.tsx'
import { BlockLabel, FileLabel } from './toolbar.tsx'

/** Handles a key before the editor does. Says whether it did something. */
export type OnKey = RefObject<((event: KeyboardEvent) => boolean) | undefined>

function slashAt({ state }: Editor) {
  const { $from, empty } = state.selection
  if (!empty || !$from.parent.isTextblock || $from.parent.type.spec.code) return undefined
  const before = $from.parent.textBetween(0, $from.parentOffset, undefined, '￼')
  const [, text] = /(?:^|\s)\/((?:\S.{0,20})?)$/.exec(before) ?? []
  return text === undefined ? undefined : { from: $from.pos - text.length - 1, to: $from.pos, text }
}

interface Props {
  editor: Editor
  onKey: OnKey
  onLink: () => void
  onFile: (() => void) | undefined
}

export function Slash({ editor, onKey, onLink, onFile }: Props) {
  const { t } = useTranslation()
  const id = useId()
  const [found, setFound] = useState<{ from: number; to: number; text: string }>()
  const [chosen, setChosen] = useState(0)
  /** The "/" that someone closed the menu for. */
  const closed = useRef<number>(undefined)
  const list = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const look = ({ transaction }: EditorEvents['transaction']) => {
      // Only while typing, not when the cursor comes past an old one.
      const now = transaction.docChanged && transaction.getMeta('addToHistory') !== false ? slashAt(editor) : undefined
      if (!transaction.docChanged && !transaction.selectionSet) return
      if (now?.from !== closed.current) closed.current = undefined
      setFound(now && closed.current === undefined ? now : undefined)
      setChosen(0)
    }
    const close = () => setFound(undefined)
    editor.on('transaction', look)
    editor.on('blur', close)
    return () => {
      editor.off('transaction', look)
      editor.off('blur', close)
    }
  }, [editor])

  const inTable = editor.isActive('table')
  const search = plain(found?.text ?? '')
  const options = [
    ...blockNames
      .filter(() => !inTable)
      .map(name => ({
        name,
        // Also by other words for the same, such as "todo" for a checklist.
        words: `${t(`write.blocks.${name}`)} ${t(`write.also.${name}`)}`,
        label: <BlockLabel name={name} />,
        run: () => blocks[name].run(editor),
      })),
    {
      name: 'link',
      words: `${t('write.linkHere')} ${t('write.also.link')}`,
      label: (
        <>
          <LinkIcon className="text-muted-foreground" />
          {t('write.linkHere')}
        </>
      ),
      run: onLink,
    },
    ...(onFile
      ? [{ name: 'file', words: `${t('write.file')} ${t('write.also.file')}`, label: <FileLabel />, run: onFile }]
      : []),
  ].filter(each => search.split(/\s+/).every(word => plain(each.words).includes(word)))
  const isOpen = Boolean(found && options.length)

  const pick = (option: (typeof options)[number]) => {
    editor.chain().focus().deleteRange(found!).run()
    setFound(undefined)
    option.run()
  }

  useEffect(() => {
    onKey.current = event => {
      if (!isOpen || event.isComposing) return false
      const by = { ArrowDown: 1, ArrowUp: -1 }[event.key]
      if (by) setChosen((chosen + by + options.length) % options.length)
      else if (event.key === 'Enter' || event.key === 'Tab') pick(options[chosen]!)
      else if (event.key === 'Escape') {
        closed.current = found!.from
        setFound(undefined)
      } else return false
      return true
    }
    // Says to a screen reader what is chosen, while the text keeps the focus.
    const { dom } = editor.view
    if (isOpen) {
      dom.setAttribute('aria-controls', id)
      dom.setAttribute('aria-activedescendant', `${id}-${chosen}`)
    } else {
      dom.removeAttribute('aria-controls')
      dom.removeAttribute('aria-activedescendant')
    }
    list.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' })
  })

  if (!found || !isOpen) return null
  return (
    <Popover.Root open>
      <Popover.Portal>
        <Popover.Positioner anchor={placeOf(editor, found.from)} sideOffset={6} align="start" className="z-50">
          <Popover.Popup
            ref={list}
            initialFocus={false}
            finalFocus={false}
            id={id}
            role="listbox"
            aria-label={t('write.add')}
            className="max-h-[min(20rem,var(--available-height))] w-56 overflow-y-auto rounded-lg bg-popover p-1 text-sm text-popover-foreground shadow-md ring-1 ring-foreground/10 outline-none"
            onMouseDown={event => event.preventDefault()}
          >
            {options.map((option, i) => (
              // biome-ignore lint/a11y/useKeyWithClickEvents: the keys are handled in the text
              // biome-ignore lint/a11y/useFocusableInteractive: the text keeps the focus
              <div
                key={option.name}
                id={`${id}-${i}`}
                role="option"
                aria-selected={i === chosen}
                className="flex cursor-default items-center gap-2 rounded-md px-2 py-1.5 aria-selected:bg-accent [&_svg]:size-4 [&_svg]:shrink-0"
                onPointerMove={() => setChosen(i)}
                onClick={() => pick(option)}
              >
                {option.label}
              </div>
            ))}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  )
}

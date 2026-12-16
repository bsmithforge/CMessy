// Saying what a picture in the text shows, for people who can't see it.

import { Popover } from '@base-ui/react/popover'
import type { Editor } from '@tiptap/core'
import { NodeSelection } from '@tiptap/pm/state'
import { useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { contentOf, mostOfFile } from '../../shared/files.ts'
import { changeFile } from '../files/describe.tsx'
import { Button } from '../parts/button.tsx'
import { FieldLabel } from '../parts/field.tsx'
import { Input } from '../parts/input.tsx'
import { describePicture, isUndescribed } from './files.ts'
import { placeOf, popup, useNear, useTabInto } from './link-box.tsx'

function Words({ value, onSave, onClose }: { value: string; onSave: (words: string) => void; onClose: () => void }) {
  const { t } = useTranslation()
  const id = useId()
  const [typed, setTyped] = useState(value)
  const save = () => typed.trim() !== value && onSave(typed.trim())
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1.5">
      <FieldLabel htmlFor={id} className="text-sm font-normal text-muted-foreground">
        {t('files.describe.picture')}
      </FieldLabel>
      <Input
        id={id}
        autoComplete="off"
        maxLength={mostOfFile.description}
        value={typed}
        onChange={({ target }) => setTyped(target.value)}
        onBlur={save}
        onKeyDown={event => {
          if (!['Enter', 'Escape'].includes(event.key) || event.nativeEvent.isComposing) return
          event.preventDefault()
          event.stopPropagation()
          save()
          onClose()
        }}
      />
    </div>
  )
}

/** Asks about pictures that were just added, without getting in the way of writing. */
export function Undescribed({ editor, ids, onSkip }: { editor: Editor; ids: string[]; onSkip: (id: string) => void }) {
  const { t } = useTranslation()
  const left = ids.filter(each => isUndescribed(editor, each))
  return left.map(id => (
    <div key={id} className="flex items-end gap-3 border-t p-2.5">
      <img src={contentOf(id)} alt="" className="size-14 shrink-0 rounded-md object-cover" />
      <Words
        value=""
        onSave={words => {
          describePicture(editor, id, words)
          // Whoever uses it elsewhere starts with the same words. The text has them in any case.
          changeFile(id, { description: words }).catch(() => {})
        }}
        onClose={() => editor.commands.focus()}
      />
      <Button
        variant="ghost"
        size="sm"
        onClick={() => {
          editor.commands.focus()
          onSkip(id)
        }}
      >
        {t('files.later')}
      </Button>
    </div>
  ))
}

/** The same for a picture that someone selects. */
export function PictureInfo({ editor }: { editor: Editor }) {
  const { t } = useTranslation()
  const box = useRef<HTMLDivElement>(null)
  const [isNear, leave] = useNear(editor, box)
  const { selection } = editor.state
  const node = selection instanceof NodeSelection && selection.node.type.name === 'image' ? selection.node : undefined
  // Nothing else can be done with a picture by pressing Tab.
  const onKeyDown = useTabInto(editor, box, Boolean(node) && isNear, true)
  if (!node) return null
  const { from } = selection
  return (
    <Popover.Root
      open={isNear}
      onOpenChange={(open, { reason }) => {
        if (!open && reason === 'escape-key') editor.commands.focus(from + 1)
      }}
    >
      <Popover.Portal>
        <Popover.Positioner anchor={placeOf(editor, from)} sideOffset={6} align="start" className="z-40">
          <Popover.Popup
            ref={box}
            initialFocus={false}
            finalFocus={false}
            aria-label={t('write.picture')}
            className={`flex w-80 max-w-(--available-width) items-end gap-2 p-2.5 ${popup}`}
            onBlur={({ relatedTarget }) => leave(relatedTarget)}
            onKeyDown={onKeyDown}
          >
            <Words
              key={`${from} ${node.attrs.alt}`}
              value={String(node.attrs.alt ?? '')}
              onSave={alt => {
                const { state, view } = editor
                // It may have moved, or have gone, while someone was typing here.
                if (state.doc.nodeAt(from)?.attrs.src !== node.attrs.src) return
                view.dispatch(state.tr.setNodeMarkup(from, undefined, { ...node.attrs, alt }))
              }}
              onClose={() => editor.commands.focus(from + 1)}
            />
            <Button variant="ghost" size="sm" onClick={() => editor.chain().focus().deleteSelection().run()}>
              {t('write.removeLink')}
            </Button>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  )
}

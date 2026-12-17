// The buttons above the text.

import { Toolbar as Base } from '@base-ui/react/toolbar'
import type { Editor } from '@tiptap/core'
import {
  BoldIcon,
  ChevronDownIcon,
  ItalicIcon,
  LinkIcon,
  type LucideIcon,
  PaperclipIcon,
  PlusIcon,
  RedoIcon,
  StrikethroughIcon,
  TableIcon,
  UndoIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../parts/button.tsx'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '../parts/dropdown-menu.tsx'
import { type BlockName, blocks, isActive, styles } from './blocks.ts'

interface Props {
  editor: Editor
  /** Only what a short note needs. */
  simple: boolean
  onLink: () => void
  /** Missing where files can't be added. */
  onFile: (() => void) | undefined
}

export function Toolbar({ editor, simple, onLink, onFile }: Props) {
  const { t } = useTranslation()
  const inTable = editor.isActive('table')
  const inCode = editor.isActive('codeBlock')
  const can = editor.can()
  const style = styles.findLast(each => isActive(editor, each))
  const level = editor.getAttributes('heading').level as number | undefined

  const block = (name: 'bullets' | 'numbers' | 'checks') => (
    <Press
      icon={blocks[name].icon}
      label={t(`write.blocks.${name}`)}
      pressed={isActive(editor, name)}
      disabled={inTable}
      onClick={() => blocks[name].run(editor)}
    />
  )
  const styleName =
    level && level > 3 ? t('write.heading', { level }) : t(style ? `write.blocks.${style}` : 'write.blocks.text')
  return (
    <Base.Root
      data-slot="toolbar"
      aria-label={t('write.toolbar')}
      className="flex flex-wrap items-center gap-0.5 border-b bg-card p-1"
      // Otherwise the text would lose the focus, and on a phone the keyboard would close.
      onMouseDown={event => event.preventDefault()}
    >
      {!simple && (
        <>
          <Choose
            editor={editor}
            disabled={inTable}
            trigger={<span className="min-w-20 text-start">{styleName}</span>}
            // The name says what is shown too, for those who say what they see to press it.
            label={t('write.styleNow', { name: styleName })}
          >
            <DropdownMenuRadioGroup value={level && level > 3 ? '' : (style ?? '')}>
              {styles.map(name => (
                <DropdownMenuRadioItem key={name} value={name} closeOnClick onClick={() => blocks[name].run(editor)}>
                  <BlockLabel name={name} />
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </Choose>
          <Line />
        </>
      )}
      <Press
        icon={BoldIcon}
        label={t('write.bold')}
        pressed={editor.isActive('bold')}
        disabled={inCode}
        onClick={() => editor.chain().focus().toggleBold().run()}
      />
      <Press
        icon={ItalicIcon}
        label={t('write.italic')}
        pressed={editor.isActive('italic')}
        disabled={inCode}
        onClick={() => editor.chain().focus().toggleItalic().run()}
      />
      {!simple && (
        <Press
          icon={StrikethroughIcon}
          label={t('write.strike')}
          pressed={editor.isActive('strike')}
          disabled={inCode}
          onClick={() => editor.chain().focus().toggleStrike().run()}
        />
      )}
      <Press
        icon={LinkIcon}
        label={t('write.link')}
        pressed={editor.isActive('link')}
        disabled={inCode}
        onClick={onLink}
      />
      <Line />
      {block('bullets')}
      {block('numbers')}
      {block('checks')}
      {simple && onFile && <Press icon={PaperclipIcon} label={t('write.file')} onClick={onFile} />}
      {!simple && (
        <>
          <Line />
          {inTable ? (
            <TableMenu editor={editor} />
          ) : (
            <Choose editor={editor} trigger={<PlusIcon />} label={t('write.add')}>
              {onFile && (
                <DropdownMenuItem onClick={onFile}>
                  <FileLabel />
                </DropdownMenuItem>
              )}
              {(['table', 'divider', 'quote', 'code'] as const).map(name => (
                <DropdownMenuItem key={name} onClick={() => blocks[name].run(editor)}>
                  <BlockLabel name={name} />
                </DropdownMenuItem>
              ))}
            </Choose>
          )}
          <span className="ms-auto flex">
            <Press
              icon={UndoIcon}
              label={t('write.undo')}
              disabled={!can.undo()}
              onClick={() => editor.chain().focus().undo().run()}
            />
            <Press
              icon={RedoIcon}
              label={t('write.redo')}
              disabled={!can.redo()}
              onClick={() => editor.chain().focus().redo().run()}
            />
          </span>
        </>
      )}
    </Base.Root>
  )
}

const Line = () => <Base.Separator className="mx-1 h-5 w-px bg-border max-sm:hidden" />

export function FileLabel() {
  const { t } = useTranslation()
  return (
    <>
      <PaperclipIcon className="text-muted-foreground" />
      {t('write.file')}
    </>
  )
}

export function BlockLabel({ name }: { name: BlockName }) {
  const { t } = useTranslation()
  const Icon = blocks[name].icon
  return (
    <>
      <Icon className="text-muted-foreground" />
      {t(`write.blocks.${name}`)}
    </>
  )
}

function Press({
  icon: Icon,
  label,
  pressed,
  disabled = false,
  onClick,
}: {
  icon: LucideIcon
  label: string
  /** Missing for a button that only does something. */
  pressed?: boolean
  disabled?: boolean
  onClick: () => void
}) {
  return (
    <Base.Button
      disabled={disabled}
      render={<Button variant="ghost" size="icon-sm" />}
      className="data-disabled:opacity-40 aria-pressed:bg-accent aria-pressed:text-link"
      aria-label={label}
      title={label}
      {...(pressed === undefined ? {} : { 'aria-pressed': pressed })}
      onClick={onClick}
    >
      <Icon />
    </Base.Button>
  )
}

/** A button with a menu. Afterwards, writing goes on where it was. */
function Choose({
  editor,
  trigger,
  label,
  disabled = false,
  children,
}: {
  editor: Editor
  trigger: ReactNode
  label: string
  disabled?: boolean
  children: ReactNode
}) {
  return (
    <DropdownMenu>
      <Base.Button
        disabled={disabled}
        className="data-disabled:opacity-40"
        render={<DropdownMenuTrigger render={<Button variant="ghost" size="sm" className="gap-1 px-1.5" />} />}
        aria-label={label}
        title={label}
      >
        {trigger}
        <ChevronDownIcon className="text-muted-foreground" />
      </Base.Button>
      <DropdownMenuContent className="w-48" finalFocus={() => editor.view.dom}>
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function TableMenu({ editor }: { editor: Editor }) {
  const { t } = useTranslation()
  const item = (name: 'rowAbove' | 'rowBelow' | 'columnBefore' | 'columnAfter', run: () => void) => (
    <DropdownMenuItem onClick={run}>{t(`write.table.${name}`)}</DropdownMenuItem>
  )
  const chain = () => editor.chain().focus()
  return (
    <Choose editor={editor} trigger={<TableIcon />} label={t('write.blocks.table')}>
      {item('rowAbove', () => chain().addRowBefore().run())}
      {item('rowBelow', () => chain().addRowAfter().run())}
      {item('columnBefore', () => chain().addColumnBefore().run())}
      {item('columnAfter', () => chain().addColumnAfter().run())}
      <DropdownMenuSeparator />
      <DropdownMenuItem onClick={() => chain().deleteRow().run()}>{t('write.table.deleteRow')}</DropdownMenuItem>
      <DropdownMenuItem onClick={() => chain().deleteColumn().run()}>{t('write.table.deleteColumn')}</DropdownMenuItem>
      <DropdownMenuItem onClick={() => chain().deleteTable().run()}>{t('write.table.delete')}</DropdownMenuItem>
    </Choose>
  )
}

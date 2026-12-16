import { readdirSync, readFileSync } from 'node:fs'
import { Editor } from '@tiptap/core'
import { describe, expect, test } from 'vitest'
import { openText, saveText } from '../../src/shared/text/blocks.ts'
import { splitFile } from '../../src/shared/text/file.ts'
import { textExtensions } from '../../src/shared/text/schema.ts'

const folder = new URL('../content/', import.meta.url)
const files = readdirSync(folder).map(name => ({
  name,
  text: splitFile(readFileSync(new URL(name, folder), 'utf8')).text,
}))

function open(markdown: string) {
  const editor = new Editor({ element: null, extensions: textExtensions, content: openText(markdown).doc })
  // Without a page, Tiptap leaves out its plugins, such as undo and the empty last paragraph.
  for (const plugin of editor.extensionManager.plugins) editor.registerPlugin(plugin)
  return editor
}

/** Puts the cursor at the end of the block that contains some words. */
function cursorAfter(editor: Editor, words: string) {
  let at = -1
  editor.state.doc.descendants((node, pos) => {
    if (at < 0 && node.isTextblock && node.textContent.includes(words)) at = pos + 1 + node.content.size
  })
  expect(at).toBeGreaterThan(0)
  editor.commands.setTextSelection(at)
}

const type = (editor: Editor, words: string) => editor.view.dispatch(editor.state.tr.insertText(words))

describe('in the real editor', () => {
  test.each(files)('opening $name, then typing and deleting a letter, changes nothing', ({ text }) => {
    const editor = open(text)
    expect(saveText(text, editor.getJSON())).toBe(text)
    let at = -1
    editor.state.doc.descendants((node, pos) => {
      if (at < 0 && node.isTextblock) at = pos + 1
    })
    if (at >= 0) {
      editor.view.dispatch(editor.state.tr.insertText('x', at))
      expect(saveText(text, editor.getJSON())).not.toBe(text)
      editor.view.dispatch(editor.state.tr.delete(at, at + 1))
    }
    expect(saveText(text, editor.getJSON())).toBe(text)
  })

  const before = '* One\n* Two\n\nSome words here.\n\n\nLast __line__.\n'

  test('pressing Enter and typing adds a paragraph', () => {
    const editor = open(before)
    cursorAfter(editor, 'Some words')
    editor.commands.splitBlock()
    type(editor, 'New one.')
    expect(saveText(before, editor.getJSON())).toBe(
      '* One\n* Two\n\nSome words here.\n\nNew one.\n\n\nLast __line__.\n',
    )
  })

  test('formatting that covers HTML or a footnote in a sentence can still be saved', () => {
    const text = 'Press <kbd>C</kbd> now.[^1]\n\n[^1]: Note.\n'
    for (const command of ['toggleBold', 'toggleItalic', 'toggleStrike', 'toggleCode'] as const) {
      const editor = open(text)
      editor.commands.selectAll()
      editor.commands[command]()
      const saved = saveText(text, editor.getJSON())
      expect(saved, command).toContain('<kbd>C</kbd>')
      expect(saved, command).toContain('[^1]: Note.')
      expect(openText(saved).blocks.map(each => each.locked)).toEqual(['', 'footnote'])
    }
  })

  test('adding a list item keeps the style of the list', () => {
    const editor = open(before)
    cursorAfter(editor, 'Two')
    editor.commands.splitListItem('listItem')
    type(editor, 'Three')
    expect(saveText(before, editor.getJSON())).toBe(before.replace('* Two\n', '* Two\n* Three\n'))
  })

  test('turning a paragraph into a heading', () => {
    const editor = open(before)
    cursorAfter(editor, 'Some words')
    editor.commands.setHeading({ level: 2 })
    expect(saveText(before, editor.getJSON())).toBe(before.replace('Some', '## Some'))
  })

  test('an empty paragraph added at the end by the editor is not saved', () => {
    const list = '* One\n* Two\n'
    const editor = open(list)
    cursorAfter(editor, 'Two')
    type(editor, '!')
    expect(editor.getJSON().content!.length).toBe(2)
    expect(saveText(list, editor.getJSON())).toBe('* One\n* Two!\n')
  })

  test('undo gives back the original', () => {
    const editor = open(before)
    cursorAfter(editor, 'Two')
    editor.commands.splitListItem('listItem')
    type(editor, 'Three')
    expect(saveText(before, editor.getJSON())).not.toBe(before)
    for (let i = 0; i < 5; i++) editor.commands.undo()
    expect(saveText(before, editor.getJSON())).toBe(before)
  })
})

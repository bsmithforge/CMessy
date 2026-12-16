import { readdirSync, readFileSync } from 'node:fs'
import type { JSONContent } from '@tiptap/core'
import { describe, expect, test } from 'vitest'
import { openText, saveText } from '../../src/shared/text/blocks.ts'
import { blockFromEditor, meaning, parseMarkdown } from '../../src/shared/text/convert.ts'
import { splitFile } from '../../src/shared/text/file.ts'
import { textSchema } from '../../src/shared/text/schema.ts'

const folder = new URL('../content/', import.meta.url)
const files = readdirSync(folder)
  .filter(name => name.endsWith('.md'))
  .map(name => ({ name, file: readFileSync(new URL(name, folder), 'utf8') }))
  .map(({ name, file }) => ({ name, file, ...splitFile(file) }))

const copy = <T>(value: T): T => structuredClone(value)

/** What a document says, read from the editor and from saved Markdown. */
const inEditor = (doc: JSONContent) =>
  (doc.content ?? [])
    .map(blockFromEditor)
    .filter(node => node !== undefined)
    .map(node => meaning(node, new Map()))
const inMarkdown = (markdown: string) => {
  const { doc } = openText(markdown)
  return inEditor(doc)
}

const firstText = (node: JSONContent): JSONContent | undefined =>
  node.type === 'paragraph' || node.type === 'heading' || node.type === 'codeBlock'
    ? node
    : node.content?.map(firstText).find(found => found)

describe('files nobody edited', () => {
  test.each(files)('$name comes back identical', ({ file, fields, text }) => {
    expect(fields + saveText(text, openText(text).doc)).toBe(file)
  })
})

describe('editing one block', () => {
  test.each(files)('$name changes only that block', ({ text }) => {
    const { doc, blocks } = openText(text)
    blocks.forEach((block, i) => {
      const edited = copy(doc)
      const target = firstText(edited.content![i]!)
      if (block.locked || !target) return
      target.content = [...(target.content ?? []), { type: 'text', text: ' and more' }]

      const after = openText(saveText(text, edited))
      expect(after.blocks.length).toBe(blocks.length)
      after.blocks.forEach((now, j) => {
        expect(now.gap).toBe(blocks[j]!.gap)
        if (j !== i) expect(now.source).toBe(blocks[j]!.source)
      })
      expect(inEditor(after.doc)[i]).toEqual(inEditor(edited)[i])
      expect(after.blocks[i]!.source).toContain('and more')
    })
  })
})

describe('what gets locked', () => {
  const locks = (markdown: string) => openText(markdown).blocks.map(block => block.locked)

  test.each([
    ['HTML', '<iframe src="https://example.com"></iframe>', 'HTML'],
    ['HTML in a sentence', 'Press <kbd>C</kbd>.', 'HTML'],
    ['a comment', '<!-- hello -->', 'HTML'],
    ['a footnote', 'Text.[^1]\n\n[^1]: Note.', 'footnote'],
    ['a mixed checklist', '- [ ] a\n- b', 'checklist mixed with other items'],
    ['lines that belong to a template', '{% highlight %}\na_b\n{% endhighlight %}', 'special code'],
    ['a block of maths', '$$\nx_1\n$$', 'special code'],
    ['a custom box', ':::tip\nText\n:::', 'special code'],
    ['a callout', '> [!NOTE]\n> Hi', 'special code'],
  ])('%s', (_, markdown, reason) => {
    expect(locks(markdown)[0]).toBe(reason)
  })

  test.each([
    ['a linked image', '[![alt](a.png)](https://example.com)'],
    ['a reference link', '[a][b]\n\n[b]: https://example.com'],
    ['a bold link', '**[a](https://example.com)**'],
    ['code in a link', '[`a`](https://example.com)'],
    ['entities and symbols', '&copy; AT&T, a < b, 5 * 3, snake_case'],
    ['an escaped number', '1986\\. A year'],
    ['a deep list', '1. a\n   - b\n     1. c'],
    ['a loose list', '- a\n\n- b'],
    ['a table', '| a | b |\n|:-:|--:|\n| **1** | x \\| y |'],
    ['a shortcode', '{{< video "a_b" >}}'],
    ['maths in a sentence', 'So $x_1$ it is.'],
    ['a wiki link', 'See [[Some_page]].'],
    ['a price', 'It cost $5 and then $6.'],
  ])('not %s', (_, markdown) => {
    expect(locks(markdown)[0]).toBe('')
  })

  test('a locked block keeps its text wherever it is moved', () => {
    const text = 'One.\n\n<b>\n  odd\n</b>\n\nTwo.\n'
    const { doc } = openText(text)
    doc.content!.reverse()
    expect(saveText(text, doc)).toBe('Two.\n\n<b>\n  odd\n</b>\n\nOne.\n')
  })
})

const text = (value: string, ...marks: string[]): JSONContent =>
  marks.length ? { type: 'text', text: value, marks: marks.map(type => ({ type })) } : { type: 'text', text: value }
const linked = (value: string, href: string, ...marks: string[]): JSONContent => ({
  type: 'text',
  text: value,
  marks: [{ type: 'link', attrs: { href } }, ...marks.map(type => ({ type }))],
})
const block = (type: string, ...content: JSONContent[]): JSONContent => ({ type, content })
const paragraph = (...content: JSONContent[]) => block('paragraph', ...content)
const item = (...content: JSONContent[]) => block('listItem', ...content)
const reopens = (...content: JSONContent[]) => {
  const saved = saveText('', { type: 'doc', content })
  expect(inMarkdown(saved), saved).toEqual(inEditor({ content }))
  expect(
    openText(saved).blocks.filter(each => each.locked),
    saved,
  ).toEqual([])
  return saved
}

describe('writing in the editor', () => {
  test.each([
    '1986. A year',
    '1) x',
    '# hi',
    '- hi',
    '+ hi',
    '* hi',
    '> hi',
    '---',
    '===',
    '```',
    '~~~ a',
    '| a | b |',
    'a | b',
    '[x] y',
    '[ ] y',
    '*',
    '**',
    '_a_',
    'a_b_c',
    'back\\slash',
    'end\\',
    '[ref]: /x',
    '&copy; &lt;',
    '&',
    '<b>x</b>',
    '<!-- c -->',
    'a  b',
    '[a](b)',
    '![a](b)',
    '`tick`',
    '``',
    '~~x~~',
    'a*b*c',
    '1.',
    'a ** b',
    ':::',
    '~',
    '!',
    '[',
    ']',
    'a:b',
    'x\u00a0y',
    '«\u202fa\u202f»',
  ])('plain text stays plain: %s', value => {
    reopens(paragraph(text(value)))
    reopens(paragraph(text('before')), paragraph(text(value)), paragraph(text('after')))
    reopens(paragraph(text('line one'), { type: 'hardBreak' }, text(value)))
    reopens(block('bulletList', item(paragraph(text(value)))))
    reopens({ type: 'heading', attrs: { level: 2 }, content: [text(value)] })
    reopens(block('blockquote', paragraph(text(value))))
    reopens(
      block(
        'table',
        block('tableRow', block('tableHeader', paragraph(text(value)))),
        block('tableRow', block('tableCell', paragraph(text(value)))),
      ),
    )
  })

  test.each(['http://x.test', 'www.x.test', 'me@x.test'])('a plain web address becomes a link: %s', value => {
    const saved = saveText('', { content: [paragraph(text(value))] })
    const [inline] = openText(saved).doc.content![0]!.content!
    expect(inline!.text).toBe(value)
    expect(inline!.marks![0]!.type).toBe('link')
  })

  test.each<[string, JSONContent[]]>([
    ['mid-word', [text('a'), text('b', 'bold'), text('c')]],
    ['around brackets', [text('a'), text('(b)', 'bold'), text('c')]],
    ['overlapping', [text('a', 'bold'), text('b', 'bold', 'italic'), text('c', 'italic')]],
    ['overlapping three ways', [text('a', 'bold'), text('b', 'bold', 'strike'), text('c', 'strike', 'italic')]],
    ['touching', [text('a', 'bold'), text('b', 'italic'), text('c', 'bold')]],
    ['with code', [text('a', 'bold'), text('b', 'bold', 'code'), text('c')]],
    ['code holding a tick', [text('a`b', 'code'), text('``', 'code')]],
    ['a partly bold link', [linked('x', 'https://x.test', 'bold'), linked('y', 'https://x.test')]],
    ['two links touching', [linked('x', 'https://x.test'), linked('y', 'https://y.test')]],
    ['an awkward address', [linked('x', 'https://x.test/a_(b) c')]],
    ['bold across a break', [text('a', 'bold'), { type: 'hardBreak' }, text('b', 'bold')]],
  ])('formatting survives: %s', (_, content) => {
    reopens(paragraph(...content))
  })

  test('spaces at the edge of bold text move outside it', () => {
    expect(saveText('', { content: [paragraph(text('a '), text(' b ', 'bold'), text('c'))] })).toBe('a  **b** c\n')
    expect(saveText('', { content: [paragraph(text('a'), text(' ', 'bold'), text('c '))] })).toBe('a c\n')
  })

  test('a second paragraph in a list item stays in it', () => {
    reopens(block('bulletList', item(paragraph(text('a')), paragraph(text('b'))), item(paragraph(text('c')))))
    reopens(
      block(
        'bulletList',
        item(paragraph(text('a')), block('bulletList', item(paragraph(text('b')))), paragraph(text('c'))),
      ),
    )
  })

  test('lists side by side stay apart', () => {
    reopens(block('bulletList', item(paragraph(text('a')))), block('bulletList', item(paragraph(text('b')))))
    reopens(block('orderedList', item(paragraph(text('a')))), block('orderedList', item(paragraph(text('b')))))
    reopens(block('bulletList', item(paragraph(text('a')))), block('codeBlock', text('b')))
  })

  test('three lists in a row stay apart, however they were written', () => {
    for (const marks of ['---', '-*-', '**-', '-**', '+*+']) {
      const before = [...marks].map(mark => `${mark} a`).join('\n\nbetween\n\n')
      const { doc } = openText(before)
      doc.content = doc.content!.filter(node => node.type === 'bulletList')
      expect(inMarkdown(saveText(before, doc)).length).toBe(3)
    }
  })

  test('lists stay apart when what was between them is deleted', () => {
    const before = '- a\n\nbetween\n\n- b\n'
    const { doc } = openText(before)
    doc.content!.splice(1, 1)
    const saved = saveText(before, doc)
    expect(inMarkdown(saved)).toEqual(inEditor(doc))
  })

  test('code can hold anything', () => {
    reopens(block('codeBlock', text('```\nx\n```\n\n~~~')))
    reopens(block('codeBlock', text('  indented\n\n\nend  ')))
    reopens(block('bulletList', item(paragraph(text('a')), block('codeBlock', text('x\n\ny')))))
  })

  test('an address kept elsewhere is written in when it is deleted', () => {
    const before = 'See [a][b].\n\n[b]: https://example.com\n'
    const { doc } = openText(before)
    doc.content!.pop()
    expect(saveText(before, doc)).toBe('See [a](https://example.com).\n')
  })

  test('an empty document saves as nothing', () => {
    expect(saveText('', openText('').doc)).toBe('')
    expect(saveText('Hi.\n', { type: 'doc', content: [{ type: 'paragraph' }] })).toBe('')
  })
})

describe('random edits', () => {
  // The same numbers every time, so that a failure can be repeated.
  const random = (seed: number) => () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff
    return seed / 0x7fffffff
  }
  const pool = files.flatMap(({ text: each }) => openText(each).doc.content!).filter(node => node.type !== 'locked')

  test.each(files)('$name says the same after saving', ({ text: original }) => {
    const next = random(original.length + 1)
    const pick = (length: number) => Math.floor(next() * length)
    for (let round = 0; round < 40; round++) {
      const doc = copy(openText(original).doc)
      const nodes = doc.content!
      for (let edits = 0; edits < 3; edits++) {
        const at = pick(nodes.length)
        const choice = pick(4)
        // Markers such as [^1] turn into plain text without their note, so notes stay.
        if (choice === 0 && !nodes[at]?.attrs?.source?.startsWith('[')) nodes.splice(at, 1)
        if (choice === 1) {
          const added = copy(pool[pick(pool.length)]!)
          nodes.splice(at, 0, { ...added, attrs: { ...added.attrs, block: null } })
        }
        if (choice === 2 && nodes[at]) nodes.splice(pick(nodes.length), 0, ...nodes.splice(at, 1))
        if (choice === 3 && nodes[at]) nodes.splice(at, 0, copy(nodes[at]))
      }
      const saved = saveText(original, doc)
      // Two locked lists side by side can't be kept apart without changing one, so they join.
      const lockedList = (node?: JSONContent) =>
        node?.type === 'locked' && /^([-*+]|\d+[.)])\s/.test(node.attrs!.source)
      const joined = nodes.some((node, i) => lockedList(node) && lockedList(nodes[i + 1]))
      if (joined) for (const node of nodes) expect(saved).toContain(node.type === 'locked' ? node.attrs!.source : '')
      else expect(inMarkdown(saved), saved).toEqual(inEditor(doc))
    }
  })
})

test('the editor accepts every document', () => {
  for (const { text: each } of files) textSchema.nodeFromJSON(openText(each).doc).check()
})

test('reading the parser directly agrees with opening', () => {
  const tree = parseMarkdown('# A\n\nB *c*\n')
  expect(tree.children.map(node => meaning(node, new Map()))).toEqual(inMarkdown('# A\n\nB *c*\n'))
})

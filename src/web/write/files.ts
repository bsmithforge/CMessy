// Files in the text while it is written: where one will go once it has arrived, and putting it there.

import { type Editor, Extension } from '@tiptap/core'
import type { Node } from '@tiptap/pm/model'
import { type EditorState, Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import { type FileInfo, shownAs } from '../../shared/files.ts'
import { linkedFile, linkToFile } from '../../shared/text/links.ts'

interface Range {
  from: number
  to: number
}
type Change = { add: { key: number; name: string }[]; at: number } | { remove: number; placed?: Range | undefined }
interface State {
  set: DecorationSet
  /** The files that were added last, one below the other. The next one goes after them, not between. */
  last: Range | undefined
}
const places = new PluginKey<State>('places')
const markOf = (set: DecorationSet, key: number) => set.find(undefined, undefined, each => each.key === String(key))

/** Marks where files go, and keeps those places right while the text around them changes. */
export const Places = Extension.create({
  name: 'places',
  addProseMirrorPlugins: () => [
    new Plugin<State>({
      key: places,
      state: {
        init: () => ({ set: DecorationSet.empty, last: undefined }),
        apply(tr, before) {
          const set = before.set.map(tr.mapping, tr.doc)
          const from = before.last && tr.mapping.map(before.last.from, 1)
          const to = before.last && tr.mapping.map(before.last.to, -1)
          const last = from !== undefined && to !== undefined && from < to ? { from, to } : undefined
          const change = tr.getMeta(places) as Change | undefined
          if (!change) return { set, last }
          if ('remove' in change) {
            const { placed } = change
            const isBelow = placed && last?.to === placed.from
            return {
              set: set.remove(markOf(set, change.remove)),
              last: isBelow ? { from: last.from, to: placed.to } : (placed ?? last),
            }
          }
          const isInline = tr.doc.resolve(change.at).parent.inlineContent
          const marks = change.add.map(({ key, name }) => {
            const mark = () => {
              const element = document.createElement(isInline ? 'span' : 'p')
              const chip = document.createElement('span')
              chip.className = 'chip'
              chip.textContent = `${name} …`
              element.append(chip)
              return element
            }
            // On this side, a file that arrives first stays before the next one.
            return Decoration.widget(change.at, mark, { key: String(key), side: 1 })
          })
          return { set: set.add(tr.doc, marks), last }
        },
      },
      props: { decorations: state => places.getState(state)?.set },
    }),
  ],
})

/** Between two blocks, so that a file doesn't end up in the middle of a sentence. A cell only has one line. */
function placeNear({ doc }: EditorState, pos: number) {
  const $pos = doc.resolve(pos)
  if (!$pos.parent.inlineContent || /^table(Cell|Header)$/.test($pos.node(-1).type.name)) return pos
  return $pos.parentOffset ? $pos.after() : $pos.before()
}

export function keepPlaces({ view, state }: Editor, files: { key: number; name: string }[], at = state.selection.to) {
  const near = placeNear(state, at)
  const { last } = places.getState(state)!
  const change: Change = { add: files, at: near === last?.from ? last.to : near }
  view.dispatch(state.tr.setMeta(places, change).setMeta('addToHistory', false))
}

export const forgetPlace = ({ view, state }: Editor, key: number) =>
  view.dispatch(state.tr.setMeta(places, { remove: key } satisfies Change).setMeta('addToHistory', false))

/** Puts a file where its place was kept. When that was deleted meanwhile, at the end. */
export function placeFile({ view, state }: Editor, key: number, file: FileInfo) {
  const { schema, doc, tr } = state
  const [mark] = markOf(places.getState(state)!.set, key)
  const at = mark?.from ?? doc.content.size
  const src = linkToFile(file.id)
  const node =
    shownAs(file.type) === 'picture'
      ? schema.nodes.image!.create({ src, alt: file.description })
      : schema.text(file.name, [schema.marks.link!.create({ href: src })])
  const isInline = doc.resolve(at).parent.inlineContent
  const added = isInline ? node : schema.nodes.paragraph!.create(null, node)
  const placed = isInline ? undefined : { from: at, to: at + added.nodeSize }
  view.dispatch(tr.insert(at, added).setMeta(places, { remove: key, placed } satisfies Change))
}

function picturesOf(doc: Node, id: string) {
  const found: { node: Node; pos: number }[] = []
  doc.descendants((node, pos) => {
    if (node.type.name === 'image' && linkedFile(String(node.attrs.src ?? '')) === id) found.push({ node, pos })
  })
  return found
}

/** Whether the text shows this picture without saying anywhere what is on it. */
export const isUndescribed = ({ state }: Editor, id: string) =>
  picturesOf(state.doc, id).some(({ node }) => !node.attrs.alt)

export function describePicture({ view, state }: Editor, id: string, words: string) {
  const { tr } = state
  for (const { node, pos } of picturesOf(state.doc, id))
    if (!node.attrs.alt) tr.setNodeMarkup(pos, undefined, { ...node.attrs, alt: words })
  if (tr.docChanged) view.dispatch(tr)
}

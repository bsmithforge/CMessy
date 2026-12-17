// Plays the sounds of a theme. Watches the page as a whole, so that no part of it has to know.
// Only loaded for people whose theme has any.

import { type Moment, moments, type Sounds } from '../../shared/themes.ts'

const popups =
  '[data-slot=dialog-content], [data-slot=dropdown-menu-content], [data-slot=popover], [data-slot=side-menu][role=dialog]'
const suddenlyGone = '[data-slot=popover]:not([data-closed])'
const problems = '[data-slot=field-error]'
const lines = '[role^=menuitem], [role=option]'
const pointedAt = '[data-slot=option]:is([data-highlighted], [aria-selected=true])'
const watched = ['data-closed', 'data-highlighted', 'aria-selected']
const switches = '[role=switch], [role=checkbox], input[type=checkbox]'

/** Returns a way to stop. */
export function playSounds(sounds: Sounds): () => void {
  const loaded = new Map<string, Promise<AudioBuffer>>()
  let speaker: AudioContext | undefined
  let next: Moment | undefined
  /** Suggestions also change while someone types, and then nobody moved. */
  let isMoving = false
  let isOver = false

  async function play(address: string) {
    // Browsers only allow one after a click or a key, and every sound follows one of those.
    speaker ??= new AudioContext()
    const { destination } = speaker
    const load = () =>
      fetch(address)
        .then(answer => answer.arrayBuffer())
        .then(bytes => speaker!.decodeAudioData(bytes))
    if (!loaded.has(address)) loaded.set(address, load())
    const source = speaker.createBufferSource()
    source.buffer = await loaded.get(address)!
    if (isOver) return
    source.connect(destination)
    source.start()
  }

  /** Several things often happen at once, such as choosing something that opens a window. Only one is heard. */
  function hear(moment: Moment) {
    // A theme that couldn't be loaded, or was left out with ?plain, is silent too.
    if (!sounds[moment] || !document.documentElement.dataset.theme) return
    if (!next)
      setTimeout(() => {
        if (isOver) return
        const address = sounds[next!]!
        next = undefined
        play(address).catch(() => {})
      }, 40)
    if (!next || moments.indexOf(moment) < moments.indexOf(next)) next = moment
  }

  const onFocus = ({ target }: FocusEvent) => {
    if ((target as Element).closest?.(lines)) hear('move')
  }
  const onKey = ({ key }: KeyboardEvent) => {
    isMoving = /^(Arrow|Home|End|Page)/.test(key)
  }
  const onPointer = () => {
    isMoving = true
  }
  const onClick = ({ target }: MouseEvent) => {
    const touched = (target as Element).closest(`${switches}, button, a[href], summary, [role=radio], ${lines}`)
    if (!touched || touched.matches('[aria-disabled=true]')) return
    if (!touched.matches(switches)) return hear('choose')
    // What it says now, once the click has done its work.
    setTimeout(() => {
      const isOn = touched instanceof HTMLInputElement ? touched.checked : touched.ariaChecked === 'true'
      hear(isOn ? 'on' : 'off')
    })
  }
  const watcher = new MutationObserver(changes => {
    for (const { type, target, addedNodes, removedNodes } of changes) {
      if (type === 'attributes') {
        const changed = target as Element
        if (changed.matches(popups) && changed.hasAttribute('data-closed')) hear('close')
        // While someone types, the text keeps the focus and only this moves.
        if (isMoving && changed.matches(pointedAt)) hear('move')
        continue
      }
      for (const each of addedNodes) {
        if (!(each instanceof Element)) continue
        if (each.matches(popups) || each.querySelector(popups)) hear('open')
        if (each.matches(problems) || each.querySelector(problems)) hear('problem')
      }
      // Most say that they close first. Those in the editor are simply gone.
      for (const each of removedNodes) if (each instanceof Element && each.matches(suddenlyGone)) hear('close')
    }
  })

  document.addEventListener('focusin', onFocus)
  document.addEventListener('click', onClick)
  document.addEventListener('keydown', onKey, true)
  document.addEventListener('pointermove', onPointer)
  watcher.observe(document.body, { childList: true, subtree: true, attributeFilter: watched })
  return () => {
    document.removeEventListener('focusin', onFocus)
    isOver = true
    document.removeEventListener('click', onClick)
    document.removeEventListener('keydown', onKey, true)
    document.removeEventListener('pointermove', onPointer)
    watcher.disconnect()
    speaker?.close()
  }
}

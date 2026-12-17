// Runs before anything is drawn, so a dark screen never flashes white first. What people chose is
// remembered by their device: "theme" is light or dark, and "style" a theme that the server has.
const root = document.documentElement
const dark = matchMedia('(prefers-color-scheme: dark)')
// Adding ?plain to any address leaves the theme out once, in case one can't be used.
let isPlain = new URLSearchParams(location.search).has('plain')
const broken = new Set()
let sheet

function chosenStyle() {
  try {
    const style = JSON.parse(localStorage.getItem('style'))
    return isPlain || !style?.stylesheet || broken.has(style.stylesheet) ? undefined : style
  } catch {
    return undefined
  }
}

/** Choosing a theme ends ?plain. Nobody would understand why nothing happens otherwise. */
window.showTheme = (isChosen = false) => {
  if (isChosen) isPlain = false
  const style = chosenStyle()
  const look = !style || style.look === 'both' ? localStorage.getItem('theme') : style.look
  root.classList.toggle('dark', look ? look === 'dark' : dark.matches)
  if (style) root.dataset.theme = style.key
  else delete root.dataset.theme
  // The menu says what can be seen, also when a theme turned out to be broken.
  dispatchEvent(new Event('chosen'))
  if (sheet?.getAttribute('href') === style?.stylesheet) return

  const before = sheet
  sheet = undefined
  if (!style) return before?.remove()
  const next = document.createElement('link')
  next.rel = 'stylesheet'
  next.href = style.stylesheet
  window.themeReady = new Promise(done => {
    next.onload = () => {
      before?.remove()
      done()
    }
    next.onerror = () => {
      broken.add(style.stylesheet)
      before?.remove()
      next.remove()
      if (sheet === next) sheet = undefined
      window.showTheme()
      done()
    }
  })
  sheet = next
  // After everything else, so that a theme has the last word.
  root.append(next)
}
dark.addEventListener('change', () => window.showTheme())
// Another tab chose something else.
addEventListener('storage', () => window.showTheme())
window.showTheme()

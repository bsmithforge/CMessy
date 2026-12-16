// Runs before anything is drawn, so a dark screen never flashes white first.
// Without a choice of their own, people get what their device uses.
const dark = matchMedia('(prefers-color-scheme: dark)')
window.showTheme = () => {
  const chosen = localStorage.getItem('theme')
  document.documentElement.classList.toggle('dark', chosen ? chosen === 'dark' : dark.matches)
}
dark.addEventListener('change', window.showTheme)
window.showTheme()

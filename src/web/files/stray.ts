// Files that are dropped beside the right place. Apart from the rest, because this is needed from the start.

const hasFiles = (event: DragEvent) => event.dataTransfer?.types.includes('Files')

/** A file that is dropped beside the right place would otherwise open instead of this page. */
export function catchStrayFiles() {
  window.addEventListener('dragover', event => {
    if (event.defaultPrevented || !hasFiles(event)) return
    event.preventDefault()
    event.dataTransfer!.dropEffect = 'none'
  })
  window.addEventListener('drop', event => hasFiles(event) && event.preventDefault())
}

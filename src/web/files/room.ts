// The room a picture takes up, known before it has arrived, so that nothing on the page moves when it does.

import type { CSSProperties } from 'react'
import type { FileInfo } from '../../shared/files.ts'

/** As large as it is, as long as it is no taller than "most" and fits beside what is around it. */
export function roomFor({ width, height }: Pick<FileInfo, 'width' | 'height'>, most: string) {
  const room: Pick<CSSProperties, 'width' | 'height' | 'maxWidth' | 'maxHeight' | 'aspectRatio'> =
    width && height
      ? {
          width: `min(${width}px, ${most} * ${width / height})`,
          height: 'auto',
          maxWidth: '100%',
          aspectRatio: `${width} / ${height}`,
        }
      : { width: 'auto', maxWidth: '100%', maxHeight: most }
  return room
}

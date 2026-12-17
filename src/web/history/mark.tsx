// Marks what was added or taken out between two versions.

import type { ReactNode } from 'react'
import type { How } from './compare.ts'

export const Mark = ({ how, children }: { how: How; children: ReactNode }) =>
  how === 'added' ? <ins>{children}</ins> : <del>{children}</del>

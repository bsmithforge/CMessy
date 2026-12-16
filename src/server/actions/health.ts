import { isReachable } from '../data/install.ts'
import type { Tools } from '../tools.ts'

export const isWell = ({ db }: Tools) => isReachable(db)

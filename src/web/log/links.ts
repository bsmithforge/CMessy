import type { Said } from '../../shared/log.ts'
import { entriesIn } from '../../shared/text/links.ts'

/** What a note links to besides what its text already links to. */
export function linksApart({ text, links }: Pick<Said, 'text' | 'links'>) {
  const inText = entriesIn(text)
  return links.filter(each => !inText.includes(each))
}

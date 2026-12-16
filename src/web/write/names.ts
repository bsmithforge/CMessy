// What to call the parts of a text that can't be shown as they will look.

import type { TFunction } from 'i18next'
import type { LockReason } from '../../shared/text/convert.ts'

/** The name of an HTML tag, such as "br". Nothing for a closing tag or a comment. */
export const nameTag = (html: string) => /^<([a-z][\w:-]*)/i.exec(html)?.[1]?.toLowerCase()

/** The words between tags. */
export const wordsOfTag = (html: string) =>
  html
    .replace(/<!--[\s\S]*?(-->|$)|<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

/** What a locked block is, as far as that can be told from its text. */
export function nameLocked(t: TFunction, reason: LockReason, source: string): string {
  if (reason !== 'html') return t(`write.locked.${reason}`)
  if (/^\s*<!--/.test(source)) return t('write.locked.comment')
  const address = /<(?:iframe|embed|video|audio|script|source)\b[^>]*?\bsrc\s*=\s*["']?([^"'\s>]+)/i.exec(source)?.[1]
  const site = address && URL.parse(address, 'https://relative.invalid')?.hostname.replace(/^www\./, '')
  return site && site !== 'relative.invalid' ? t('write.locked.from', { site }) : t('write.locked.html')
}

export const nameImage = (t: TFunction, { alt, url }: { alt?: string | null | undefined; url?: string }) =>
  t('write.image', { name: alt || url?.split(/[?#]/)[0]?.split('/').at(-1) || t('write.noAlt') })

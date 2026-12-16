// Files in formatted text, for reading.

import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { contentOf, shownAs } from '../../shared/files.ts'
import { useFile } from '../api.ts'
import { Details, Picture, Player } from './view.tsx'

export function PictureInText({ id, alt, isStill }: { id: string; alt: string; isStill: boolean }) {
  const { t } = useTranslation()
  const { file, isGone } = useFile(id)
  if (isGone) return <span className="chip">{alt ? t('files.goneNamed', { name: alt }) : t('files.gone')}</span>
  if (!file) return null
  const picture = <Picture file={file} alt={alt || file.description} most="36rem" />
  if (isStill || shownAs(file.type) !== 'picture') return picture
  return (
    <Details file={file} className="max-w-full rounded-lg align-top">
      {picture}
    </Details>
  )
}

/** Inside a sentence it is a link. By itself, sound and video can be played right there. */
export function FileLink({ id, isAlone, children }: { id: string; isAlone: boolean; children: ReactNode }) {
  const { t } = useTranslation()
  const { file, isGone } = useFile(id)
  const shown = shownAs(file?.type ?? '')
  if (file && isAlone && (shown === 'audio' || shown === 'video'))
    return (
      <div>
        <Player file={file}>{children}</Player>
      </div>
    )
  const content = contentOf(id)
  const link = !file ? (
    <span {...(isGone ? { title: t('files.gone') } : {})} className={isGone ? 'line-through' : ''}>
      {children}
    </span>
  ) : (
    <a
      {...(shown === 'other' ? { href: `${content}?download`, download: file.name } : { href: content })}
      target="_blank"
      rel="noreferrer"
    >
      {children}
    </a>
  )
  return isAlone ? <p>{link}</p> : link
}

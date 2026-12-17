// Shows files: pictures as they are, sound and video to play, and anything else by its name.

import {
  FileArchiveIcon,
  FileAudioIcon,
  FileIcon,
  FileImageIcon,
  FileSpreadsheetIcon,
  FileTextIcon,
  FileVideoIcon,
  type LucideIcon,
} from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { contentOf, type FileInfo, shownAs } from '../../shared/files.ts'
import { useFile } from '../api.ts'
import { panel } from '../parts/panel.tsx'
import { formatSize } from '../text/format.ts'
import { FileDetails } from './details.tsx'
import { roomFor } from './room.ts'

const icons: [RegExp, LucideIcon][] = [
  [/^image\//, FileImageIcon],
  [/^audio\//, FileAudioIcon],
  [/^video\//, FileVideoIcon],
  [/sheet|excel|csv|tab-sep/, FileSpreadsheetIcon],
  [/zip/, FileArchiveIcon],
  [/pdf|text|word|opendocument|rtf|epub|presentation|powerpoint/, FileTextIcon],
]
export function IconOfFile({ type, className = 'size-5' }: { type: string; className?: string }) {
  const Icon = icons.find(([types]) => types.test(type))?.[1] ?? FileIcon
  return <Icon aria-hidden className={`shrink-0 text-muted-foreground ${className}`} />
}

/** One that was deleted, or that this person can't see. Nobody learns which. */
export function Gone() {
  const { t } = useTranslation()
  return <span className="text-sm text-muted-foreground">{t('files.gone')}</span>
}

/** What was chosen for a field. A single picture can be large, and several are shown side by side. */
export function Files({ ids }: { ids: string[] }) {
  const isOne = ids.length === 1
  return (
    <div className="flex flex-wrap items-start gap-2">
      {ids.map(id => (
        <FileView key={id} id={id} most={isOne ? '20rem' : '9rem'} />
      ))}
    </div>
  )
}

/** Something to press that shows everything about a file. */
export function Details({
  file,
  children,
  className = '',
  ...props
}: React.ComponentProps<'button'> & { file: FileInfo }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        {...props}
        type="button"
        aria-label={t('files.about', { name: file.description || file.name })}
        aria-haspopup="dialog"
        className={`outline-none focus-visible:ring-2 focus-visible:ring-ring ${className}`}
        onClick={() => setOpen(true)}
      >
        {children}
      </button>
      <FileDetails id={file.id} open={open} onOpen={setOpen} />
    </>
  )
}

export function Picture({
  file,
  alt = file.description,
  most,
}: {
  file: FileInfo
  alt?: string
  /** How tall it can be. */
  most: string
}) {
  return <img src={contentOf(file.id)} alt={alt} loading="lazy" style={roomFor(file, most)} className="rounded-lg" />
}

/** In a text, "children" is what the text calls it. */
export function Player({ file, children }: { file: FileInfo; children?: ReactNode }) {
  const { t } = useTranslation()
  const label = file.description || file.name
  const props = { src: contentOf(file.id), controls: true, preload: 'metadata', 'aria-label': label } as const
  return (
    <span className="flex w-full max-w-prose flex-col gap-1">
      {shownAs(file.type) === 'audio' ? (
        <audio {...props} className="w-full" />
      ) : (
        <video {...props} playsInline className="aspect-video w-full rounded-lg bg-black" />
      )}
      <Details
        file={file}
        className="max-w-full self-start truncate rounded text-sm text-muted-foreground hover:underline"
      >
        {children || file.description || file.name || t('files.unnamed')}
      </Details>
    </span>
  )
}

function FileView({ id, most }: { id: string; most: string }) {
  const { file, isGone } = useFile(id)
  if (isGone) return <Gone />
  if (!file) return null
  const shown = shownAs(file.type)
  if (shown === 'audio' || shown === 'video') return <Player file={file} />
  if (shown === 'picture')
    return (
      <Details file={file} className="max-w-full rounded-lg">
        <Picture file={file} most={most} />
      </Details>
    )
  return (
    <Details file={file} {...panel('row', 'flex max-w-full items-center gap-2 py-2 text-start text-sm hover:bg-muted')}>
      <IconOfFile type={file.type} />
      <span className="min-w-0 truncate">{file.name}</span>
      <span className="shrink-0 text-muted-foreground">{formatSize(file.size)}</span>
    </Details>
  )
}

/** Only what it is called, leading to the rest. */
export function FileName({ id }: { id: string }) {
  const { file, isGone } = useFile(id)
  if (isGone) return <Gone />
  return (
    file && (
      <Details file={file} className="flex max-w-full items-center gap-2 rounded text-link hover:underline">
        <IconOfFile type={file.type} className="size-4" />
        <span className="min-w-0 truncate">{file.name}</span>
      </Details>
    )
  )
}

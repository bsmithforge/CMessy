// Changing what a file is called and what is said about it. Saved on leaving the field.

import { useMutation } from '@tanstack/react-query'
import { type ReactNode, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { type FileInfo, mostOfFile } from '../../shared/files.ts'
import type { Translations } from '../../shared/translations.ts'
import { queries, rememberFiles, send } from '../api.ts'
import { FieldDescription, FieldLabel } from '../parts/field.tsx'
import { ProblemText } from '../parts/form.tsx'
import { Input } from '../parts/input.tsx'

/** Says more about a file, also for everyone else who uses it. */
export async function changeFile(
  id: string,
  change: { name?: string; description?: string; translations?: Translations },
) {
  const file = await send<FileInfo>('PATCH', `/files/${id}`, change)
  rememberFiles([file])
  await queries.invalidateQueries({ queryKey: ['file-details', id] })
}

export function FileText({
  file,
  part,
  label,
  hint,
  language,
  className = '',
}: {
  file: FileInfo
  part: 'name' | 'description'
  label: string
  hint?: ReactNode
  /** Another language, for its translation. */
  language?: string
  className?: string
}) {
  const id = useId()
  const [typed, setTyped] = useState<string>()
  const saved = language ? (file.translations[language]?.[part] ?? '') : file[part]
  const { mutate, error, isPending, variables } = useMutation({
    mutationFn: (text: string) =>
      changeFile(file.id, language ? { translations: { [language]: { [part]: text } } } : { [part]: text }),
    // Unless someone went on typing meanwhile.
    onSuccess: (_, text) => setTyped(now => (now?.trim() === text ? undefined : now)),
  })
  const save = () => {
    const text = typed?.trim()
    if (text === undefined || (isPending && text === variables)) return
    // A file always needs a name. A translation can be left empty.
    if (text === saved || (part === 'name' && !text && !language)) setTyped(undefined)
    else mutate(text)
  }
  // Closing the window with the keyboard doesn't leave the field first.
  const latest = useRef(save)
  useLayoutEffect(() => {
    latest.current = save
  })
  useEffect(() => () => latest.current(), [])
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <FieldLabel htmlFor={id} className="text-sm font-normal text-muted-foreground">
        {label}
      </FieldLabel>
      <Input
        id={id}
        autoComplete="off"
        maxLength={mostOfFile[part]}
        value={typed ?? saved}
        {...(language ? { lang: language } : {})}
        onChange={({ target }) => setTyped(target.value)}
        onBlur={save}
        onKeyDown={event => {
          if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
          // Not for the form around it as well.
          event.preventDefault()
          save()
        }}
        {...(hint ? { 'aria-describedby': `${id}-hint` } : {})}
      />
      {hint && <FieldDescription id={`${id}-hint`}>{hint}</FieldDescription>}
      <ProblemText error={error} />
    </div>
  )
}

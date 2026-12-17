// Changing what a saved field is, after showing what that does to its values.

import { useMutation } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  type Conversion,
  canConvert,
  canRun,
  type EntryType,
  type Field,
  type Kind,
  kinds,
} from '../../shared/types.ts'
import { send } from '../api.ts'
import { Button } from '../parts/button.tsx'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '../parts/dialog.tsx'
import { ProblemText } from '../parts/form.tsx'
import { panel } from '../parts/panel.tsx'
import { Select } from '../parts/select.tsx'

interface Answer {
  conversion: Conversion
  type: EntryType
}

export function ChangeKind({
  type,
  field,
  onDone,
  disabled,
}: {
  type: EntryType
  field: Field
  onDone: (type: EntryType) => void
  /** While other changes wait to be saved, because this saves at once. */
  disabled: boolean
}) {
  const { t } = useTranslation()
  const id = useId()
  const [open, setOpen] = useState(false)
  const [kind, setKind] = useState<Kind>()
  const convert = (apply: boolean) => (kind: Kind) =>
    send<Answer>('POST', `/types/${type.id}/fields/${field.id}/convert`, { kind, apply, marker: type.marker })
  const preview = useMutation({ mutationFn: convert(false) })
  const apply = useMutation({
    mutationFn: convert(true),
    onSuccess: answer => {
      setOpen(false)
      onDone(answer.type)
    },
  })
  const possible = kinds.filter(each => canConvert(field.kind, each) && (!field.running || canRun(each)))
  if (!possible.length) return null
  const found = preview.data?.conversion
  return (
    <Dialog
      open={open}
      onOpenChange={open => {
        setOpen(open)
        setKind(undefined)
        preview.reset()
        apply.reset()
      }}
    >
      <DialogTrigger render={<Button variant="outline" size="sm" />} disabled={disabled}>
        {t('convert.open')}
      </DialogTrigger>
      {disabled && <span className="text-sm text-muted-foreground">{t('convert.saveFirst')}</span>}
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="pe-8 leading-snug">{t('convert.title', { name: field.name })}</DialogTitle>
          <DialogDescription>{t('convert.now', { kind: t(`kinds.${field.kind}`) })}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-2">
          <label htmlFor={id} className="font-medium">
            {t('convert.to')}
          </label>
          <Select
            id={id}
            value={kind ?? ''}
            disabled={apply.isPending}
            onChange={({ target }) => {
              const kind = target.value as Kind
              setKind(kind)
              apply.reset()
              preview.mutate(kind)
            }}
          >
            <option value="" disabled>
              {t('convert.choose')}
            </option>
            {possible.map(each => (
              <option key={each} value={each}>
                {t(`kinds.${each}`)}
              </option>
            ))}
          </Select>
        </div>
        <div aria-live="polite" className="flex flex-col gap-3 empty:hidden">
          {found && <Outcome found={found} name={field.name} />}
        </div>
        <ProblemText error={preview.error ?? apply.error} />
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>{t('cancel')}</DialogClose>
          <Button disabled={!found || preview.isPending || apply.isPending} onClick={() => apply.mutate(kind!)}>
            {t('convert.apply')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function Outcome({ found: { fits, loses, fails, examples }, name }: { found: Conversion; name: string }) {
  const { t } = useTranslation()
  if (!fits && !loses && !fails) return <p>{t('convert.unused')}</p>
  return (
    <>
      <ul className="flex list-disc flex-col gap-1 ps-4">
        {fits > 0 && <li>{t('convert.fits', { count: fits })}</li>}
        {loses > 0 && <li>{t('convert.loses', { count: loses })}</li>}
        {fails > 0 && <li>{t('convert.fails', { count: fails })}</li>}
      </ul>
      {examples.length > 0 && (
        <>
          <p>{t('convert.kept', { name })}</p>
          <dl {...panel('list', 'overflow-hidden rounded-lg')}>
            {examples.map((each, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: they never change places, and two can be the same
              <div key={i} className="flex gap-3 px-3 py-2">
                <dt className="w-2/5 shrink-0 truncate font-medium">{each.entry || t('entry.untitled')}</dt>
                <dd className="min-w-0 flex-1 break-words text-muted-foreground">{each.value}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
    </>
  )
}

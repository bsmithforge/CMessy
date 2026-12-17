// Choosing the logo. It is drawn again as a small PNG first, so that any picture will do.

import { useMutation } from '@tanstack/react-query'
import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { ask, refreshAccess, send } from '../api.ts'
import { Button } from '../parts/button.tsx'
import { FieldError } from '../parts/field.tsx'
import { ProblemText } from '../parts/form.tsx'
import { Mark } from '../parts/mark.tsx'
import { panel } from '../parts/panel.tsx'
import { useMe } from '../screens/shell.tsx'

const longest = 512

class NoPicture extends Error {}

/** Leaves out whatever else was in the file, such as where a photo was taken or a script in a drawing. */
async function drawAgain(file: File): Promise<Blob> {
  const image = new Image()
  image.src = URL.createObjectURL(file)
  try {
    await image.decode()
    // Some drawings don't say how large they are.
    const [width, height] = [image.naturalWidth || longest, image.naturalHeight || longest]
    const most = longest / Math.max(width, height)
    const scale = file.type === 'image/svg+xml' ? most : Math.min(1, most)
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(width * scale))
    canvas.height = Math.max(1, Math.round(height * scale))
    canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
    const drawn = await new Promise<Blob | null>(done => canvas.toBlob(done, 'image/png'))
    if (drawn) return drawn
  } catch {
    // Said below.
  } finally {
    URL.revokeObjectURL(image.src)
  }
  throw new NoPicture()
}

export function Logo() {
  const { t } = useTranslation()
  const { look } = useMe()
  const picker = useRef<HTMLInputElement>(null)
  const { mutate, error, isPending, isSuccess } = useMutation({
    mutationFn: async (file: File | undefined) => {
      if (file) await ask('/brand/logo', { method: 'PUT', body: await drawAgain(file) })
      else await send('DELETE', '/brand/logo')
      await refreshAccess()
    },
  })
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-medium">{t('settings.logo')}</h2>
      <div className="flex flex-wrap items-center gap-4">
        <div {...panel('tile', 'flex min-w-16 items-center justify-center p-3')}>
          <Mark className="size-10" />
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            ref={picker}
            type="file"
            accept="image/*"
            hidden
            onChange={({ target }) => {
              const [file] = target.files ?? []
              target.value = ''
              if (file) mutate(file)
            }}
          />
          <Button variant="outline" disabled={isPending} focusableWhenDisabled onClick={() => picker.current?.click()}>
            {t('settings.chooseLogo')}
          </Button>
          {look.logo && (
            <Button variant="ghost" disabled={isPending} focusableWhenDisabled onClick={() => mutate(undefined)}>
              {t('settings.removeLogo')}
            </Button>
          )}
        </div>
      </div>
      <p className="max-w-prose text-sm text-muted-foreground">{t('settings.logoHint')}</p>
      {error instanceof NoPicture ? <FieldError>{t('settings.noPicture')}</FieldError> : <ProblemText error={error} />}
      <p role="status" className="text-sm text-muted-foreground empty:hidden">
        {isSuccess && t('saved')}
      </p>
    </section>
  )
}

// One cell of the grid, and the dialog that plans it. Each cell saves by itself, at once.

import { useMutation } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { localTime, momentAt } from '../../shared/fields/date.ts'
import type { Channel, Label, Release } from '../../shared/sending.ts'
import type { EntryType } from '../../shared/types.ts'
import { isAbout, queries, send } from '../api.ts'
import { Button } from '../parts/button.tsx'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '../parts/dialog.tsx'
import { FieldDescription, FieldLabel, Field as Row } from '../parts/field.tsx'
import { ProblemText } from '../parts/form.tsx'
import { Input } from '../parts/input.tsx'
import { SwitchRow } from '../parts/switch-row.tsx'
import { Textarea } from '../parts/textarea.tsx'
import { useMe } from '../screens/shell.tsx'
import { formatTime, languageName } from '../text/format.ts'
import { channelName } from './channels.tsx'
import { CopyForPosting, MarkSent, SendList } from './sends.tsx'

export function Cell({
  entry,
  type,
  channel,
  release,
  label,
  said,
  rowName,
  mayPlan,
  mayWrite,
}: {
  entry: string
  type: EntryType
  channel: Channel
  release: Release
  label: Label
  said: string
  /** The language of the row, when there is more than one. */
  rowName: string
  mayPlan: boolean
  mayWrite: boolean
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const name = channelName(channel)
  const title = rowName ? t('sending.cellTitle', { channel: name, language: rowName }) : name
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button
            variant="outline"
            size="sm"
            data-label={label.is}
            aria-label={t('sending.cell', { name: title, label: said })}
            className="h-auto min-h-8 w-full min-w-24 justify-start px-2 py-1 text-start font-normal whitespace-normal data-[label=due]:font-semibold data-[label=not_going]:text-muted-foreground"
          />
        }
      >
        {said}
      </DialogTrigger>
      {/* It opens from inside the entry's own form, which mustn't be sent with it. */}
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto" onSubmit={event => event.stopPropagation()}>
        <DialogHeader>
          <DialogTitle className="pe-8 leading-snug break-words">{title}</DialogTitle>
        </DialogHeader>
        {open && (
          <div className="flex flex-col gap-5">
            {mayPlan && <MarkSent entry={entry} type={type} channel={channel} release={release} />}
            <SendList entry={entry} type={type} channel={channel} release={release} mayPlan={mayPlan} />
            <CopyForPosting entry={entry} type={type} channel={channel} release={release} />
            {(mayPlan || mayWrite) && (
              <div className="border-t pt-4">
                {/* Marking it sent clears its plan, so the form starts again from what is there now. */}
                <Plan
                  key={release.marker}
                  entry={entry}
                  channel={channel}
                  release={release}
                  mayPlan={mayPlan}
                  mayWrite={mayWrite}
                  onDone={() => setOpen(false)}
                />
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

function Plan({
  entry,
  channel,
  release,
  mayPlan,
  mayWrite,
  onDone,
}: {
  entry: string
  channel: Channel
  release: Release
  mayPlan: boolean
  mayWrite: boolean
  onDone: () => void
}) {
  const { t } = useTranslation()
  const id = useId()
  const { timeZone } = useMe()
  const { planned } = release
  const [going, setGoing] = useState(release.going)
  const [day, setDay] = useState(planned?.day ?? '')
  const [time, setTime] = useState(planned?.at ? localTime(planned.at, timeZone).slice(11, 16) : '')
  const [hold, setHold] = useState(release.hold)
  const [text, setText] = useState(release.text ?? '')
  const save = useMutation({
    mutationFn: () =>
      send('PATCH', `/entries/${entry}/releases/${release.language}/${channel.id}`, {
        marker: release.marker,
        ...(mayPlan
          ? { going, hold, planned: !going || !day ? null : time ? momentAt(`${day} ${time}`, timeZone) : day }
          : {}),
        ...(mayWrite ? { text: text.trim() ? text : null } : {}),
      }),
    onSuccess: onDone,
    onSettled: () => queries.invalidateQueries({ queryKey: ['releases', entry] }),
  })
  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={event => {
        event.preventDefault()
        save.mutate()
      }}
    >
      {mayPlan && (
        <>
          <SwitchRow
            label={t('sending.going')}
            hint={t('sending.goingHint', { name: channelName(channel) })}
            checked={going}
            onChange={setGoing}
          />
          {going && (
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1 text-sm font-medium">{t('sending.plannedFor')}</legend>
              <div className="flex flex-wrap items-end gap-3">
                <Row className="w-auto">
                  <FieldLabel htmlFor={`${id}-day`} className="font-normal">
                    {t('sending.day')}
                  </FieldLabel>
                  <Input id={`${id}-day`} type="date" value={day} onChange={({ target }) => setDay(target.value)} />
                </Row>
                <Row className="w-auto">
                  <FieldLabel htmlFor={`${id}-time`} className="font-normal">
                    {t('sending.time')}
                  </FieldLabel>
                  <Input
                    id={`${id}-time`}
                    type="time"
                    value={time}
                    disabled={!day}
                    onChange={({ target }) => setTime(target.value)}
                  />
                </Row>
                {day && (
                  <Button
                    variant="ghost"
                    onClick={() => {
                      setDay('')
                      setTime('')
                    }}
                  >
                    {t('sending.noPlan')}
                  </Button>
                )}
              </div>
              <p className="text-sm text-muted-foreground">{t('sending.plannedHint')}</p>
            </fieldset>
          )}
          {going && (
            <SwitchRow label={t('sending.hold')} hint={t('sending.holdHint')} checked={hold} onChange={setHold} />
          )}
        </>
      )}
      {mayWrite && (
        <Row>
          <FieldLabel htmlFor={`${id}-text`}>{t('sending.text', { name: channelName(channel) })}</FieldLabel>
          <Textarea
            id={`${id}-text`}
            lang={release.language}
            value={text}
            maxLength={100_000}
            aria-describedby={`${id}-text-hint`}
            onChange={({ target }) => setText(target.value)}
          />
          <FieldDescription id={`${id}-text-hint`}>
            {t('sending.textHint', { language: languageName(release.language) })}
          </FieldDescription>
        </Row>
      )}
      {release.changed && (
        <p className="text-sm text-muted-foreground">
          {t('sending.changedBy', { name: release.changed.by.name, when: formatTime(release.changed.at) })}
        </p>
      )}
      <ProblemText error={save.error} />
      {isAbout(save.error, 'changed') && <p className="text-sm">{t('sending.lookAgain')}</p>}
      <Button type="submit" size="lg" className="self-start" disabled={save.isPending} focusableWhenDisabled>
        {t('save')}
      </Button>
    </form>
  )
}

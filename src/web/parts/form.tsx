// Forms: sending them, and showing what went wrong beside the field it is about.

import { useMutation } from '@tanstack/react-query'
import type { TFunction } from 'i18next'
import { EyeIcon, EyeOffIcon } from 'lucide-react'
import { createContext, type ReactNode, useContext, useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { type Problem, Refused } from '../../shared/errors.ts'
import { leastPassword } from '../../shared/people.ts'
import { Button } from './button.tsx'
import { Field, FieldDescription, FieldError, FieldLabel } from './field.tsx'
import { Input } from './input.tsx'

export const problemsIn = (error: unknown): Problem[] =>
  error instanceof Refused ? error.problems : error ? [{ code: 'not_ready', message: '' }] : []

/** Our own words for a problem. The server's are only for one we don't know. */
export function problemText(t: TFunction, { code, field, message, least, most, minutes }: Problem) {
  // The names are put together here, so their spelling can't be checked in advance.
  const names = [`problems.${code}_${field}`, `problems.${code}`] as unknown as 'problems.unexpected'
  return t(names, { defaultValue: message, least, most, count: minutes ?? 0 })
}

/** Shows why something failed, when it isn't about one field. */
export function ProblemText({ error, except = [] }: { error: unknown; except?: string[] }) {
  const { t } = useTranslation()
  const general = problemsIn(error).filter(each => !each.field || !except.includes(each.field))
  return <FieldError errors={general.map(each => ({ message: problemText(t, each) }))} />
}

const FormProblems = createContext<Problem[]>([])

/** A form that sends its text fields by name. After a refusal, the first field to fix gets the focus. */
export function Form({
  onSend,
  fields,
  submit,
  children,
  className = '',
  inDialog = false,
}: {
  onSend: (values: Record<string, string>, form: HTMLFormElement) => Promise<unknown>
  /** The fields that show their own problems. Any others appear above the button. */
  fields: string[]
  submit: string
  children?: ReactNode
  className?: string
  /** Keeps the button in view while a long form scrolls behind it. */
  inDialog?: boolean
}) {
  const form = useRef<HTMLFormElement>(null)
  const { mutate, error, isPending } = useMutation({
    mutationFn: (values: Record<string, string>) => onSend(values, form.current!),
  })
  useEffect(() => {
    if (error) form.current?.querySelector<HTMLElement>('[aria-invalid=true]')?.focus()
  }, [error])
  return (
    <form
      ref={form}
      noValidate
      className={`flex flex-col gap-5 ${className}`}
      onSubmit={event => {
        event.preventDefault()
        if (!isPending) mutate(Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>)
      }}
    >
      <FormProblems value={problemsIn(error)}>{children}</FormProblems>
      <div
        {...(inDialog ? { 'data-slot': 'dialog-footer' } : {})}
        className={`flex flex-col items-start gap-3 ${inDialog ? 'sticky -bottom-4 -mx-4 -mb-4 border-t bg-popover p-4' : ''}`}
      >
        <ProblemText error={error} except={fields} />
        <Button type="submit" size="lg" disabled={isPending} focusableWhenDisabled>
          {submit}
        </Button>
      </div>
    </form>
  )
}

interface TextFieldProps extends React.ComponentProps<'input'> {
  name: string
  label: string
  hint?: ReactNode
}

export function TextField({ name, label, hint, ...props }: TextFieldProps) {
  return (
    <Labelled name={name} label={label} hint={hint}>
      {field => <Input {...field} {...props} />}
    </Labelled>
  )
}

/** Tells password managers whose password a form is about. It isn't shown or sent. */
export const AccountName = ({ email }: { email: string }) => (
  <input hidden readOnly type="text" autoComplete="username" value={email} />
)

/** A password that can be shown, because typing one blindly leads to mistakes. */
export function PasswordField({ isNew, hint, ...props }: TextFieldProps & { isNew?: boolean }) {
  const { t } = useTranslation()
  const [shown, setShown] = useState(false)
  const Icon = shown ? EyeOffIcon : EyeIcon
  const unsafe = window.isSecureContext ? undefined : t('form.notPrivate')
  return (
    <Labelled {...props} hint={hint ?? (isNew ? t('form.newPassword', { least: leastPassword }) : undefined)}>
      {field => (
        <>
          <div className="relative">
            <Input
              {...field}
              type={shown ? 'text' : 'password'}
              autoComplete={isNew ? 'new-password' : 'current-password'}
              className="pe-9"
            />
            <Button
              variant="ghost"
              size="icon-sm"
              className="absolute end-0.5 top-0.5 text-muted-foreground"
              aria-label={t('form.showPassword')}
              aria-pressed={shown}
              onClick={() => setShown(!shown)}
            >
              <Icon />
            </Button>
          </div>
          {unsafe && <p className="text-sm text-destructive">{unsafe}</p>}
        </>
      )}
    </Labelled>
  )
}

interface FieldProps {
  id: string
  name: string
  'aria-invalid'?: true
  'aria-describedby'?: string
}

function Labelled({
  name,
  label,
  hint,
  children,
}: {
  name: string
  label: string
  hint?: ReactNode
  children: (field: FieldProps) => ReactNode
}) {
  const { t } = useTranslation()
  const id = useId()
  const problem = useContext(FormProblems).find(each => each.field === name)
  const described = [hint && `${id}-hint`, problem && `${id}-problem`].filter(Boolean).join(' ')
  return (
    <Field {...(problem ? { 'data-invalid': true } : {})}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      {children({
        id,
        name,
        ...(problem ? { 'aria-invalid': true } : {}),
        ...(described ? { 'aria-describedby': described } : {}),
      })}
      {problem && <FieldError id={`${id}-problem`}>{problemText(t, problem)}</FieldError>}
      {hint && <FieldDescription id={`${id}-hint`}>{hint}</FieldDescription>}
    </Field>
  )
}

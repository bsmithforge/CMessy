// Chooses what someone may do: a role to start from, then anything different for this person.

import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { type Access, can, covers, levels, permissions, roles, startingAccess } from '../../shared/access.ts'
import { Button } from './button.tsx'
import { Field, FieldContent, FieldDescription, FieldLabel } from './field.tsx'
import { RadioGroup, RadioGroupItem } from './radio-group.tsx'
import { Switch } from './switch.tsx'

/** What differs from the role this access started from. */
const differences = ({ role, usual, permissions: own }: Access) => ({
  usual: usual !== startingAccess[role].usual,
  permissions: permissions.filter(each => own.includes(each) !== startingAccess[role].permissions.includes(each)),
})

/** The role in words, and whether anything was changed for this person. */
export function RoleName({ access }: { access: Access }) {
  const { t } = useTranslation()
  const { usual, permissions } = differences(access)
  const role = t(`roles.${access.role}`)
  return usual || permissions.length ? t('access.roleChanged', { role }) : role
}

export function AccessEditor({
  mine,
  value,
  onChange,
  disabled = false,
}: {
  /** The access of whoever is choosing. They can't give more. */
  mine: Access
  value: Access
  onChange: (access: Access) => void
  disabled?: boolean
}) {
  const { t } = useTranslation()
  const id = useId()
  const isOwner = value.role === 'owner'
  const different = differences(value)
  const changed = different.usual || different.permissions.length > 0
  const changedMark = <span className="text-xs font-normal text-muted-foreground">{t('access.changed')}</span>

  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby={`${id}-role`} className="flex flex-col gap-2">
        <h3 id={`${id}-role`} className="text-sm font-medium">
          {t('access.role')}
        </h3>
        <RadioGroup
          aria-labelledby={`${id}-role`}
          className="sm:grid-cols-2"
          value={value.role}
          onValueChange={role => onChange(startingAccess[role])}
          disabled={disabled}
        >
          {roles.map(role => {
            const tooMuch = !covers(mine, startingAccess[role])
            return (
              <FieldLabel key={role} htmlFor={`${id}-${role}`}>
                <Field orientation="horizontal" data-disabled={disabled || tooMuch}>
                  <FieldContent>
                    {t(`roles.${role}`)}
                    <FieldDescription>{t(`roles.${role}Hint`)}</FieldDescription>
                  </FieldContent>
                  <RadioGroupItem id={`${id}-${role}`} value={role} disabled={tooMuch} />
                </Field>
              </FieldLabel>
            )
          })}
        </RadioGroup>
      </section>

      {isOwner ? (
        <p className="text-sm text-muted-foreground">{t('access.ownerHasAll')}</p>
      ) : (
        <>
          <section aria-labelledby={`${id}-usual`} className="flex flex-col gap-2">
            <h3 id={`${id}-usual`} className="flex items-baseline gap-2 text-sm font-medium">
              {t('access.usual')}
              {different.usual && changedMark}
            </h3>
            <RadioGroup
              aria-labelledby={`${id}-usual`}
              className="sm:grid-cols-3"
              value={value.usual}
              onValueChange={usual => onChange({ ...value, usual })}
              disabled={disabled}
            >
              {levels.map(usual => {
                const tooMuch = !covers(mine, { ...value, usual, permissions: [] })
                return (
                  <FieldLabel key={usual} htmlFor={`${id}-${usual}`}>
                    <Field orientation="horizontal" data-disabled={disabled || tooMuch}>
                      <FieldContent>
                        {t(`levels.${usual}`)}
                        <FieldDescription>{t(`levels.${usual}Hint`)}</FieldDescription>
                      </FieldContent>
                      <RadioGroupItem id={`${id}-${usual}`} value={usual} disabled={tooMuch} />
                    </Field>
                  </FieldLabel>
                )
              })}
            </RadioGroup>
          </section>

          <section aria-labelledby={`${id}-also`} className="flex flex-col gap-3">
            <h3 id={`${id}-also`} className="text-sm font-medium">
              {t('access.also')}
            </h3>
            {permissions.map(each => {
              const on = value.permissions.includes(each)
              const tooMuch = !can(mine, each)
              return (
                <Field key={each} orientation="horizontal" data-disabled={disabled || tooMuch}>
                  <FieldContent>
                    <FieldLabel htmlFor={`${id}-${each}`} className="items-baseline">
                      {t(`permissions.${each}`)}
                      {different.permissions.includes(each) && changedMark}
                    </FieldLabel>
                    <FieldDescription id={`${id}-${each}-hint`}>{t(`permissions.${each}Hint`)}</FieldDescription>
                  </FieldContent>
                  <Switch
                    id={`${id}-${each}`}
                    aria-describedby={`${id}-${each}-hint`}
                    checked={on}
                    disabled={disabled || tooMuch}
                    onCheckedChange={checked =>
                      onChange({
                        ...value,
                        permissions: permissions.filter(one =>
                          one === each ? checked : value.permissions.includes(one),
                        ),
                      })
                    }
                  />
                </Field>
              )
            })}
          </section>
        </>
      )}

      {changed && !disabled && covers(mine, startingAccess[value.role]) && (
        <Button variant="outline" className="self-start" onClick={() => onChange(startingAccess[value.role])}>
          {t('access.startAgain', { role: t(`roles.${value.role}`) })}
        </Button>
      )}
    </div>
  )
}

// Who can see a type: everyone as usual, or only the people who were picked.

import { useMutation, useQuery } from '@tanstack/react-query'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { type Access, can, levelOn } from '../../shared/access.ts'
import type { List, Member } from '../../shared/people.ts'
import type { EntryType } from '../../shared/types.ts'
import { ask, queries, send } from '../api.ts'
import { LevelSelect } from '../parts/access-editor.tsx'
import { Field, FieldContent, FieldDescription, FieldLabel } from '../parts/field.tsx'
import { ProblemText } from '../parts/form.tsx'
import { panel } from '../parts/panel.tsx'
import { RadioGroup, RadioGroupItem } from '../parts/radio-group.tsx'
import { useMe } from '../screens/shell.tsx'

export function Who({
  type,
  closed,
  onChange,
}: {
  /** As it was last saved, or nothing if it is new. */
  type: EntryType | undefined
  closed: boolean
  onChange: (closed: boolean) => void
}) {
  const { t } = useTranslation()
  const id = useId()
  const { access } = useMe()
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <h2 id={id} className="font-medium">
        {t('type.who')}
      </h2>
      <RadioGroup
        aria-labelledby={id}
        className="sm:grid-cols-2"
        value={closed}
        onValueChange={closed => onChange(closed)}
      >
        {([false, true] as const).map(each => {
          const name = each ? 'private' : 'open'
          return (
            <FieldLabel key={name} htmlFor={`${id}-${name}`} className="bg-card">
              <Field orientation="horizontal">
                <FieldContent>
                  {t(`type.${name}`)}
                  <FieldDescription>{t(`type.${name}Hint`)}</FieldDescription>
                </FieldContent>
                <RadioGroupItem id={`${id}-${name}`} value={each} />
              </Field>
            </FieldLabel>
          )
        })}
      </RadioGroup>
      {type?.private && !closed && <p className="text-sm font-medium">{t('type.opening', { name: type.plural })}</p>}
      {closed &&
        (!can(access, 'people') ? (
          <p className="text-sm text-muted-foreground">{t('type.askToShare')}</p>
        ) : type?.private ? (
          <Picked type={type} mine={access} />
        ) : (
          <p className="text-sm text-muted-foreground">{t('type.pickLater')}</p>
        ))}
    </section>
  )
}

/** Everyone, with what they can do with this type. Changes are saved at once. */
function Picked({ type, mine }: { type: EntryType; mine: Access }) {
  const { t } = useTranslation()
  const id = useId()
  const { data, error } = useQuery({
    queryKey: ['people', 'everyone'],
    queryFn: async () => {
      const everyone: Member[] = []
      for (let next: string | null = ''; next !== null; ) {
        const page: List<Member> = await ask(`/members?limit=100&after=${next}`)
        everyone.push(...page.items)
        next = page.next
      }
      return everyone
    },
  })
  const change = useMutation({
    mutationFn: ({ id, marker, access }: Member) => send('PATCH', `/members/${id}`, { access, marker }),
    onSettled: () => queries.invalidateQueries({ queryKey: ['people'] }),
  })
  if (!data) return <ProblemText error={error} />
  return (
    <>
      <ul {...panel('list')}>
        {data.map(member => (
          <li key={member.id} className="flex items-center gap-3 px-3 py-2 text-sm">
            <label htmlFor={`${id}-${member.id}`} className="min-w-0 flex-1 truncate">
              {member.name}
            </label>
            {member.canChange && member.access.role !== 'owner' ? (
              <LevelSelect
                id={`${id}-${member.id}`}
                className="w-36 shrink-0"
                mine={mine}
                access={member.access}
                type={type}
                disabled={change.isPending}
                onChange={access => change.mutate({ ...member, access })}
              />
            ) : (
              <span id={`${id}-${member.id}`} className="px-2.5 text-muted-foreground">
                {member.access.role === 'owner' ? t('type.always') : t(`levels.${levelOn(member.access, type)}`)}
              </span>
            )}
          </li>
        ))}
      </ul>
      <ProblemText error={change.error} />
    </>
  )
}

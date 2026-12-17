// Every kind of widget. Adding one takes a file that shows it, and a line here and in src/shared/home.ts.

import type { ComponentType } from 'react'
import { useTranslation } from 'react-i18next'
import type { Widget, WidgetKind } from '../../shared/home.ts'
import { useTypes } from '../api.ts'
import { ListWidget, useAllViews } from './list.tsx'
import { RecentWidget } from './recent.tsx'

export type Of<K extends WidgetKind> = Extract<Widget, { kind: K }>

export const shows: { [K in WidgetKind]: ComponentType<{ widget: Of<K> }> } = {
  list: ListWidget,
  recent: RecentWidget,
}

/** Something that can be put on a home screen. Those with the same "group" belong together. */
export interface Choice {
  name: string
  group?: string
  widget: Widget
}

/** Whatever this person could have on their home screen, each by a name of its own. */
export function useChoices(): Choice[] {
  const { t } = useTranslation()
  const { data: types = [] } = useTypes()
  const { data: views = [] } = useAllViews()
  return [
    { name: t('home.recent'), widget: { id: 'recent', kind: 'recent' } },
    ...types.flatMap((type): Choice[] => [
      { name: type.plural, group: type.plural, widget: { id: type.id, kind: 'list', type: type.id } },
      ...views
        .filter(each => each.type === type.id)
        .map(view => ({
          name: t('home.viewOf', { name: view.name, type: type.plural }),
          group: type.plural,
          widget: { id: view.id, kind: 'list' as const, type: type.id, view: view.id },
        })),
    ]),
  ]
}

// Every address in the interface, and its screen.

import { createRootRoute, createRoute, createRouter, lazyRouteComponent } from '@tanstack/react-router'
import { isShape, type Shape } from '../shared/views.ts'
import { isTemplate, type Template } from './builder/templates.ts'
import { Account } from './screens/account.tsx'
import { EditType } from './screens/edit-type.tsx'
import { EntryScreen } from './screens/entry.tsx'
import { Home } from './screens/home.tsx'
import { OpenLink } from './screens/link.tsx'
import { NewType } from './screens/new-type.tsx'
import { People } from './screens/people.tsx'
import { PersonScreen } from './screens/person.tsx'
import { SearchScreen } from './screens/search.tsx'
import { NotFound, Shell } from './screens/shell.tsx'
import { TrashScreen, TypeScreen } from './screens/type.tsx'

interface ListAddress {
  /** A saved view, by its ID. */
  view?: string
  /** What was changed about it, or about the usual list. */
  shape?: Shape
  text?: string
}

const root = createRootRoute()
const inside = createRoute({ getParentRoute: () => root, id: 'inside', component: Shell })

const join = createRoute({ getParentRoute: () => root, path: '/join', component: OpenLink })
const newPassword = createRoute({ getParentRoute: () => root, path: '/new-password', component: OpenLink })
const home = createRoute({ getParentRoute: () => inside, path: '/', component: Home })
const people = createRoute({ getParentRoute: () => inside, path: '/members', component: People })
const person = createRoute({ getParentRoute: () => inside, path: '/members/$id', component: PersonScreen })
const account = createRoute({ getParentRoute: () => inside, path: '/account', component: Account })
const newType = createRoute({
  getParentRoute: () => inside,
  path: '/types/new',
  component: NewType,
  // Choosing a starting point has its own address, so the back button returns to the choice.
  validateSearch: ({ from }: { from?: unknown }): { from?: Template } => (isTemplate(from) ? { from } : {}),
})
const editType = createRoute({ getParentRoute: () => inside, path: '/types/$id', component: EditType })
const type = createRoute({
  getParentRoute: () => inside,
  path: '/t/$key',
  component: TypeScreen,
  // In the address, so that the back button and a copied link bring back the same list.
  validateSearch: ({ view, shape, text }: Record<string, unknown>): ListAddress => ({
    ...(typeof view === 'string' ? { view } : {}),
    ...(isShape(shape) ? { shape } : {}),
    ...(text === undefined ? {} : { text: String(text) }),
  }),
})
const search = createRoute({
  getParentRoute: () => inside,
  path: '/search',
  component: SearchScreen,
  validateSearch: ({ text }: { text?: unknown }): { text?: string } =>
    text === undefined ? {} : { text: String(text) },
})
const trash = createRoute({ getParentRoute: () => inside, path: '/t/$key/trash', component: TrashScreen })
const entry = createRoute({
  getParentRoute: () => inside,
  path: '/entries/$id',
  component: EntryScreen,
  // Only for a new one: the key of its type.
  validateSearch: ({ type }: { type?: unknown }): { type?: string } => (typeof type === 'string' ? { type } : {}),
})
const anythingElse = createRoute({ getParentRoute: () => inside, path: '$', component: NotFound })

const always = [
  join,
  newPassword,
  inside.addChildren([home, people, person, account, newType, editType, type, trash, search, entry, anythingElse]),
] as const

/** Every part of the interface on one page. Left out of the built app. */
const parts = import.meta.env.DEV
  ? [
      createRoute({
        getParentRoute: () => root,
        path: '/parts',
        component: lazyRouteComponent(() => import('./screens/parts.tsx')),
      }),
    ]
  : []

export const router = createRouter({
  routeTree: root.addChildren([...always, ...parts]),
  scrollRestoration: true,
})

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}

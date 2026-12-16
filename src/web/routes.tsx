// Every address in the interface, and its screen.

import { createRootRoute, createRoute, createRouter, lazyRouteComponent } from '@tanstack/react-router'
import { Account } from './screens/account.tsx'
import { Home } from './screens/home.tsx'
import { OpenLink } from './screens/link.tsx'
import { People } from './screens/people.tsx'
import { PersonScreen } from './screens/person.tsx'
import { NotFound, Shell } from './screens/shell.tsx'

const root = createRootRoute()
const inside = createRoute({ getParentRoute: () => root, id: 'inside', component: Shell })

const join = createRoute({ getParentRoute: () => root, path: '/join', component: OpenLink })
const newPassword = createRoute({ getParentRoute: () => root, path: '/new-password', component: OpenLink })
const home = createRoute({ getParentRoute: () => inside, path: '/', component: Home })
const people = createRoute({ getParentRoute: () => inside, path: '/people', component: People })
const person = createRoute({ getParentRoute: () => inside, path: '/people/$id', component: PersonScreen })
const account = createRoute({ getParentRoute: () => inside, path: '/account', component: Account })
const anythingElse = createRoute({ getParentRoute: () => inside, path: '$', component: NotFound })

const always = [join, newPassword, inside.addChildren([home, people, person, account, anythingElse])] as const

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

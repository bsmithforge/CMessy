// Who may do what. The server decides with these rules, and the interface uses them
// to show only what a person can choose.

/** What someone can do with the entries of a type. Each level includes the ones before it. */
export const levels = ['none', 'view', 'edit'] as const
export type Level = (typeof levels)[number]

/** Everything else. More arrive together with the features they are for. */
export const permissions = ['types', 'purge', 'people', 'settings', 'send'] as const
export type Permission = (typeof permissions)[number]

export const roles = ['owner', 'admin', 'editor', 'viewer'] as const
export type Role = (typeof roles)[number]

export interface Access {
  /** Where this person's access started from. Only "owner" means something by itself. */
  role: Role
  /** For every open type. Private types ignore it. */
  usual: Level
  permissions: Permission[]
  /** Types where this person's level isn't the usual one, by ID. */
  types: Record<string, Level>
}

/** The part of a type that decides who can see it. */
export interface Openness {
  id: string
  private: boolean
}

const everything: Omit<Access, 'role'> = { usual: 'edit', permissions: [...permissions], types: {} }

/** What each role starts with. Anything can then be changed for one person. */
export const startingAccess: Record<Role, Access> = {
  owner: { role: 'owner', ...everything },
  admin: { role: 'admin', ...everything },
  editor: { role: 'editor', usual: 'edit', permissions: ['send'], types: {} },
  viewer: { role: 'viewer', usual: 'view', permissions: [], types: {} },
}

/** Puts access in one standard form. An Owner always has everything. */
export const tidyAccess = ({ role, usual, permissions: own, types = {} }: Access): Access =>
  role === 'owner'
    ? startingAccess.owner
    : { role, usual, permissions: permissions.filter(each => own.includes(each)), types }

export const can = (access: Access, permission: Permission) =>
  access.role === 'owner' || access.permissions.includes(permission)

/** What someone can do with the entries of one type. */
export const levelOn = (access: Access, type: Openness): Level =>
  access.role === 'owner' ? 'edit' : (access.types[type.id] ?? (type.private ? 'none' : access.usual))

export const atLeast = (mine: Level, needed: Level) => levels.indexOf(mine) >= levels.indexOf(needed)

/**
 * Whether one person has everything another has, given every type there is.
 * Nobody can give, or change, more than they have.
 */
export const covers = (mine: Access, theirs: Access, types: Openness[]) =>
  mine.role === 'owner' ||
  (theirs.role !== 'owner' &&
    atLeast(mine.usual, theirs.usual) &&
    theirs.permissions.every(each => can(mine, each)) &&
    types.every(type => atLeast(levelOn(mine, type), levelOn(theirs, type))))

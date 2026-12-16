// Who may do what. The server decides with these rules, and the interface uses them
// to show only what a person can choose.

/** What someone can do with the entries of a type. Each level includes the ones before it. */
export const levels = ['none', 'view', 'edit'] as const
export type Level = (typeof levels)[number]

/** Everything else. More arrive together with the features they are for. */
export const permissions = ['types', 'purge', 'people', 'settings'] as const
export type Permission = (typeof permissions)[number]

export const roles = ['owner', 'admin', 'editor', 'viewer'] as const
export type Role = (typeof roles)[number]

export interface Access {
  /** Where this person's access started from. Only "owner" means something by itself. */
  role: Role
  usual: Level
  permissions: Permission[]
}

const everything: Omit<Access, 'role'> = { usual: 'edit', permissions: [...permissions] }

/** What each role starts with. Anything can then be changed for one person. */
export const startingAccess: Record<Role, Access> = {
  owner: { role: 'owner', ...everything },
  admin: { role: 'admin', ...everything },
  editor: { role: 'editor', usual: 'edit', permissions: [] },
  viewer: { role: 'viewer', usual: 'view', permissions: [] },
}

/** Puts access in one standard form. An Owner always has everything. */
export const tidyAccess = (access: Access): Access =>
  access.role === 'owner'
    ? startingAccess.owner
    : { ...access, permissions: permissions.filter(each => access.permissions.includes(each)) }

export const can = (access: Access, permission: Permission) =>
  access.role === 'owner' || access.permissions.includes(permission)

/** Whether one person has everything another has. Nobody can give, or change, more than they have. */
export const covers = (mine: Access, theirs: Access) =>
  mine.role === 'owner' ||
  (theirs.role !== 'owner' &&
    levels.indexOf(mine.usual) >= levels.indexOf(theirs.usual) &&
    theirs.permissions.every(each => can(mine, each)))

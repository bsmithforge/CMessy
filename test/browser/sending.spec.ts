import { expect, type Page, test } from '@playwright/test'
import { addEntry, addType, invite, openAsOwner, removeOthers, removeTypes } from './people.ts'

test.beforeEach(async ({ page }) => {
  await openAsOwner(page)
  // The install may have been set up in another zone. The days below are worked out in Paris.
  const { marker } = await (await page.request.get('/api/v1/brand')).json()
  await page.request.patch('/api/v1/brand', {
    data: { marker, name: 'Harbour', timeZone: 'Europe/Paris', color: null, versions: 50 },
  })
  await page.setViewportSize({ width: 1280, height: 900 })
})
test.afterEach(async ({ page }) => {
  await page.request.put('/api/v1/languages', { data: { languages: ['en'], language: 'en' } })
  await removeTypes(page)
  await removeOthers(page)
})

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const name = { name: 'Name', kind: 'text', title: true }
/** A day in the place's time zone (Paris), some days from now. */
const day = (plus: number) => {
  const date = new Date(Date.now() + plus * 86_400_000)
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(date)
}

async function addChannel(page: Page, data: { name: string }) {
  // A removed channel keeps its name, so the next test brings it back instead.
  const all = (await (await page.request.get('/api/v1/channels')).json()).items
  const old = all.find((each: { name: string }) => each.name === data.name)
  if (old) {
    const back = await page.request.patch(`/api/v1/channels/${old.id}`, {
      data: { marker: old.marker, removed: false, languages: [], formatted: true },
    })
    expect(back.status(), await back.text()).toBe(200)
    return back.json()
  }
  const answer = await page.request.post('/api/v1/channels', { data })
  expect(answer.status(), await answer.text()).toBe(201)
  return answer.json()
}
async function hideChannels(page: Page) {
  const { items } = await (await page.request.get('/api/v1/channels')).json()
  for (const each of items)
    if (!each.removed)
      await page.request.patch(`/api/v1/channels/${each.id}`, { data: { marker: each.marker, removed: true } })
}
test.afterEach(({ page }) => hideChannels(page))

async function addPosts(page: Page, extra: object = {}) {
  return addType(page, { name: 'Post', plural: 'Posts', fields: [name, { name: 'Body', kind: 'long_text' }], ...extra })
}
const cell = (page: Page, label: string | RegExp) => page.getByRole('button', { name: label })

// This test comes first on purpose: once a channel exists, even a removed one, the list shows in the settings.
test('a type without Sending shows nothing about channels or sending, to anyone', async ({ page }) => {
  // Channels can only be removed, and the settings still show removed ones. So this file runs before any other that
  // makes channels: theirs are named to sort after it.
  const type = await addType(page, { name: 'Note', plural: 'Notes', fields: [name] })
  const entry = await addEntry(page, type, { name: 'Hello' })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Home' })).toBeVisible()
  for (const path of ['/', '/settings', '/members', `/entries/${entry.id}`, `/types/${type.id}`, '/t/note']) {
    await page.goto(path)
    await expect(page.getByRole('main')).toBeVisible()
    await expect(page.locator('body')).not.toContainText(/channel/i)
    await expect(page.locator('body')).not.toContainText('Where it goes')
    await expect(page.locator('body')).not.toContainText('Plan, hold and record sends')
  }
  await page.goto(`/types/${type.id}`)
  await expect(page.getByRole('switch', { name: 'Sent somewhere' })).not.toBeChecked()
  await expect(page.getByText('Where entries usually go')).toHaveCount(0)
  // The invitation form doesn't offer the permission either.
  await page.goto('/members')
  await button(page, 'Invite someone').click()
  await expect(page.getByRole('switch', { name: 'Manage members' })).toBeVisible()
  await expect(page.getByRole('switch', { name: 'Plan, hold and record sends' })).toHaveCount(0)
  await page.keyboard.press('Escape')
})

test('adds and orders channels from the type builder, then changes them in the settings', async ({ page }) => {
  await page.request.put('/api/v1/languages', { data: { languages: ['en', 'fr'], language: 'en' } })
  await page.goto('/')
  await page.getByRole('main').getByRole('link', { name: 'Add a type' }).click()
  await page.getByRole('link', { name: 'Blank' }).click()
  await page.keyboard.type('Article')
  await page.getByRole('switch', { name: 'Sent somewhere' }).click()
  await expect(page.getByText('Where entries usually go')).toBeVisible()
  for (const channel of ['Blog', 'Newsletter']) {
    await button(page, 'New channel').click()
    await page.getByRole('dialog').getByLabel('Name of the channel', { exact: true }).fill(channel)
    await page.getByRole('dialog').getByRole('button', { name: 'Add the channel' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
  }
  await expect(button(page, 'Take Blog away from this type')).toBeVisible()
  await expect(button(page, 'Take Newsletter away from this type')).toBeVisible()
  // Put Newsletter first, by keyboard.
  await button(page, 'Move Newsletter').focus()
  await page.keyboard.press('ArrowUp')
  await expect(page.getByText('Newsletter is now 1 of 2')).toBeAttached()
  await button(page, 'Add this type').click()
  await expect(page.getByRole('heading', { name: 'Articles' })).toBeVisible()
  const types = await (await page.request.get('/api/v1/types')).json()
  const saved = types.items.find((each: { name: string }) => each.name === 'Article')
  const channels = (await (await page.request.get('/api/v1/channels')).json()).items
  const nameOf = (id: string) => channels.find((each: { id: string }) => each.id === id).name
  expect(saved.sending).toBe(true)
  expect(saved.channels.map((each: { id: string }) => nameOf(each.id))).toEqual(['Newsletter', 'Blog'])

  // The settings list the channels. Change a name, limit to French, make one plain, remove and bring back.
  await page.goto('/settings')
  const list = page.getByRole('region', { name: 'Channels' })
  await expect(list).toContainText('Blog')
  await expect(list).toContainText('Newsletter')
  await button(page, 'Change Blog').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Name of the channel', { exact: true }).fill('Journal')
  await dialog.getByRole('checkbox', { name: 'English' }).uncheck()
  await dialog.getByRole('switch', { name: 'Takes formatted text' }).click()
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(dialog).toHaveCount(0)
  const row = list.getByRole('listitem').filter({ hasText: 'Journal' })
  await expect(row).toContainText('Only French')
  await expect(row).toContainText('Plain text')
  await button(page, 'Remove Journal').click()
  await expect(list.getByRole('heading', { name: 'Removed' })).toBeVisible()
  await button(page, 'Bring back Journal').click()
  await expect(list.getByRole('heading', { name: 'Removed' })).toHaveCount(0)
  await expect(button(page, 'Remove Journal')).toBeVisible()
})

test('every label of a cell appears when it should, with a row for each language', async ({ page }) => {
  await page.request.put('/api/v1/languages', { data: { languages: ['en', 'fr'], language: 'en' } })
  const blog = await addChannel(page, { name: 'Blog' })
  const type = await addPosts(page, {
    languages: true,
    language: 'en',
    sending: true,
    channels: [{ id: blog.id }],
    fields: [
      { ...name, perLanguage: true },
      { name: 'Body', kind: 'long_text', perLanguage: true },
    ],
  })
  const entry = await addEntry(page, type, { name: 'Tide' })
  await page.goto(`/entries/${entry.id}`)
  await expect(page.getByRole('heading', { name: 'Where it goes' })).toBeVisible()
  await expect(cell(page, 'Blog, English: To do')).toBeVisible()
  await expect(cell(page, 'Blog, French: No text yet')).toBeVisible()

  const plan = async (label: string | RegExp, change: (page: Page) => Promise<void>, after: string | RegExp) => {
    await cell(page, label).click()
    await change(page)
    await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(cell(page, after)).toBeVisible()
  }
  const dialog = page.getByRole('dialog')
  // A day ahead.
  const ahead = day(20)
  await plan('Blog, English: To do', () => dialog.getByLabel('Day').fill(ahead), /^Blog, English: Planned \w+ \d+/)
  // With a time.
  await plan(
    /^Blog, English: Planned/,
    () => dialog.getByLabel('Time, if you like').fill('14:30'),
    /Planned .*, 2:30 PM/,
  )
  // A hold.
  await plan(
    /^Blog, English: Planned/,
    () => dialog.getByRole('switch', { name: 'On hold' }).click(),
    /Planned .*, on hold/,
  )
  // A past day is due.
  await plan(
    /^Blog, English: Planned/,
    async () => {
      await dialog.getByLabel('Day').fill(day(-3))
      await dialog.getByLabel('Time, if you like').fill('')
      await dialog.getByRole('switch', { name: 'On hold' }).click()
    },
    /^Blog, English: Due since \w+ \d+/,
  )
  await plan(
    /^Blog, English: Due since/,
    async () => dialog.getByRole('switch', { name: 'On hold' }).click(),
    /Planned .*, on hold/,
  )
  // On hold is never due.
  await expect(cell(page, /Due/)).toHaveCount(0)
  await plan(
    /^Blog, English: Planned/,
    async () => {
      await dialog.getByRole('switch', { name: 'On hold' }).click()
      await dialog.getByLabel('Day').fill(day(0))
    },
    'Blog, English: Due today',
  )
  // Clear the plan.
  await plan(
    'Blog, English: Due today',
    () => dialog.getByRole('button', { name: 'No plan' }).click(),
    'Blog, English: To do',
  )
  // Not going.
  await plan(
    'Blog, French: No text yet',
    () => dialog.getByRole('switch', { name: 'Goes here' }).click(),
    'Blog, French: Not going',
  )
  // Text of its own makes "No text yet" into "To do".
  await plan(
    'Blog, French: Not going',
    async () => {
      await dialog.getByRole('switch', { name: 'Goes here' }).click()
      await dialog.getByLabel('Text for Blog').fill('Marée')
    },
    'Blog, French: To do',
  )
  await page.reload()
  await expect(cell(page, 'Blog, French: To do')).toBeVisible()
  await cell(page, 'Blog, French: To do').click()
  await expect(dialog.getByLabel('Text for Blog')).toHaveValue('Marée')
})

test('a cell saves by itself, and Enter in it does not send the entry', async ({ page }) => {
  const blog = await addChannel(page, { name: 'Blog' })
  const type = await addPosts(page, { sending: true, channels: [{ id: blog.id }] })
  const entry = await addEntry(page, type, { name: 'Tide' })
  await page.goto(`/entries/${entry.id}`)
  const title = page.getByRole('textbox', { name: 'Name', exact: true })
  await expect(title).toBeVisible()
  await title.fill('Tide, half typed')
  await cell(page, 'Blog: To do').click()
  await page.getByRole('dialog').getByLabel('Day').fill(day(5))
  await page.getByRole('dialog').getByLabel('Day').press('Enter')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(cell(page, /^Blog: Planned/)).toBeVisible()
  await expect(title).toHaveValue('Tide, half typed')
  const saved = await (await page.request.get(`/api/v1/entries/${entry.id}`)).json()
  expect(saved.values.name).toBe('Tide')
})

test('a channel added later is for new entries, unless the older ones are ticked', async ({ page }) => {
  const blog = await addChannel(page, { name: 'Blog' })
  const social = await addChannel(page, { name: 'Social' })
  const type = await addPosts(page, { sending: true, channels: [{ id: blog.id }] })
  const old = await addEntry(page, type, { name: 'Old' })
  await page.goto(`/types/${type.id}`)
  await page.getByLabel('Add a channel to this type').selectOption('Social')
  await button(page, 'Add').click()
  await expect(page.getByLabel('Also for the 1 entry that is here already')).toHaveCount(0)
  await expect(page.getByText('Also for the entry that is here already')).toBeVisible()
  await button(page, 'Save').click()
  await expect(button(page, 'Save')).toHaveCount(0)
  const recent = await addEntry(page, type, { name: 'New' })
  await page.goto(`/entries/${old.id}`)
  await expect(page.getByRole('columnheader', { name: 'Blog' })).toBeVisible()
  await expect(page.getByRole('columnheader', { name: 'Social' })).toHaveCount(0)
  await page.goto(`/entries/${recent.id}`)
  await expect(page.getByRole('columnheader', { name: 'Social' })).toBeVisible()
  // The type remembers from when.
  await page.goto(`/types/${type.id}`)
  await expect(page.getByText(/Only for entries added since/)).toBeVisible()
  await button(page, 'Also for earlier ones').click()
  await button(page, 'Save').click()
  await expect(button(page, 'Save')).toHaveCount(0)
  await page.goto(`/entries/${old.id}`)
  await expect(page.getByRole('columnheader', { name: 'Social' })).toBeVisible()
  expect(social.id).toBeTruthy()

  // "Also send to" on one entry
  const third = await addChannel(page, { name: 'Podcast' })
  await page.goto(`/entries/${recent.id}`)
  await page.getByLabel('Also send to').selectOption('Podcast')
  await page.getByRole('button', { name: 'Add', exact: true }).click()
  await expect(page.getByRole('columnheader', { name: 'Podcast' })).toBeVisible()
  await page.goto(`/entries/${old.id}`)
  await expect(page.getByRole('columnheader', { name: 'Podcast' })).toHaveCount(0)
  expect(third.id).toBeTruthy()
})

test('who may plan: the permission shows once a type sends, a viewer only reads', async ({ page, browser }) => {
  const blog = await addChannel(page, { name: 'Blog' })
  const type = await addPosts(page, { sending: true, channels: [{ id: blog.id }] })
  const entry = await addEntry(page, type, { name: 'Tide' })
  await page.goto('/members')
  await button(page, 'Invite someone').click()
  await expect(page.getByRole('switch', { name: 'Plan, hold and record sends' })).toBeVisible()
  await page.keyboard.press('Escape')

  const viewer = await invite(page, browser, 'Vera', { role: 'viewer', usual: 'view', permissions: [] })
  await viewer.goto(`/entries/${entry.id}`)
  await expect(viewer.getByRole('heading', { name: 'Where it goes' })).toBeVisible()
  await expect(viewer.getByText('To do', { exact: true })).toBeVisible()
  await expect(viewer.getByRole('button', { name: /^Blog/ })).toHaveCount(0)
  await expect(viewer.getByLabel('Also send to')).toHaveCount(0)
  expect(
    (
      await viewer.request.patch(`/api/v1/entries/${entry.id}/releases/en/${blog.id}`, {
        data: { marker: 0, hold: true },
      })
    ).status(),
  ).toBe(403)

  const editor = await invite(page, browser, 'Eli', { role: 'editor', usual: 'edit', permissions: ['send'] })
  await editor.goto(`/entries/${entry.id}`)
  await editor.getByRole('button', { name: 'Blog: To do' }).click()
  await editor.getByRole('dialog').getByLabel('Day').fill(day(4))
  await expect(editor.getByRole('dialog').getByLabel('Text for Blog')).toBeVisible()
  await editor.getByRole('dialog').getByRole('button', { name: 'Save' }).click()
  await expect(editor.getByRole('button', { name: /^Blog: Planned/ })).toBeVisible()

  // View and the permission: plans, but has no text box.
  const poster = await invite(page, browser, 'Pia', { role: 'editor', usual: 'view', permissions: ['send'] })
  await poster.goto(`/entries/${entry.id}`)
  await poster.getByRole('button', { name: /^Blog: Planned/ }).click()
  await expect(poster.getByRole('dialog').getByLabel('Day')).toBeVisible()
  await expect(poster.getByRole('dialog').getByLabel('Text for Blog')).toHaveCount(0)
  await poster.getByRole('dialog').getByRole('switch', { name: 'On hold' }).click()
  await poster.getByRole('dialog').getByRole('button', { name: 'Save' }).click()
  await expect(poster.getByRole('button', { name: /Planned .*, on hold/ })).toBeVisible()
})

test('a restored entry has lost its planned days', async ({ page }) => {
  const blog = await addChannel(page, { name: 'Blog' })
  const type = await addPosts(page, { sending: true, channels: [{ id: blog.id }] })
  const entry = await addEntry(page, type, { name: 'Tide' })
  await page.goto(`/entries/${entry.id}`)
  await cell(page, 'Blog: To do').click()
  await page.getByRole('dialog').getByLabel('Day').fill(day(6))
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click()
  await expect(cell(page, /^Blog: Planned/)).toBeVisible()
  await page.request.delete(`/api/v1/entries/${entry.id}`)
  const restored = await page.request.post(`/api/v1/entries/${entry.id}/restore`)
  expect(restored.status(), await restored.text()).toBeLessThan(300)
  await page.goto(`/entries/${entry.id}`)
  await expect(cell(page, 'Blog: To do')).toBeVisible()
})

test('looks right on a phone and in dark mode, and works by keyboard', async ({ page }) => {
  const blog = await addChannel(page, { name: 'Blog' })
  const long = await addChannel(page, { name: 'A newsletter with quite a long name' })
  const type = await addPosts(page, { sending: true, channels: [{ id: blog.id }, { id: long.id }] })
  const entry = await addEntry(page, type, { name: 'Tide' })
  await page.setViewportSize({ width: 375, height: 700 })
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto(`/entries/${entry.id}`)
  await expect(page.getByRole('heading', { name: 'Where it goes' })).toBeVisible()
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow).toBeLessThanOrEqual(0)
  await cell(page, 'Blog: To do').focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Escape')
  await expect(cell(page, 'Blog: To do')).toBeFocused()
  await page.goto('/settings')
  await page.goto(`/types/${type.id}`)
})

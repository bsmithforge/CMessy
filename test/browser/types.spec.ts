import { expect, type Page, test } from '@playwright/test'
import { addType, openAsOwner, otherPerson, removeTypes } from './people.ts'

test.beforeEach(({ page }) => openAsOwner(page))
test.afterEach(({ page }) => removeTypes(page))

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const names = (page: Page) =>
  page.getByLabel('Field name').evaluateAll((all: HTMLInputElement[]) => all.map(each => each.value))

async function addField(page: Page, kind: string, name: string) {
  await button(page, 'Add a field').click()
  await page.getByRole('menuitem', { name: new RegExp(`^${kind}`) }).click()
  // The new field has the focus, so its name can be typed straight away.
  await expect(page.getByLabel('Field name').last()).toBeFocused()
  await page.keyboard.type(name)
}

test('builds a type from nothing, puts its fields in order, and changes it later', async ({ page }) => {
  // High enough that the page doesn't scroll along while dragging.
  await page.setViewportSize({ width: 1100, height: 1200 })
  await page.getByRole('main').getByRole('link', { name: 'Add a type' }).click()
  await page.getByRole('link', { name: 'Blank' }).click()
  await page.keyboard.type('Story')
  await expect(page.getByLabel('And several?')).toHaveValue('Stories')
  await button(page, 'Choose an icon and colour').click()
  await page.getByRole('radio', { name: 'Purple' }).click()
  await page.getByRole('radio', { name: 'Book', exact: true }).click()
  await button(page, 'Done').click()

  await addField(page, 'One choice', 'Stage')
  await button(page, 'Add an option').click()
  await expect(page.getByLabel('Option 1')).toBeFocused()
  await page.keyboard.type('Idea')
  await page.keyboard.press('Enter')
  await expect(page.getByLabel('Option 2')).toBeFocused()
  await page.keyboard.type('Finished')
  await addField(page, 'Number', 'Pages')
  await addField(page, 'Formatted text', 'Plot')

  // By keyboard, then by dragging
  await button(page, 'Move Plot').focus()
  await page.keyboard.press('ArrowUp')
  await expect(page.getByText('Plot is now 3 of 4')).toBeAttached()
  await expect(button(page, 'Move Plot')).toBeFocused()
  await page.keyboard.press('ArrowUp')
  await expect.poll(() => names(page)).toEqual(['Name', 'Plot', 'Stage', 'Pages'])
  await button(page, 'Settings of Plot').click()
  await button(page, 'Settings of Plot').click()
  const from = (await button(page, 'Move Pages').boundingBox())!
  const to = (await button(page, 'Move Plot').boundingBox())!
  await page.mouse.move(from.x + 5, from.y + 5)
  await page.mouse.down()
  await page.mouse.move(to.x + 5, to.y, { steps: 10 })
  await expect(page.locator('li[style*=translateY]').first()).toBeVisible()
  await page.mouse.up()
  await expect.poll(() => names(page)).toEqual(['Name', 'Pages', 'Plot', 'Stage'])

  // Trying the form out changes nothing.
  await button(page, 'Try the form').click()
  const form = page.getByRole('dialog')
  await expect(form.getByLabel('Pages')).toBeVisible()
  await form.getByLabel('Stage').selectOption('Finished')
  await form.getByRole('button', { name: 'Close' }).click()

  await button(page, 'Add this type').click()
  await expect(page.getByRole('heading', { name: 'Stories' })).toBeVisible()
  await page.getByRole('link', { name: 'Change this type' }).click()
  await expect.poll(() => names(page)).toEqual(['Name', 'Pages', 'Plot', 'Stage'])

  // Leaving with changes asks first. A removed field can come back.
  await button(page, 'Remove Pages').click()
  page.once('dialog', dialog => dialog.dismiss())
  await page.getByRole('link', { name: 'Home' }).click()
  await expect(page.getByRole('heading', { name: 'Removed fields' })).toBeVisible()
  await button(page, 'Save').click()
  await expect(button(page, 'Save')).toHaveCount(0)
  await button(page, 'Bring back').click()
  await expect.poll(() => names(page)).toEqual(['Name', 'Plot', 'Stage', 'Pages'])
  await button(page, 'Save').click()
  await expect(button(page, 'Save')).toHaveCount(0)

  await button(page, 'Settings of Stage').click()
  await button(page, 'Change kind').click()
  await page.getByLabel('Change it to').selectOption('Short text')
  await expect(page.getByText('Nothing has been written down in it yet')).toBeVisible()
  await button(page, 'Change it').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('listitem').filter({ has: button(page, 'Move Stage') })).toContainText('Short text')

  await button(page, 'Delete this type').click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete this type' }).click()
  await expect(page.getByText('Nothing to keep track of yet')).toBeVisible()
})

test('points at every mistake, and at one that someone else made first', async ({ page }) => {
  const type = await addType(page, {
    name: 'Knot',
    plural: 'Knots',
    fields: [{ name: 'Name', kind: 'text', title: true }],
  })
  await page.goto('/types/new?from=blank')
  await button(page, 'Add this type').click()
  await expect(page.getByLabel('What is one of them called?')).toBeFocused()
  await expect(page.getByText('Give it a name.')).toHaveCount(2)
  await page.keyboard.type('Knot')
  await addField(page, 'Number', 'name')
  await button(page, 'Add this type').click()
  await expect(page.getByText('There is already a type with this name.')).toBeVisible()
  await expect(page.getByText('Another field has this name.')).toBeVisible()

  page.once('dialog', dialog => dialog.accept())
  await page.goto(`/types/${type.id}`)
  await page.getByLabel('And several?').fill('Bends')
  await page.request.patch(`/api/v1/types/${type.id}`, { data: { marker: 1, guidance: 'Be brief.' } })
  await button(page, 'Save').click()
  await expect(page.getByText('Someone else changed this at the same time.')).toBeVisible()
  await expect(page.getByLabel('And several?')).toHaveValue('Bends')
})

test('a private type is only there for the people who were picked', async ({ page, browser }) => {
  const access = { role: 'viewer', usual: 'view', permissions: [], types: {} }
  const invited = await page.request.post('/api/v1/invitations', { data: { email: 'kim@example.com', access } })
  const kim = await otherPerson(browser)
  const token = (await invited.json()).link.split('#')[1]
  await kim.request.post('/api/v1/links/join', { data: { token, name: 'Kim Roy', password: 'another password' } })

  await page.goto('/types/new?from=person')
  await button(page, 'Add this type').click()
  await expect(page.getByRole('heading', { name: 'People' })).toBeVisible()
  await kim.goto('/')
  await expect(kim.getByText("There's nothing here that you can see yet.")).toBeVisible()
  await kim.goto('/t/person')
  await expect(kim.getByRole('heading', { name: 'Nothing here' })).toBeVisible()

  await page.getByRole('link', { name: 'Change this type' }).click()
  await page.getByRole('radio', { name: 'Open' }).click()
  await expect(page.getByText('Once you save, everyone can see People')).toBeVisible()
  await button(page, 'Cancel').click()
  await page.getByLabel('Kim Roy').selectOption('View')
  await expect(page.getByLabel('Kim Roy')).toBeEnabled()
  await kim.reload()
  await expect(kim.getByRole('heading', { name: 'People' })).toBeVisible()
  await expect(kim.getByRole('link', { name: 'Change this type' })).toHaveCount(0)

  // The same choice, from the other side
  await page.getByRole('link', { name: 'Members' }).click()
  await page.getByRole('link', { name: 'Kim Roy' }).click()
  await page.getByLabel('People').selectOption('None')
  await button(page, 'Save').click()
  await expect(button(page, 'Save')).toHaveCount(0)
  await kim.reload()
  await expect(kim.getByRole('heading', { name: 'Nothing here' })).toBeVisible()
  await button(page, 'Remove Kim Roy').click()
  await page.getByRole('dialog').getByRole('button', { name: 'Remove Kim Roy' }).click()
  await expect(page.getByRole('heading', { name: 'Members' })).toBeVisible()
})

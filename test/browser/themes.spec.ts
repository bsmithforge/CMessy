import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, type Page, test } from '@playwright/test'
import { openAsOwner } from './people.ts'

// The server of the tests keeps its data here.
const themes = join(process.env.TEST_DATA_DIR!, 'themes')
const gold = join(themes, 'gold')

test.afterEach(() => rmSync(themes, { recursive: true, force: true }))

const makeGold = () => {
  mkdirSync(gold, { recursive: true })
  writeFileSync(join(gold, 'theme.json'), JSON.stringify({ name: 'Gold', look: 'light' }))
  writeFileSync(join(gold, 'theme.css'), ':root[data-theme="gold"] { --background: #fff0c8; }\n')
}
const background = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor)
const goldish = 'rgb(255, 240, 200)'
const menu = (page: Page) => page.getByRole('button', { name: /^Light, dark/ })

test('without any theme the menu has only light and dark', async ({ page }) => {
  rmSync(themes, { recursive: true, force: true })
  await openAsOwner(page)
  await page.getByRole('button', { name: 'Light or dark', exact: true }).click()
  await expect(page.getByRole('menuitemradio')).toHaveText(['Same as this device', 'Light', 'Dark'])
  await expect(page.getByText('Theme', { exact: true })).toHaveCount(0)
})

test('a theme appears without a restart, changes the look, and stays', async ({ page }) => {
  await openAsOwner(page)
  const before = await background(page)
  makeGold()
  await page.reload()
  await menu(page).click()
  await page.getByRole('menuitemradio', { name: 'Gold' }).click()
  await expect.poll(() => background(page)).toBe(goldish)
  expect(before).not.toBe(goldish)
  await page.keyboard.press('Escape')

  await page.reload()
  expect(await background(page)).toBe(goldish)
  // Also where nobody is signed in.
  await page.context().clearCookies()
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
  expect(await background(page)).toBe(goldish)
})

test('?plain leaves the theme out, and choosing it again works at once', async ({ page }) => {
  await openAsOwner(page)
  makeGold()
  await page.reload()
  await menu(page).click()
  await page.getByRole('menuitemradio', { name: 'Gold' }).click()
  await expect.poll(() => background(page)).toBe(goldish)

  await page.goto('/?plain')
  await expect(page.getByRole('heading', { name: 'Home' })).toBeVisible()
  expect(await background(page)).not.toBe(goldish)
  await menu(page).click()
  await expect(page.getByRole('menuitemradio', { name: 'The usual one' })).toBeChecked()
  await page.getByRole('menuitemradio', { name: 'Gold' }).click()
  await expect.poll(() => background(page)).toBe(goldish)
})

test('a theme whose stylesheet is gone falls back to the ordinary look', async ({ page, browser }) => {
  await openAsOwner(page)
  const before = await background(page)
  makeGold()
  await page.reload()
  await menu(page).click()
  await page.getByRole('menuitemradio', { name: 'Gold' }).click()
  await expect.poll(() => background(page)).toBe(goldish)

  // Someone coming back later, whose browser has remembered the choice, and doesn't have the file any more.
  const state = await page.context().storageState()
  rmSync(join(gold, 'theme.css'))
  const later = await (await browser.newContext({ storageState: state })).newPage()
  const problems: string[] = []
  later.on('pageerror', error => problems.push(error.message))
  await later.goto('/')
  await expect(later.getByRole('heading', { name: 'Home' })).toBeVisible()
  await expect.poll(() => background(later)).toBe(before)
  await expect(later.locator('html')).not.toHaveAttribute('data-theme', /./)
  // The menu says what can be seen, and still works.
  await later.getByRole('button', { name: /^Light/ }).click()
  await later.getByRole('menuitemradio', { name: 'Dark', exact: true }).click()
  await expect.poll(() => background(later)).not.toBe(before)
  expect(problems).toEqual([])
})

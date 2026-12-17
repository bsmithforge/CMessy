// Runs before every other test, because an install can be set up only once.

import { expect, test } from '@playwright/test'
import { owner, setupCode } from './people.ts'

test('sets up a new install, and signs out and in again', async ({ page }) => {
  const asked: string[] = []
  const problems: string[] = []
  page.on('request', request => asked.push(new URL(request.url()).origin))
  page.on('pageerror', error => problems.push(error.message))
  page.on('console', message => {
    if (['error', 'warning'].includes(message.type()) && !message.text().includes('status of 400'))
      problems.push(message.text())
  })

  await page.goto('/members')
  await expect(page).toHaveTitle('Set this up')
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.getByText('This is needed.')).toHaveCount(2)
  await expect(page.getByText('Enter a name.')).toHaveCount(1)
  await expect(page.getByLabel('Setup code')).toBeFocused()

  await page.getByLabel('Setup code').fill('a wrong code')
  await page.getByLabel('Name this place').fill('Harbour')
  await page.getByLabel('Your name').fill(owner.name)
  await page.getByLabel('Email').fill(owner.email)
  await page.getByLabel('Password', { exact: true }).fill('short')
  await page.keyboard.press('Enter')
  await expect(page.getByText('Use at least 10 characters.')).toBeVisible()
  await expect(page.getByLabel('Password', { exact: true })).toBeFocused()
  await page.keyboard.type(' but longer now')
  await page.getByLabel('Password', { exact: true }).fill(owner.password)
  await page.keyboard.press('Enter')
  await expect(page.getByText("That isn't the code in the server's log.")).toBeVisible()
  await page.getByLabel('Setup code').fill(setupCode)
  await page.keyboard.press('Enter')

  // Lands on the screen that was asked for at the start.
  await expect(page.getByRole('heading', { name: 'Members' })).toBeVisible()
  await expect(page).toHaveTitle('Members · Harbour')
  await page.getByRole('button', { name: 'Sign out' }).click()
  await page.getByLabel('Email').fill(owner.email)
  await page.getByLabel('Password', { exact: true }).fill(owner.password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('heading', { name: 'Members' })).toBeVisible()

  expect(problems).toEqual([])
  expect([...new Set(asked)], 'nothing outside the app is contacted').toEqual([new URL(page.url()).origin])
})

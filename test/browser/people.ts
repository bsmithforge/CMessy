// The install that the browser tests share, and quick ways to get into it.

import { type Browser, expect, type Page } from '@playwright/test'

export const setupCode = 'a code for tests'
export const owner = { name: 'Sam Lee', email: 'sam@example.com', password: 'a long password' }

/** Sets the install up, unless an earlier test has. */
export async function openAsOwner(page: Page) {
  const { name, email, password } = owner
  const setup = { code: setupCode, place: 'Harbour', timeZone: 'Europe/Paris', name, email, password }
  await page.request.post('/api/v1/setup', { data: setup })
  await page.request.post('/api/v1/session', { data: { email, password } })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Home' })).toBeVisible()
}

/** Adds a type without using the builder. */
export async function addType(page: Page, input: object) {
  const look = { icon: 'star', color: 'blue', private: false }
  const answer = await page.request.post('/api/v1/types', { data: { ...look, ...input } })
  expect(answer.status(), await answer.text()).toBe(201)
  return answer.json()
}

/** Someone else, on their own device. */
export const otherPerson = async (browser: Browser) => (await browser.newContext()).newPage()

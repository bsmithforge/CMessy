import { expect, test } from '@playwright/test'
import { openAsOwner } from './people.ts'

const background = () => getComputedStyle(document.body).backgroundColor

test('says so when the server has gone, and recovers', async ({ page }) => {
  await page.route('**/api/v1/session', route => route.abort())
  await page.goto('/')
  await expect(page.getByRole('heading', { name: "The server isn't answering" })).toBeVisible({ timeout: 15_000 })
  await page.unroute('**/api/v1/session')
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
})

test('follows the device, or a choice that is remembered', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto('/')
  const dark = await page.evaluate(background)
  await page.emulateMedia({ colorScheme: 'light' })
  await expect.poll(() => page.evaluate(background)).not.toBe(dark)

  // By keyboard alone
  await page.getByRole('button', { name: 'Light or dark' }).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('menuitemradio', { name: 'Same as this device' })).toBeChecked()
  await page.getByRole('menuitemradio', { name: 'Dark', exact: true }).focus()
  await page.keyboard.press('Enter')
  await expect.poll(() => page.evaluate(background)).toBe(dark)
  await page.reload()
  expect(await page.evaluate(background)).toBe(dark)
})

/** Everything on the page that can be read, seen or heard. */
const words = () => {
  const found: string[] = []
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  while (walk.nextNode()) {
    const text = walk.currentNode.textContent!.trim()
    if (text && !walk.currentNode.parentElement!.closest('script, style')) found.push(text)
  }
  for (const each of document.querySelectorAll('[aria-label], [title], [placeholder], [alt]'))
    for (const name of ['aria-label', 'title', 'placeholder', 'alt'])
      if (each.getAttribute(name)) found.push(each.getAttribute(name)!)
  return found
}

test('every word is translated', async ({ page }) => {
  // What people typed themselves stays as it is.
  const typed = ['Harbour', 'Sam Lee', 'sam@example.com']
  const check = async (what: string) => {
    const plain = (await page.evaluate(words)).filter(each => !/^⟦.*⟧/s.test(each) && !typed.includes(each))
    expect(plain, what).toEqual([])
  }
  const open = async (path: string) => {
    await page.goto(path.includes('#') ? path.replace('#', '?lang=test#') : `${path}?lang=test`)
    await expect(page.getByRole('heading', { level: 1 })).toContainText(/⟦|Sam Lee/)
    await page.waitForLoadState('networkidle')
    await check(path)
  }
  await open('/')
  await page.getByRole('button').last().click()
  await check('signing in with nothing filled in')
  await page.getByRole('button').first().click()
  await expect(page.getByRole('menu')).toBeVisible()
  await check('the theme menu')
  await open('/join#nothing')

  await openAsOwner(page)
  for (const path of ['/', '/people', '/account', '/nothing']) await open(path)
  await page.goto('/people?lang=test')
  await page.getByRole('main').getByRole('link').first().click()
  await expect(page.getByRole('radio').first()).toBeVisible()
  await check('one person')
  await page.goto('/people?lang=test')
  await page.getByRole('main').getByRole('button').first().click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await check('inviting someone')
})

test('text can be read whatever the brand colour', async ({ page }) => {
  await page.goto('/')
  for (const brand of [
    '',
    '#b3261e',
    '#e9a23b',
    '#ffee00',
    '#2f6b2f',
    '#00c2a8',
    '#6b4fa0',
    '#777777',
    '#000000',
    '#ffffff',
  ])
    for (const dark of [false, true]) {
      const low = await page.evaluate(
        ([brand, dark]) => {
          const root = document.documentElement
          root.style.setProperty('--brand', brand || null)
          root.classList.toggle('dark', dark)
          const canvas = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true })!
          const brightness = (name: string) => {
            const sample = document.body.appendChild(document.createElement('i'))
            sample.style.color = `var(--${name})`
            canvas.fillStyle = getComputedStyle(sample).color
            sample.remove()
            canvas.fillRect(0, 0, 1, 1)
            const [r, g, b] = [...canvas.getImageData(0, 0, 1, 1).data].map(each => {
              const part = each / 255
              return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4
            }) as [number, number, number]
            return 0.2126 * r + 0.7152 * g + 0.0722 * b
          }
          return [
            ['foreground', 'background'],
            ['muted-foreground', 'background'],
            ['muted-foreground', 'muted'],
            ['link', 'background'],
            ['link', 'card'],
            ['primary-foreground', 'primary'],
            ['secondary-foreground', 'secondary'],
            ['destructive', 'card'],
          ]
            .map(([text, behind]) => {
              const [low, high] = [brightness(text!), brightness(behind!)].sort((a, b) => a - b) as [number, number]
              return { text, behind, contrast: Math.round(((high + 0.05) / (low + 0.05)) * 10) / 10 }
            })
            .filter(each => each.contrast < 4.5)
        },
        [brand, dark] as const,
      )
      expect(low, `${brand || 'our own colour'}, ${dark ? 'dark' : 'light'}`).toEqual([])
    }
})

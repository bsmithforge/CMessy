import { expect, test } from 'vitest'
import { readSettings } from '../../src/server/settings.ts'

test('works without any settings, or with empty ones', () => {
  const expected = { port: 3000, folder: `${process.cwd()}/data`, address: '', secret: '' }
  expect(readSettings({})).toEqual(expected)
  expect(readSettings({ PORT: '', APP_URL: ' ', DATABASE_URL: '' })).toEqual(expected)
})

test('reads every setting', () => {
  const secret = 'x'.repeat(32)
  expect(readSettings({ PORT: '80', DATA_DIR: '/data', APP_URL: 'https://a.example/', APP_SECRET: secret })).toEqual({
    port: 80,
    folder: '/data',
    address: 'https://a.example',
    secret,
  })
})

test('reports every problem together, without showing the secret', () => {
  const bad = () =>
    readSettings({ PORT: '99999', APP_URL: 'a.example', APP_SECRET: 'short', DATABASE_URL: 'postgres://x' })
  for (const name of ['PORT', 'APP_URL', 'APP_SECRET', 'DATABASE_URL']) expect(bad).toThrow(`- ${name} `)
  expect(bad).not.toThrow('- APP_SECRET short')
  for (const address of ['ftp://a.example', 'https://a.example/path', 'https://a.example/?q'])
    expect(() => readSettings({ APP_URL: address })).toThrow('APP_URL')
})

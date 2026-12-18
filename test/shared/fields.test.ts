import { describe, expect, test } from 'vitest'
import { localTime, momentAt } from '../../src/shared/fields/date.ts'
import { convert, inWords, rules } from '../../src/shared/fields/index.ts'
import { freeKey, isKey, makeKey } from '../../src/shared/keys.ts'
import { isIcon } from '../../src/shared/looks.ts'
import { canConvert, type Field, type Kind, kinds } from '../../src/shared/types.ts'

const zone = 'Europe/Paris'
const field = (kind: Kind, more: Partial<Field> = {}): Field => ({
  id: 'f',
  key: 'f',
  name: 'F',
  kind,
  title: false,
  help: '',
  required: false,
  inList: false,
  hidden: false,
  perLanguage: false,
  shared: false,
  ...more,
})
const options = ['Idea', 'Started', 'Élan'].map((name, i) => ({ id: `o${i + 1}`, name, hidden: false }))
const id = '019b2f00-0000-7000-8000-000000000001'

describe('each kind accepts only what fits, in one standard form', () => {
  const cases: [Kind, Partial<Field>, [unknown, unknown][], unknown[]][] = [
    ['text', {}, [['  Why we moved ', 'Why we moved']], ['a\nb', 5, 'x'.repeat(501)]],
    ['long_text', {}, [['a\r\nb\u0000', 'a\nb']], [5, 'x'.repeat(100_001)]],
    ['rich_text', {}, [['# Hello', '# Hello']], [5]],
    [
      'number',
      {},
      [
        [0, 0],
        [-13.1, -13.1],
      ],
      ['13', Number.NaN, Number.POSITIVE_INFINITY, true],
    ],
    ['toggle', {}, [[false, false]], ['yes', 1]],
    ['date', {}, [['2024-02-29', '2024-02-29']], ['2026-02-29', '2026-2-1', '2026-12-15T10:00', 'soon', 5]],
    [
      'date_time',
      {},
      [
        ['2026-12-15T14:00:00+01:00', { at: '2026-12-15T13:00:00.000Z', zone }],
        [
          { at: '2026-12-15T13:00Z', zone: 'America/Toronto' },
          { at: '2026-12-15T13:00:00.000Z', zone: 'America/Toronto' },
        ],
      ],
      ['2026-12-15T14:00:00', '2026-02-30T14:00:00Z', { at: '2026-12-15T13:00Z', zone: 'Mars/Base' }, { zone }, 5, []],
    ],
    ['choice', { options }, [['o1', 'o1']], ['Idea', 'o9', ['o1']]],
    [
      'choices',
      { options },
      [
        [
          ['o2', 'o1', 'o2'],
          ['o2', 'o1'],
        ],
      ],
      ['o1', ['o1', 'o9']],
    ],
    ['tags', {}, [[[' big  goats', 'big goats', ''], ['big goats']]], ['goat', [1], ['x'.repeat(51)]]],
    ['link', { many: true }, [[[id, id], [id]]], [id, ['sam-lee'], [id, 5]]],
    ['file', { many: false }, [[[id], [id]]], [[id, id.replace('1', '2')]]],
    [
      'url',
      {},
      [
        ['https://example.com/a?b#c', 'https://example.com/a?b#c'],
        ['example.com', 'https://example.com'],
        ['localhost:3000/a', 'https://localhost:3000/a'],
      ],
      [
        'javascript:alert(1)',
        'data:text/html,x',
        'mailto:a@example.com',
        'file:///etc/passwd',
        'two words.com',
        'word',
      ],
    ],
    ['email', {}, [[' Sam@example.com ', 'Sam@example.com']], ['sam', 'sam@example', 'a@b.c, d@e.f', 'a b@c.de']],
    [
      'phone',
      {},
      [
        ['+33 (0)1 23.45.67-89', '+33 (0)1 23.45.67-89'],
        ['555-0100 x12', '555-0100 x12'],
      ],
      ['call me', '--', '12'],
    ],
  ]
  test.each(cases)('%s', (kind, more, fit, unfit) => {
    for (const [value, standard] of fit) {
      expect(rules[kind].check(value, field(kind, more), zone)).toEqual(standard)
      expect(rules[kind].check(standard, field(kind, more), zone), 'checking twice changes nothing').toEqual(standard)
    }
    for (const value of unfit)
      expect([value, rules[kind].check(value, field(kind, more), zone)]).toEqual([value, undefined])
  })
  test('none is forgotten', () => {
    expect(cases.map(([kind]) => kind).sort()).toEqual([...kinds].sort())
  })
})

test('clock times are right in any zone, also when clocks change', () => {
  expect(momentAt('2026-07-01 09:00', 'America/Toronto')).toBe('2026-07-01T13:00:00.000Z')
  expect(momentAt('2026-12-15 09:00', 'Asia/Kolkata')).toBe('2026-12-15T03:30:00.000Z')
  for (const [each, hours] of [
    ['Europe/Paris', 24 * 365],
    ['Australia/Lord_Howe', 24 * 365],
  ] as const)
    for (let hour = 0; hour < hours; hour += 7) {
      const at = new Date(Date.UTC(2026, 0, 1, hour)).toISOString()
      const local = localTime(at, each)
      // An hour that happens twice in autumn can't be told apart, but it must show the same clock time.
      expect(localTime(momentAt(local, each), each)).toBe(local)
    }
})

describe('changing a kind', () => {
  type Case = [from: Kind, value: unknown, to: Kind, result: unknown, loses?: 'loses']
  const cases: Case[] = [
    ['text', '13.1', 'number', 13.1],
    ['text', '13,1', 'number', 13.1],
    ['text', '1 200', 'number', 1200],
    ['text', '13.1 kg', 'number', 13.1],
    ['text', '1,200', 'number', undefined],
    ['text', 'about 12', 'number', undefined],
    ['number', 13.125, 'text', '13.125 kg'],
    ['text', 'élan ', 'choice', 'o3'],
    ['text', 'Idea, started', 'choices', ['o1', 'o2']],
    ['text', 'Idea, gone', 'choices', undefined],
    ['text', 'big, small', 'tags', ['big', 'small']],
    ['choice', 'o2', 'text', 'Started'],
    ['choice', 'o2', 'choices', ['o2']],
    ['choices', ['o1', 'o2'], 'text', 'Idea, Started'],
    ['choices', ['o1', 'o2'], 'choice', undefined],
    ['choices', ['o1'], 'choice', 'o1'],
    ['tags', ['a, b', 'c'], 'text', 'a, b, c'],
    ['date', '2026-12-15', 'text', '2026-12-15'],
    ['date', '2026-12-15', 'date_time', { at: '2026-12-14T23:00:00.000Z', zone }],
    ['date_time', { at: '2026-12-15T23:30:00.000Z', zone }, 'date', '2026-12-16', 'loses'],
    ['date_time', { at: '2026-12-15T13:00:00.000Z', zone }, 'text', '2026-12-15 14:00'],
    ['date_time', { at: '2026-12-15T13:00:00.000Z', zone: 'Asia/Tokyo' }, 'text', '2026-12-15 22:00 Asia/Tokyo'],
    ['text', '15/12/2026', 'date', undefined],
    ['toggle', true, 'text', 'Yes'],
    ['text', 'non', 'toggle', false],
    ['text', 'example.com', 'url', 'https://example.com'],
    ['long_text', 'a\nb', 'text', undefined],
    ['long_text', '1. one\n\n*two*\nthree', 'rich_text', '1\\. one\n\n\\*two\\*\\\nthree'],
    ['rich_text', 'plain\nwords', 'long_text', 'plain words'],
    ['rich_text', '## Big\n\n- *one*\n- two', 'long_text', 'Big\n\none\ntwo', 'loses'],
    ['rich_text', '![a photo](/files/a.jpg)', 'long_text', 'a photo', 'loses'],
    ['rich_text', '---', 'text', undefined],
  ]
  const make = (kind: Kind) =>
    field(kind, { ...(kind === 'number' ? { unit: 'kg' } : {}), ...(kind.startsWith('choice') ? { options } : {}) })
  test.each(cases)('%s %j to %s', (from, value, to, result, loses) => {
    expect(convert(value, make(from), make(to), zone)).toEqual(
      result === undefined ? undefined : { value: result, loses: loses !== undefined },
    )
  })

  test('to text and back changes nothing', () => {
    const values: [Kind, unknown][] = [
      ['number', -0.5],
      ['toggle', false],
      ['date', '2026-12-15'],
      ['date_time', { at: '2026-07-15T13:00:30.000Z', zone: 'Asia/Tokyo' }],
      ['choice', 'o3'],
      ['choices', ['o1', 'o3']],
      ['tags', ['a', 'b']],
      ['url', 'https://example.com'],
      ['phone', '+1 555 0100'],
      ['long_text', '# not a heading'],
    ]
    for (const [kind, value] of values)
      for (const through of ['text', 'long_text', 'rich_text'] as const) {
        if (kind === through) continue
        const there = convert(value, make(kind), make(through), zone)
        expect([kind, through, convert(there?.value, make(through), make(kind), zone)?.value]).toEqual([
          kind,
          through,
          value,
        ])
      }
  })

  test('every pair that is allowed has rules for it', () => {
    for (const from of kinds)
      for (const to of kinds)
        if (canConvert(from, to)) {
          expect(rules[from].toText, from).toBeDefined()
          expect(to === 'tags' || to === 'choices' || rules[to].fromText, to).toBeTruthy()
        }
    expect(canConvert('link', 'text')).toBe(false)
  })

  test('words stay readable', () => {
    expect(inWords(['o1', 'o3'], make('choices'), zone)).toBe('Idea, Élan')
  })
})

test('keys come from names, in any language', () => {
  expect(makeKey("Sam's  Œuvre: Été 2026!", '-')).toBe('sams-oeuvre-ete-2026')
  expect(makeKey('Arrival date', '_')).toBe('arrival_date')
  expect(makeKey('歌', '-')).toBe('')
  expect(freeKey('sam-lee', ['sam-lee', 'sam-lee-2'], '-')).toBe('sam-lee-3')
  for (const [key, valid] of [
    ['blog-post', true],
    ['arrival_date', true],
    ['2026', false],
    ['a--b', false],
    ['A', false],
    ['a-', false],
    ['', false],
  ] as const)
    expect([key, isKey(key)]).toEqual([key, valid])
})

test('an icon is one of ours, or any one emoji', () => {
  for (const icon of ['music', '🐐', '👩‍🌾', '🇫🇷']) expect([icon, isIcon(icon)]).toEqual([icon, true])
  for (const icon of ['goat', '🐐🐐', 'a', '', '1']) expect([icon, isIcon(icon)]).toEqual([icon, false])
})

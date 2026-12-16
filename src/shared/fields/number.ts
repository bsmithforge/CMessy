import type { Rules } from './rules.ts'

export const number: Rules<number> = {
  expected: 'a number, such as 120 or 13.1',
  check: value => (typeof value === 'number' && Number.isFinite(value) ? value : undefined),
  toText: (value, { unit }) => (unit ? `${value} ${unit}` : String(value)),
  fromText: (text, { unit }) => {
    const ending = unit && text.toLowerCase().endsWith(unit.toLowerCase()) ? unit.length : 0
    const typed = text.slice(0, text.length - ending).trim()
    const digits = /^[+-]?\d{1,3}([ \u00a0\u202f]\d{3})+([.,]\d+)?$/.test(typed) ? typed.replace(/\s/g, '') : typed
    // "13,1" is clear, but "1,200" could be either of two numbers.
    if (!/^[+-]?\d+([.,]\d+)?$/.test(digits) || /^[+-]?[1-9]\d{0,2},\d{3}$/.test(digits)) return undefined
    return Number(digits.replace(',', '.'))
  },
}

const words = {
  yes: true,
  true: true,
  on: true,
  oui: true,
  '1': true,
  no: false,
  false: false,
  off: false,
  non: false,
  '0': false,
}

export const toggle: Rules<boolean> = {
  expected: 'yes or no (true or false)',
  check: value => (typeof value === 'boolean' ? value : undefined),
  toText: value => (value ? 'Yes' : 'No'),
  fromText: text => words[text.toLowerCase() as keyof typeof words],
}

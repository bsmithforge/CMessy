// Checks what arrives in a request, and reports every problem together.

import type { Context } from 'hono'
import type { z } from 'zod'
import { type Problem, Refused } from '../../shared/errors.ts'

/** Reads the body of a request as JSON in the expected shape. */
export async function readBody<T extends z.ZodType>(c: Context, shape: T): Promise<z.output<T>> {
  let body: unknown
  try {
    body = await c.req.json()
  } catch {
    throw new Refused({ code: 'invalid_json', message: "The request isn't valid JSON." })
  }
  return check(shape, body)
}

/** Use strict shapes, so that a misspelled name is refused instead of ignored. */
export function check<T extends z.ZodType>(shape: T, value: unknown): z.output<T> {
  const result = shape.safeParse(value, { reportInput: true })
  if (result.success) return result.data
  const [first, ...rest] = result.error.issues.flatMap(problemsIn)
  throw new Refused(first!, ...rest)
}

function problemsIn(issue: z.core.$ZodIssue): Problem[] {
  const field = issue.path.join('.')
  if (issue.code === 'unrecognized_keys')
    return issue.keys.map(key => {
      const name = [...issue.path, key].join('.')
      return { code: 'unknown_name', field: name, message: `There is no "${name}" here.` }
    })
  const where = field ? { field } : {}
  if (issue.code === 'invalid_type' && issue.input === undefined)
    return [{ code: 'required', ...where, message: `${field || 'A value'} is required.` }]
  return [{ code: 'invalid_value', ...where, message: field ? `${field}: ${issue.message}` : issue.message }]
}

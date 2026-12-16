// What went wrong, in one form for the server, the interface and anything else using the API.

/** Every code the API can answer with, and its HTTP status. Codes never change meaning. */
export const errorCodes = {
  invalid_json: 400,
  invalid_value: 400,
  required: 400,
  unknown_name: 400,
  not_found: 404,
  too_large: 413,
  unexpected: 500,
  not_ready: 503,
} as const

export type ErrorCode = keyof typeof errorCodes

export interface Problem {
  code: ErrorCode
  /** A plain sentence for people. */
  message: string
  /** Where the problem is, such as "title" or "fields.2.name". */
  field?: string
}

/** Stops an action and tells the caller why. Carries every problem found, not only the first. */
export class Refused extends Error {
  readonly problems: Problem[]

  constructor(...problems: [Problem, ...Problem[]]) {
    super(problems.map(each => each.message).join(' '))
    this.problems = problems
  }
}

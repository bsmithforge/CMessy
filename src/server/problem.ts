/** A reason PocketOrganizer can't start or finish a command. Shown to the person as it is, without code. */
export class CannotRun extends Error {}

/** Writes a line to the log, with the time. */
export function say(message: string) {
  console.log(`${new Date().toISOString()}  ${message}`)
}

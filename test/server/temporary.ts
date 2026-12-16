import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { onTestFinished } from 'vitest'

/** An empty folder that disappears when the test ends. */
export function temporaryFolder() {
  const folder = mkdtempSync(join(tmpdir(), 'pocketorganizer-test-'))
  onTestFinished(() => rmSync(folder, { recursive: true, force: true }))
  return folder
}

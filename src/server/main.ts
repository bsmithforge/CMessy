#!/usr/bin/env node
// The command line: starts the app, backs it up or restores it.

import { join } from 'node:path'
import { rescue } from './actions/links.ts'
import { makeBackup, restoreBackup } from './backup.ts'
import { openBeside } from './data/folder.ts'
import { giveUpRoot, takeOver } from './owner.ts'
import { CannotRun, say } from './problem.ts'
import { readSettings } from './settings.ts'
import { start } from './start.ts'

const usage = `Usage:
  pocketorganizer                 Start
  pocketorganizer backup          Back up everything, also while PocketOrganizer is running
  pocketorganizer restore <name>  Put a backup back, while PocketOrganizer is stopped
  pocketorganizer reset-password <email>
                                  Make a link for a new password, also while PocketOrganizer is running`

async function main([command = 'start', ...rest]: string[]) {
  const settings = readSettings(process.env)
  const { folder } = settings

  if (command === 'start' && !rest.length) {
    giveUpRoot(folder)
    const app = await start(settings, join(import.meta.dirname, '../../dist/web'))
    say(`PocketOrganizer is ready at ${settings.address || `http://localhost:${app.port}`}`)
    if (app.code)
      say(
        settings.setupCode
          ? 'Open it to create your account. It asks for the SETUP_CODE you chose.'
          : `Open it to create your account. The setup code is ${app.code}`,
      )
    stopWhenAsked(app.stop)
  } else if (command === 'backup' && !rest.length) {
    giveUpRoot(folder)
    console.log(`Backup saved in ${await makeBackup(folder)}`)
    if (settings.secret)
      console.log('APP_SECRET is set outside PocketOrganizer, so keep a copy of it with this backup.')
    else console.log('It holds everything, including the app secret. Keep it as safe as a password.')
  } else if (command === 'restore' && rest.length === 1) {
    // Stays root until the end, because a backup copied into a container can belong to anyone.
    const replaced = await restoreBackup(folder, rest[0]!)
    takeOver(folder)
    console.log(`Restored ${rest[0]}. Start PocketOrganizer again to use it.`)
    if (replaced) console.log(`What was there before is in ${replaced}. Delete it when you no longer need it.`)
  } else if (command === 'reset-password' && rest.length === 1) {
    giveUpRoot(folder)
    const db = await openBeside(folder)
    try {
      const path = await rescue(db, rest[0]!)
      console.log(`Open this link to choose a new password. It works once, for 7 days:`)
      console.log(settings.address ? settings.address + path : `http://localhost:${settings.port}${path}`)
      if (!settings.address)
        console.log('If you open PocketOrganizer at another address, use that one with the same ending.')
    } finally {
      await db.destroy()
    }
  } else {
    throw new CannotRun(usage)
  }
}

function stopWhenAsked(stop: () => Promise<void>) {
  let stopping = false
  for (const signal of ['SIGTERM', 'SIGINT'] as const)
    process.on(signal, async () => {
      if (stopping) process.exit(1)
      stopping = true
      say('Stopping')
      // Docker waits 10 seconds and then kills the app, so give up a little earlier.
      setTimeout(() => {
        say('Some work took too long and was cut off. Anything half saved is undone at the next start.')
        process.exit(1)
      }, 8000).unref()
      await stop()
      say('Stopped')
      process.exit(0)
    })
}

main(process.argv.slice(2)).catch(error => {
  console.error(error instanceof CannotRun ? `\n${error.message}\n` : error)
  process.exit(1)
})

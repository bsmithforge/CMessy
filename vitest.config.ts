import { defineConfig } from 'vitest/config'

const speed = 'test/server/speed.test.ts'

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'tests',
          include: ['test/{server,shared,web}/**/*.test.ts'],
          exclude: [speed],
          testTimeout: 20_000,
        },
      },
      // On its own, after all the others, because anything else that is running makes it slower.
      { test: { name: 'speed', include: [speed], sequence: { groupOrder: 1 } } },
    ],
  },
})

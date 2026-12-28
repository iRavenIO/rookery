import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react()],
  test: {
    include: ['packages/**/test/*.test.{ts,tsx}', 'apps/**/test/*.test.ts', 'tests/link/*.test.ts'],
    css: { include: [/tokens\.css/] },
    server: { deps: { inline: ['@iraven/odin-ui'] } },
  },
})

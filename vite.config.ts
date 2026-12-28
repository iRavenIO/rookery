import { fileURLToPath } from 'node:url'
import { noStyleElements } from '@iraven/odin-ui/vite'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  root: fileURLToPath(new URL('profiles/default', import.meta.url)),
  plugins: [react(), tailwindcss(), noStyleElements()],
  build: {
    outDir: fileURLToPath(new URL('dist/client', import.meta.url)),
    emptyOutDir: true,
    target: 'es2023',
    chunkSizeWarningLimit: 1500,
  },
})

import { rm } from 'node:fs/promises'
import { build as bundle } from 'esbuild'
import { build } from 'vite'

await rm('dist', { recursive: true, force: true })
await Promise.all([
  build({ configFile: 'vite.config.ts', logLevel: 'warn' }),
  bundle({
    entryPoints: { main: 'profiles/default/src/host.ts' },
    outdir: 'dist/host',
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node22',
    // `ws` is written for `require`, which a module does not have.
    banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
    logLevel: 'warning',
  }),
  bundle({
    entryPoints: { main: 'apps/desktop/src/main.ts' },
    outdir: 'dist/shell',
    outExtension: { '.js': '.cjs' },
    bundle: true,
    platform: 'node',
    format: 'cjs',
    target: 'node22',
    external: ['electron'],
    logLevel: 'warning',
  }),
])

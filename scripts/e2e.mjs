import { spawn } from 'node:child_process'

// Electron needs a screen. A Linux computer without one gets a virtual one.
const vitest = ['node_modules/vitest/vitest.mjs', 'run', '--config', 'vitest.e2e.config.ts', ...process.argv.slice(2)]
const bare = process.platform === 'linux' && !process.env.DISPLAY && !process.env.WAYLAND_DISPLAY
const [command, args] = bare ? ['xvfb-run', ['-a', process.execPath, ...vitest]] : [process.execPath, vitest]
spawn(command, args, { stdio: 'inherit' }).on('exit', (code) => process.exit(code ?? 1))

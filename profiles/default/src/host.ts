import { fileURLToPath } from 'node:url'
import { Context } from 'cordis'
import * as agentBasic from '@iraven/rookery-host-agent-basic'
import Agents from '@iraven/rookery-host-agents'
import * as chat from '@iraven/rookery-host-chat'
import HostLink from '@iraven/rookery-host-link'
import OdinService from '@iraven/rookery-host-odin'
import OdinModels from '@iraven/rookery-host-odin-models'
import Place, { environment, keychain, type FromShell, type Pipe } from '@iraven/rookery-host-place'
import Profile, { defaultDir, type PluginEntry } from '@iraven/rookery-host-profile'
import SessionLog from '@iraven/rookery-host-session-log'

const { env } = process
const shell: Pipe | undefined = process.send && {
  send: (message) => void process.send!(message),
  on: (listener) => void process.on('message', (message) => listener(message as FromShell)),
}

const ctx = new Context()
let ending: Promise<void> | undefined
const stop = (code: number) => {
  ending ??= ctx.fiber.dispose().finally(() => process.exit(code))
}
process.on('SIGTERM', () => stop(0))
process.on('SIGINT', () => stop(0))
process.on('disconnect', () => stop(0))
shell?.on((message) => message.t === 'stop' && stop(0))

// The secret comes as a message: other programs of the person can read an environment.
const secret = shell && (await new Promise<string>((resolve) => shell.on((message) => message.t === 'start' && resolve(message.secret))))

const plugins: PluginEntry[] = [
  {
    name: 'place',
    plugin: Place,
    config: shell
      ? { kind: 'desktop', vault: keychain(shell), opened: (port: number) => shell.send({ t: 'opened', port }) }
      : { kind: 'server', vault: environment() },
  },
  {
    name: 'link',
    plugin: HostLink,
    config: { secret, client: env['ROOKERY_CLIENT'] ?? fileURLToPath(new URL('../client', import.meta.url)) },
  },
  { name: 'odin', plugin: OdinService, config: { address: env['ROOKERY_ODIN_ADDRESS'] } },
  { name: 'odin.models', plugin: OdinModels },
  { name: 'session-log', plugin: SessionLog },
  { name: 'agents', plugin: Agents },
  { name: 'agent-basic', plugin: agentBasic },
  { name: 'chat', plugin: chat },
]

try {
  await ctx.plugin(Profile, { dir: defaultDir(), plugins })
  await ctx.inject(['profile'], async (own) => own.profile.load().then(() => {}))
  await ctx.inject(['link', 'place'], async (own) => {
    const wanted = Number(env['ROOKERY_PORT'] ?? 0)
    const port = await own.link.listen(wanted).catch((error: unknown) => {
      // A Host that comes back wants its old port. When that is taken, the shell moves the window to another.
      if (shell && wanted) return own.link.listen()
      throw error
    })
    await own.place.opened(port, own.link.secret)
  })
} catch (error) {
  const message = error instanceof Error ? error.message : 'unknown'
  console.error(`Rookery could not start: ${message}`)
  if (shell) process.send!({ t: 'failed', message }, () => stop(1))
  else stop(1)
}

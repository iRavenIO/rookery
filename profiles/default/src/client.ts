import { Context } from 'cordis'
import * as chat from '@iraven/rookery-client-chat'
import * as home from '@iraven/rookery-client-home'
import Layout from '@iraven/rookery-client-layout'
import { ClientLink, socket } from '@iraven/rookery-client-link'
import * as look from '@iraven/rookery-client-look'
import * as settings from '@iraven/rookery-client-settings'
import * as welcome from '@iraven/rookery-client-welcome'

// The secret stands after the #, which a browser sends to nobody. It leaves the address at once and lives as long as the tab.
const given = /^#secret=([\w-]+)$/.exec(location.hash)?.[1]
if (given) {
  sessionStorage.setItem('secret', given)
  history.replaceState(null, '', '#/home')
}

const ctx = new Context()
await ctx.plugin(ClientLink, {
  open: () => socket(`ws://${location.host}/link`),
  secret: sessionStorage.getItem('secret') ?? '',
  kind: navigator.userAgent.includes('Electron') ? 'window' : 'browser',
})
await ctx.plugin(look)
await ctx.plugin(Layout, { root: document.getElementById('root')! })
await ctx.plugin(welcome)
await ctx.plugin(home)
await ctx.plugin(chat)
await ctx.plugin(settings)

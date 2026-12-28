import { Context } from 'cordis'
import { ClientLink } from './link.ts'
import * as page from './page.ts'

const secret = new URLSearchParams(location.search).get('secret') ?? ''
const ctx = new Context()
await ctx.plugin(ClientLink, { url: `ws://${location.host}/link?secret=${encodeURIComponent(secret)}` })
await ctx.plugin(page)

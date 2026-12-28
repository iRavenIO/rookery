import { readFile } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { extname, join, normalize, sep } from 'node:path'

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
}

const HEADERS = {
  'content-security-policy':
    "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'cross-origin-resource-policy': 'same-origin',
}

/** Answers with a file of the built Client and with nothing outside its folder. */
export async function serveFile(folder: string | undefined, req: IncomingMessage, res: ServerResponse) {
  const none = () => void res.writeHead(404, HEADERS).end()
  if (!folder || (req.method !== 'GET' && req.method !== 'HEAD')) return none()
  let path: string
  try {
    path = decodeURIComponent(new URL(req.url ?? '/', 'http://host').pathname)
  } catch {
    return none()
  }
  const file = normalize(join(folder, path === '/' ? 'index.html' : path))
  const type = TYPES[extname(file)]
  if (!file.startsWith(normalize(folder) + sep) || !type) return none()
  try {
    const bytes = await readFile(file)
    const cache = path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-store'
    res.writeHead(200, { ...HEADERS, 'content-type': type, 'content-length': bytes.length, 'cache-control': cache })
    res.end(req.method === 'HEAD' ? undefined : bytes)
  } catch {
    none()
  }
}

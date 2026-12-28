import type { Context } from 'cordis'
import { applyBrand } from '@iraven/odin-ui'
import type {} from '@iraven/rookery-client-link'
import './look.css'

export const name = 'look'
export const inject = ['link']

/** The design package on the ground of Rookery, with the colour of the organization as its one accent. */
export function apply(ctx: Context) {
  const root = document.documentElement
  root.dataset['theme'] = 'light'
  root.dataset['density'] = 'comfortable'
  const state = ctx.link.watch('odin', 'state', 'odin/state')
  const paint = () => applyBrand(state.get()?.brand?.color ?? '')
  paint()
  ctx.fiber.effect(() => state.subscribe(paint), 'look.brand')
}

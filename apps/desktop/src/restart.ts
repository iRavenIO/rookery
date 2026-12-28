const WITHIN = 60_000
const MOST = 5

/** Whether a Host that died is started again: not when it dies over and over. */
export function mayRestart(deaths: number[], now: number): boolean {
  while (deaths[0] !== undefined && now - deaths[0] > WITHIN) deaths.shift()
  deaths.push(now)
  return deaths.length <= MOST
}

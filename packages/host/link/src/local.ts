import type { ByeCode, ClientFrame, ClientWire, HostFrame, Wire } from '@iraven/rookery-contract'

/** Two ends of a connection in one process. Frames are copied as JSON, so both ways of carrying them behave alike. */
export function localWires(): [host: Wire<HostFrame, unknown>, client: ClientWire] {
  let open = true
  const closers = new Set<() => void>()
  const end = <Out, In>(mine: Set<(frame: In) => void>, theirs: Set<(frame: Out) => void>): Wire<Out, In> => ({
    send: (frame) => {
      if (!open) return
      const copy = JSON.parse(JSON.stringify(frame)) as Out
      queueMicrotask(() => theirs.forEach((listener) => listener(copy)))
    },
    close: (_code?: ByeCode) => {
      if (!open) return
      open = false
      queueMicrotask(() => closers.forEach((listener) => listener()))
    },
    onFrame: (listener) => void mine.add(listener),
    onClose: (listener) => void closers.add(listener),
  })
  const toHost = new Set<(frame: unknown) => void>()
  const toClient = new Set<(frame: HostFrame) => void>()
  return [
    end<HostFrame, unknown>(toHost, toClient),
    end<ClientFrame, HostFrame>(toClient, toHost as Set<(frame: ClientFrame) => void>),
  ]
}

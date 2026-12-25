import { isIP, isIPv4 } from 'node:net'

interface Request {
  headers: Record<string, string | string[] | undefined>
  socket: { remoteAddress?: string }
}

/**
 * The internet connection a visitor uses, for the limits of new accounts and logins.
 *
 * - On Railway, every visitor comes through its proxy, which replaces the header X-Real-IP with the
 *   visitor's address. So a value sent by the visitor never arrives here.
 * - Everywhere else, the header could come from the visitor and is ignored. The local app and
 *   `make prod` are only reachable from the own computer, where all visitors count as one
 *   connection: the address is the one of the Vite server or of Docker.
 */
export function visitorNetwork(request: Request, onRailway: boolean): string {
  const reported = request.headers['x-real-ip']
  if (onRailway && typeof reported === 'string' && isIP(reported)) return networkOf(reported)
  return networkOf(request.socket.remoteAddress ?? '')
}

/** With IPv6, one connection has a whole /64 network of addresses, so only that part counts. */
export function networkOf(address: string): string {
  const mapped = address.replace(/^::ffff:/i, '')
  if (isIPv4(mapped)) return mapped
  const [start = '', end] = address.toLowerCase().replace(/%.*/, '').split('::')
  const groups = start.split(':').filter(Boolean)
  if (end !== undefined) {
    // "::" stands for as many zeros as are missing to 8 groups.
    const rest = end.split(':').filter(Boolean)
    while (groups.length + rest.length < 8) groups.push('0')
    groups.push(...rest)
  }
  const network = groups.slice(0, 4).map((group) => group.replace(/^0+(?=.)/, ''))
  return `${network.join(':')}::/64`
}

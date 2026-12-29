// Every call to an outside service goes through here.
interface Limits {
  /** Only these are ever asked. One that starts with a dot stands for everything below it. */
  hosts: string[]
  maxSize: number
  seconds?: number
  headers?: Record<string, string>
  /** Sent with POST. Such a question is never passed on to another address. */
  body?: string
  signal?: AbortSignal
}

/** Throws when there is no usable answer. The error never contains the address. */
export async function loadFile(address: string | URL, limits: Limits): Promise<Buffer> {
  const { maxSize, seconds = 8, headers, body, signal } = limits
  const timeout = AbortSignal.timeout(seconds * 1000)
  let url = new URL(address)
  for (let step = 0; step < 5; step++) {
    if (!isAllowed(url, limits.hosts)) throw new Error('This address is not allowed')
    const response = await fetch(url, {
      headers: { 'User-Agent': 'shelved', ...headers },
      ...(body !== undefined && { method: 'POST', body }),
      redirect: 'manual',
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    })
    const location = response.headers.get('location')
    if (response.ok) return read(response, maxSize)
    await response.body?.cancel()
    if (response.status < 300 || response.status > 399 || !location || body !== undefined) {
      throw new Error(`${url.host} answered with ${response.status}`, { cause: response.status })
    }
    url = new URL(location, url)
  }
  throw new Error('There were too many redirects')
}

export async function loadJson(address: string | URL, limits: Limits): Promise<unknown> {
  return JSON.parse((await loadFile(address, limits)).toString())
}

function isAllowed({ protocol, host, username }: URL, hosts: string[]): boolean {
  // The host contains the port, unless it is the usual one.
  const isKnown = hosts.some((known) => (known.startsWith('.') ? host.endsWith(known) : host === known))
  return protocol === 'https:' && !username && isKnown
}

async function read(response: Response, maxSize: number): Promise<Buffer> {
  const parts: Uint8Array[] = []
  let size = 0
  for await (const part of response.body ?? []) {
    size += part.length
    if (size > maxSize) throw new Error('The file is too large')
    parts.push(part)
  }
  return Buffer.concat(parts)
}

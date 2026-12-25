import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import type { AddressInfo } from 'node:net'
import type { Server } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { createApp } from './app.ts'
import type { Pool } from './database.ts'

let server: Server | undefined

async function start(query: () => Promise<unknown>, frontendDir?: string): Promise<string> {
  const pool = { query } as unknown as Pool
  const app = createApp({ pool, frontendDir })
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => resolve())
  })
  return `http://127.0.0.1:${(server!.address() as AddressInfo).port}`
}

afterEach(() => {
  vi.useRealTimers()
  server?.closeAllConnections()
  server?.close()
  server = undefined
})

describe('GET /api/status', () => {
  it('reports the database as connected when it answers', async () => {
    const url = await start(async () => ({ rows: [] }))
    const response = await fetch(`${url}/api/status`)
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ database: 'connected' })
  })

  it('reports the database as disconnected when it cannot be reached', async () => {
    const url = await start(async () => {
      throw new Error('connect ECONNREFUSED')
    })
    const response = await fetch(`${url}/api/status`)
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ database: 'disconnected' })
  })

  it('reports the database as disconnected when it does not answer in time', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const query = vi.fn(() => new Promise(() => {}))
    const url = await start(query)
    const response = fetch(`${url}/api/status`)
    await vi.waitUntil(() => query.mock.calls.length > 0)
    await vi.advanceTimersByTimeAsync(2000)
    expect(await (await response).json()).toEqual({ database: 'disconnected' })
  })

  it('is never cached', async () => {
    const url = await start(async () => ({ rows: [] }))
    const response = await fetch(`${url}/api/status`)
    expect(response.headers.get('cache-control')).toBe('no-store')
  })
})

describe('the built frontend', () => {
  let frontendDir: string

  beforeAll(async () => {
    frontendDir = await mkdtemp(join(tmpdir(), 'shelved-'))
    await mkdir(join(frontendDir, 'assets'))
    await writeFile(join(frontendDir, 'index.html'), '<title>shelved</title>')
    await writeFile(join(frontendDir, 'assets/index-abc.js'), 'console.log(1)')
  })
  afterAll(() => rm(frontendDir, { recursive: true }))

  const query = async () => ({ rows: [] })

  it('is served at the root and for every page address', async () => {
    const url = await start(query, frontendDir)
    for (const path of ['/', '/some/page']) {
      const response = await fetch(url + path)
      expect(response.status).toBe(200)
      expect(await response.text()).toBe('<title>shelved</title>')
      expect(response.headers.get('cache-control')).toBe('no-cache')
    }
  })

  it('serves its files and answers missing ones with 404', async () => {
    const url = await start(query, frontendDir)
    const file = await fetch(`${url}/assets/index-abc.js`)
    expect(await file.text()).toBe('console.log(1)')
    expect(file.headers.get('cache-control')).toContain('immutable')
    expect((await fetch(`${url}/assets/index-old.js`)).status).toBe(404)
  })

  it('does not replace unknown API addresses', async () => {
    const url = await start(query, frontendDir)
    const response = await fetch(`${url}/api/unknown`)
    expect(response.status).toBe(404)
    expect(await response.json()).toEqual({ error: 'Not found' })
  })
})

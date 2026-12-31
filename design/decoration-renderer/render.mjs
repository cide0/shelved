// node render.mjs <scene> [passes=200] [scale=2] [name=<scene>] [part=x,y,w,h] [frames=1] [loop=1] [firstFrame=0] [set=<folder>]
// Renders scenes/<scene>.glsl with its scenes/<scene>.json in a hidden Chrome of its own, and writes out/<name>[-frame].png.
// A set, such as ../bookmarks, has the same look.json, look.glsl and slab.glsl for all of its scenes, and draws their maps with scenes/<scene>.js.
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { join, resolve } from 'node:path'

const here = import.meta.dirname
const [scene, ...rest] = process.argv.slice(2)
const args = Object.fromEntries(rest.map((one) => one.split('=')))
const name = args.name ?? scene
const set = args.set && resolve(args.set)
const textOf = (file) => (existsSync(file) ? readFileSync(file, 'utf8') : '')
const options = {
  scene: set
    ? ['look.glsl', `scenes/${scene}.glsl`, 'slab.glsl'].map((file) => textOf(join(set, file))).join('\n')
    : readFileSync(join(here, `scenes/${scene}.glsl`), 'utf8'),
  config: JSON.parse(readFileSync(set ? join(set, 'look.json') : join(here, `scenes/${scene}.json`), 'utf8')),
  art: set && `/set/scenes/${scene}.js`,
  passes: Number(args.passes ?? 200),
  scale: Number(args.scale ?? 2),
  frames: Number(args.frames ?? 1),
  loop: Number(args.loop ?? 1),
  firstFrame: Number(args.firstFrame ?? 0),
  map: existsSync(join(here, `scenes/${scene}-map.json`)) ? JSON.parse(readFileSync(join(here, `scenes/${scene}-map.json`), 'utf8')) : undefined,
  part: args.part?.split(',').map(Number),
}
const bodyOf = async (request) => { const parts = []; for await (const part of request) parts.push(part); return Buffer.concat(parts) }
mkdirSync(join(here, 'out'), { recursive: true })
const raws = []
const server = createServer(async (request, response) => {
  const url = new URL(request.url, 'http://localhost')
  if (url.pathname === '/options') return response.end(JSON.stringify(options))
  if (url.pathname === '/tracer.glsl') return response.end(readFileSync(join(here, 'tracer.glsl')))
  if (set && /^\/set\/[\w/-]+\.js$/.test(url.pathname)) return response.setHeader('content-type', 'text/javascript').end(textOf(join(set, url.pathname.slice(5))))
  if (request.method === 'GET') return response.setHeader('content-type', 'text/html').end(readFileSync(join(here, 'page.html')))
  const body = await bodyOf(request)
  response.end()
  if (url.pathname === '/log') { console.log(String(body)); if (String(body).startsWith('FAILED')) finish(1) }
  if (url.pathname === '/picture') {
    const file = `out/${name}${options.frames > 1 ? '-' + String(options.firstFrame + Number(url.searchParams.get('frame'))).padStart(2, '0') : ''}`
    writeFileSync(join(here, file + '.raw'), body)
    raws.push({ file, width: Number(url.searchParams.get('width')), height: Number(url.searchParams.get('height')) })
  }
  if (url.pathname === '/done') finish(0)
})
let chrome
const profile = mkdtempSync(join(here, 'profile-'))
function finish(code) {
  chrome.kill()
  server.close()
  if (raws.length) {
    const script = `const s=require('sharp'),fs=require('fs');(async()=>{for(const r of ${JSON.stringify(raws)}){await s(fs.readFileSync('/w/'+r.file+'.raw'),{raw:{width:r.width,height:r.height,channels:4}}).png().toFile('/w/'+r.file+'.png');fs.unlinkSync('/w/'+r.file+'.raw')}})()`
    execFileSync('docker', ['run', '--rm', '--user', `${process.getuid()}:${process.getgid()}`, '-v', `${here}:/w`, 'shelved-dev', 'node', '-e', script])
    console.log(raws.map((r) => r.file + '.png').join(' '))
  }
  setTimeout(() => { rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); process.exit(code) }, 500)
}
server.listen(0, '127.0.0.1', () => {
  chrome = spawn('google-chrome', ['--headless=new', `--user-data-dir=${profile}`, '--no-first-run', '--use-angle=gl-egl', '--ignore-gpu-blocklist', '--enable-gpu', `http://127.0.0.1:${server.address().port}/`], { stdio: 'ignore' })
})

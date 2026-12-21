import { build } from 'esbuild'
import { cpSync, mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
const require = createRequire(import.meta.url)
const runtime = path.dirname(require('electron'))
const out = 'release/LinkDrop'
const app = out + '/resources/app'
mkdirSync(app, { recursive: true })
const unchanged =
  existsSync(out + '/version') &&
  readFileSync(out + '/version').equals(readFileSync(runtime + '/version'))
cpSync(runtime, out, {
  force: !unchanged,
  recursive: true,
  filter: (file) => !['electron.exe', 'default_app.asar'].includes(path.basename(file)),
})
if (!unchanged || !existsSync(out + '/轻传.exe')) cpSync(runtime + '/electron.exe', out + '/轻传.exe')
cpSync('dist', app + '/dist', { recursive: true })
cpSync('preload.cjs', app + '/preload.cjs')
const { version, productName } = require('./package.json')
writeFileSync(app + '/package.json', JSON.stringify({ name: productName, main: 'desktop.cjs', version }))
await build({
  entryPoints: ['desktop.cjs'],
  platform: 'node',
  bundle: true,
  external: ['electron'],
  outfile: app + '/desktop.cjs',
})
console.log(out + '/轻传.exe')

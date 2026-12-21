import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { randomBytes } from 'node:crypto'
import jsQR from 'jsqr'
import { PNG } from 'pngjs'
import server from '../server.cjs'

async function fixture(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'linkdrop-test-'))
  const svc = server.createService({ directory, root: path.resolve('dist') })
  t.after(() => {
    svc.close()
    fs.rmSync(directory, { recursive: true, force: true })
  })
  const base = await svc.listen('127.0.0.1', 0)
  async function token() {
    const img = PNG.sync.read(Buffer.from((await svc.state()).qr.split(',')[1], 'base64'))
    return jsQR(new Uint8ClampedArray(img.data), img.width, img.height).data.split('#')[1]
  }
  let cookie = ''
  const call = (url, data, headers = {}) =>
    fetch(base + '/' + url, {
      method: data === undefined ? 'GET' : 'POST',
      headers: { cookie, 'X-LinkDrop': '1', ...headers },
      body: Buffer.isBuffer(data) ? data : JSON.stringify(data),
    })
  const key = await token()
  const pair = await call('pair', { token: key })
  cookie = pair.headers.get('set-cookie').split(';')[0]
  const { code } = await pair.json()
  assert.equal((await call('offer', [])).status, 403)
  await svc.action('pair', code)
  return { svc, call, code, key, directory }
}
test('failed upload can retry without duplicating completed items', async (t) => {
  const { svc, call, directory } = await fixture(t)
  const photos = Array.from({ length: 100 }, (_, i) => ({ name: 'photo' + i + '.jpg', size: 1 }))
  const items = await (await call('offer', photos)).json()
  assert.equal((await svc.state()).pending.length, 100)
  await svc.action(
    'accept',
    items.map((i) => i.id),
  )
  const send = (i) => call('upload/' + items[i].id, Buffer.from([i]))
  svc.setDir(path.join(directory, 'missing'))
  assert.equal((await send(0)).status, 500)
  assert.equal((await svc.state()).batch[0].status, 'error')
  svc.setDir(directory)
  for (let i = 0; i < 100; i += 3) {
    const results = await Promise.all(items.slice(i, i + 3).map((_, j) => send(i + j)))
    assert(results.every((res) => res.ok))
  }
  assert.equal((await send(0)).status, 409)
  assert.equal(fs.readdirSync(directory).length, 100)
  assert((await svc.state()).batch.every((item) => item.status === 'done'))
  for (let i = 0; i < 100; i++) assert.equal(fs.readFileSync(path.join(directory, photos[i].name))[0], i)
})
test('one-use QR, restricted origins, device confirmation and revocation', async (t) => {
  const { svc, call, code, key } = await fixture(t)
  assert.equal((await call('state', undefined, { cookie: '' })).status, 401)
  assert.equal((await call('leave', {}, { origin: 'https://example.org' })).status, 403)
  assert.equal((await call('pair', { token: key })).status, 403)
  await svc.action('leave', code)
  assert.equal((await call('state')).status, 401)
  assert.equal((await call('pair', { token: key })).status, 403)
})
test('Windows file names, rejection, duplicates and binary integrity', async (t) => {
  const { svc, call, directory } = await fixture(t)
  for (const name of ['../x', 'aux.jpg', 'file:stream', 'bad\\name', 'x.', 'CON']) {
    assert.equal((await call('offer', [{ name, size: 1 }])).status, 400)
  }
  const name = '我的文件.bin',
    data = randomBytes(8 * 1024 * 1024)
  const batch = await (
    await call(
      'offer',
      [0, 1, 2].map(() => ({ name, size: data.length })),
    )
  ).json()
  const ids = batch.map((i) => i.id)
  const send = (i, body) => call('upload/' + ids[i], body)
  await svc.action('reject', [ids[0]])
  assert.equal((await send(0, Buffer.from('x'))).status, 409)
  await svc.action('accept', ids.slice(1))
  assert.equal((await send(1, Buffer.from('x'))).status, 400)
  const results = await Promise.all([send(1, data), send(2, data)])
  assert(results.every((r) => r.ok))
  assert.equal(fs.readdirSync(directory).length, 2)
  for (const file of [name, '我的文件 (1).bin'])
    assert(fs.readFileSync(path.join(directory, file)).equals(data))
})
test('only selected downloads are accessible, no path disclosure', async (t) => {
  const { svc, call, directory } = await fixture(t)
  const file = path.join(directory, '原图.png')
  const data = randomBytes(1024)
  fs.writeFileSync(file, data)
  await svc.action('share', [file, file])
  const { files } = await (await call('state')).json()
  assert(!files[0].source)
  await svc.action('withdraw', [files[0].id])
  assert.equal((await call('download/' + files[0].id)).status, 409)
  const result = await call('download/' + files[1].id)
  assert(Buffer.from(await result.arrayBuffer()).equals(data))
})

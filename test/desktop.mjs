import { _electron, chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import path from 'node:path'
import os from 'node:os'
import fs from 'node:fs'
import jsQR from 'jsqr'
import { PNG } from 'pngjs'
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'linkdrop-check-'))
console.log(dir)
const profile = path.join(dir, 'profile')
fs.mkdirSync(profile)
fs.writeFileSync(path.join(profile, 'directory.txt'), dir)
const app = await _electron.launch({
  executablePath: path.resolve('release/LinkDrop/轻传.exe'),
  args: ['--user-data-dir=' + profile],
  timeout: 15000,
})
let browser
try {
  const pc = await app.firstWindow({ timeout: 12000 })
  const errors = []
  function observe(page) {
    page.setDefaultTimeout(10000)
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => {
      if (['warning', 'error'].includes(m.type())) console.log(m.text())
    })
  }
  observe(pc)
  await pc.locator('.qr img').waitFor()
  await pc.screenshot({ path: path.join(dir, 'desktop.png') })
  const img = PNG.sync.read(await pc.locator('.qr').screenshot())
  const qr = jsQR(new Uint8ClampedArray(img.data), img.width, img.height)
  assert(qr, 'QR unreadable')
  console.log('QR decoded')
  browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--no-proxy-server'] })
  const phone = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  })
  observe(phone)
  await phone.goto(qr.data)
  await phone.locator('.code').waitFor()
  await pc.locator('.code').waitFor()
  assert.equal(await pc.locator('.code').textContent(), await phone.locator('.code').textContent())
  await pc.getByText('允许连接').click()
  await phone.getByText('已连接电脑').waitFor()
  console.log('Paired')
  const folder = path.resolve('public/folder.png')
  await pc.locator('input[type=file]').first().setInputFiles(folder)
  await phone.getByText('下载', { exact: true }).waitFor()
  await phone.screenshot({ path: path.join(dir, 'phone.png') })
  const event = phone.waitForEvent('download')
  await phone.getByText('下载', { exact: true }).click()
  const download = await event
  assert(fs.readFileSync(await download.path()).equals(fs.readFileSync(folder)))
  console.log('Download OK')
  const photoPicker = phone.locator('input[name="photos"]')
  const filePicker = phone.locator('input[name="files"]')
  async function openPicker(locator) {
    const chooser = phone.waitForEvent('filechooser')
    await locator.tap()
    const result = await chooser
    assert(result.isMultiple())
    return result
  }
  const picture = fs.readFileSync(folder)
  const photos = Array.from({ length: 6 }, (_, index) => ({
    name: '相片' + index + '.png',
    mimeType: 'image/png',
    buffer: Buffer.concat([picture, Buffer.from([index])]),
  }))
  const attempts = new Map()
  await phone.route('**/upload/*', async (route) => {
    const key = route.request().url()
    const count = (attempts.get(key) || 0) + 1
    attempts.set(key, count)
    if (count === 1 && attempts.size > 1) return route.abort('connectionreset')
    return route.continue()
  })
  await (await openPicker(photoPicker)).setFiles(photos)
  const confirm = phone.getByRole('button', { name: '发送 6 个文件' })
  await confirm.click()
  await pc.getByText('接收全部（6）').click()
  try {
    await phone.getByText('传输完成', { exact: true }).nth(5).waitFor({ timeout: 15000 })
  } finally {
    console.log(
      'Saved files',
      fs.readdirSync(dir).filter((name) => name.startsWith('相片')).length,
      'of 6, attempts',
      Array.from(attempts.values()),
    )
  }
  for (const photo of photos) assert(fs.readFileSync(path.join(dir, photo.name)).equals(photo.buffer))
  await phone.unroute('**/upload/*')
  console.log('Multi-photo transfer OK')
  // Simulate a picker delivering more results after an initial single-item change.
  await (await openPicker(photoPicker)).setFiles(photos.slice(0, 1))
  await phone.getByText(/浏览器这次只返回了 1 张/).waitFor()
  await photoPicker.evaluate((input) => {
    const data = new DataTransfer()
    data.items.add(input.files[0])
    data.items.add(new File(['2'], 'second.png', { type: 'image/png' }))
    data.items.add(new File(['3'], 'third.png', { type: 'image/png' }))
    input.files = data.files
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.dispatchEvent(new Event('change', { bubbles: true }))
  })
  await phone.getByText('已选 3 个文件').waitFor()
  await phone.getByText('清空', { exact: true }).click()
  console.log('Delayed cumulative picker updates OK')
  const album = path.join(dir, 'camera')
  fs.mkdirSync(album)
  for (let i = 0; i < 15; i++) {
    const name = path.join(album, 'camera-' + i + '.png')
    fs.writeFileSync(name, photos[i % 6].buffer)
    fs.utimesSync(name, 1700000000 + i, 1700000000 + i)
  }
  fs.writeFileSync(path.join(album, 'private.txt'), 'must not be uploaded')
  await (await openPicker(phone.locator('input[name=album]'))).setFiles(album)
  await phone.getByText('共 15 张 · 最新在前').waitFor()
  const grid = phone.locator('.grid button')
  await grid.nth(0).click()
  await grid.nth(2).click()
  await phone
    .locator('.grid img')
    .evaluateAll((images) => Promise.all(images.map((image) => image.decode())))
  assert.equal(await phone.locator('.grid [aria-pressed=true]').count(), 2)
  await phone.screenshot({ path: path.join(dir, 'album.png') })
  await phone.getByText('下页').click()
  await grid.nth(0).click()
  await phone.getByText('添加 3 张照片').click()
  assert.equal(await pc.locator('.dialog').count(), 0)
  await phone.getByText('发送 3 个文件').click()
  await pc.getByText('接收全部（3）').click()
  await phone.getByText('本批 3 个文件已全部保存到电脑').waitFor()
  const selected = fs.readdirSync(dir).filter((name) => name.startsWith('camera-'))
  assert.deepEqual(selected.sort(), ['camera-12.png', 'camera-14.png', 'camera-2.png'])
  assert(!fs.existsSync(path.join(dir, 'private.txt')))
  for (const name of selected)
    assert(fs.readFileSync(path.join(dir, name)).equals(fs.readFileSync(path.join(album, name))))
  console.log('Folder browsing, selective cross-page upload OK')
  for (let i = 0; i < 4; i++) {
    await photoPicker.setInputFiles({ ...photos[i], name: 'image.png' })
    await phone.getByText('已选 ' + (i + 1) + ' 个文件').waitFor()
  }
  await phone.getByLabel('移除第 2 项').click()
  await phone.screenshot({ path: path.join(dir, 'selection.png') })
  await phone.getByText('发送 3 个文件').click()
  await pc.getByText('接收全部（3）').waitFor()
  await pc.screenshot({ path: path.join(dir, 'accept.png') })
  await pc.getByText('接收全部（3）').click()
  await phone.getByText('本批 3 个文件已全部保存到电脑').waitFor()
  const saved = fs
    .readdirSync(dir)
    .filter((n) => n.startsWith('image'))
    .map((n) => fs.readFileSync(path.join(dir, n)))
  assert.equal(saved.length, 3)
  for (const i of [0, 2, 3]) assert(saved.some((data) => data.equals(photos[i].buffer)))
  console.log('Repeated single-photo picks, removal and duplicate names OK')
  const data = Buffer.from('Hello 轻传')
  await filePicker.setInputFiles([
    { name: '中文测试.txt', mimeType: 'text/plain', buffer: data },
    { name: '照片.png', mimeType: 'image/png', buffer: fs.readFileSync(folder) },
  ])
  await phone.getByText('发送 2 个文件').click()
  await pc.getByText('接收全部（2）').click()
  await phone.getByText('本批 2 个文件已全部保存到电脑').waitFor()
  assert(fs.readFileSync(path.join(dir, '中文测试.txt')).equals(data))
  assert(fs.readFileSync(path.join(dir, '照片.png')).equals(fs.readFileSync(folder)))
  console.log('Upload OK')
  await filePicker.setInputFiles(folder)
  await phone.getByText('发送 1 个文件').click()
  await pc.getByText('拒收').waitFor()
  await phone.reload()
  await phone.getByText('请重新选择文件').waitFor()
  await phone.getByTitle('取消上传').click()
  await pc.getByText('已撤回').waitFor()
  console.log('Reload and cancel OK')
  await pc.getByTitle('设置').click()
  await pc.getByText('更改目录').waitFor()
  await pc.locator('.dialog h2 button').click()
  await pc.getByText('断开连接').click()
  await phone.getByText('连接已结束，请重新扫码').waitFor()
  assert.deepEqual(errors, [])
  console.log('Disconnect OK')
} finally {
  await browser?.close()
  await app.close()
}

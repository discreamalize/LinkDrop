const http = require('node:http')
const fs = require('node:fs')
const fsp = fs.promises
const os = require('node:os')
const path = require('node:path')
const { randomBytes, randomInt, randomUUID } = require('node:crypto')
const { pipeline } = require('node:stream/promises')
const { DatabaseSync } = require('node:sqlite')
const QR = require('qrcode')

const secret = () => randomBytes(24).toString('hex')
const minute = 60000
function addresses() {
  return Object.entries(os.networkInterfaces())
    .flatMap(([name, list]) =>
      list
        .filter(
          (i) =>
            i.family === 'IPv4' &&
            !i.internal &&
            /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(i.address),
        )
        .map((i) => ({ name, ip: i.address })),
    )
    .sort(
      (a, b) =>
        Number(/virtual|vmware|wsl|vethernet|docker/i.test(a.name)) -
        Number(/virtual|vmware|wsl|vethernet|docker/i.test(b.name)),
    )
}
function check(ok, message = '请求无效', status = 400) {
  if (!ok) throw Object.assign(new Error(message), { status })
}
function validName(name) {
  return (
    typeof name === 'string' &&
    name.length > 0 &&
    name.length <= 220 &&
    !/[<>:"/\\|?*\x00-\x1f\u202a-\u202e\u2066-\u2069]|[. ]$/.test(name) &&
    !/^(con|aux|nul|prn|com[0-9¹²³]|lpt[0-9¹²³]) *(?:\.|$)/i.test(name) &&
    Buffer.from(name).toString() === name
  )
}
async function commit(temp, dir, name) {
  const { ext, name: stem } = path.parse(name)
  for (let n = 0; n < 10000; n++) {
    const target = path.join(dir, n ? stem + ' (' + n + ')' + ext : name)
    try {
      // Exclusive creation keeps existing files safe even under concurrent uploads.
      try {
        await fsp.link(temp, target)
      } catch (err) {
        if (!['EPERM', 'ENOTSUP', 'EINVAL', 'ENOSYS'].includes(err.code)) throw err
        await fsp.copyFile(temp, target, fs.constants.COPYFILE_EXCL)
      }
      return path.basename(target)
    } catch (err) {
      if (err.code !== 'EEXIST') throw err
    }
  }
  check(false, '同名文件过多')
}
async function body(req) {
  check(Number(req.headers['content-length']) <= 131072, '请求过大', 413)
  const parts = []
  for await (const chunk of req) parts.push(chunk)
  try {
    return JSON.parse(Buffer.concat(parts).toString() || '{}')
  } catch {
    check(false)
  }
}
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
}
function publicFile({ id, name, size, up, status, bytes, date }) {
  return { id, name, size, up, status, bytes, date }
}
function createService({ root, directory, database = ':memory:' }) {
  const db = new DatabaseSync(database)
  db.exec('CREATE TABLE IF NOT EXISTS history (id TEXT PRIMARY KEY, data TEXT)')
  let history = db
    .prepare('SELECT data FROM history ORDER BY rowid DESC LIMIT 100')
    .all()
    .map((row) => JSON.parse(row.data))
  let peer,
    invite,
    server,
    host,
    qr,
    until,
    items = [],
    stopped = false
  const active = new Set()
  function rotate() {
    invite = secret()
    until = Date.now() + 5 * minute
    qr = null
  }
  function disconnect() {
    for (const stream of active) stream.destroy()
    peer = null
    items = []
    rotate()
  }
  function expire() {
    if (peer && Date.now() - peer.since > (peer.ok ? 60 : 2) * minute && !active.size) disconnect()
    if (!peer && until <= Date.now()) rotate()
  }
  function save(item) {
    item.status = 'done'
    item.bytes = item.size
    const data = publicFile(item)
    db.prepare('INSERT OR REPLACE INTO history VALUES (?,?)').run(item.id, JSON.stringify(data))
    db.exec(
      'DELETE FROM history WHERE rowid NOT IN (SELECT rowid FROM history ORDER BY rowid DESC LIMIT 100)',
    )
    history = [data, ...history.filter((i) => i.id !== item.id)].slice(0, 100)
  }
  function add(name, size, source) {
    const up = !source
    return {
      name,
      size,
      source,
      up,
      id: randomUUID(),
      status: up ? 'ask' : 'ready',
      bytes: 0,
      date: Date.now(),
    }
  }
  function desktop() {
    expire()
    const files = items.filter((i) => i.status !== 'done').map(publicFile)
    return {
      host,
      directory,
      qr: peer ? null : qr,
      until,
      peer: peer && { code: peer.code, ip: peer.ip, ok: peer.ok },
      files: [...files, ...history],
      pending: items.filter((i) => i.status === 'ask').map(publicFile),
      batch: latestBatch(),
    }
  }
  function latestBatch() {
    const batchId = items.find((i) => i.up)?.batchId
    if (!batchId) return []
    return items.filter((i) => i.batchId === batchId).map(publicFile)
  }
  function mobile() {
    return {
      ok: peer.ok,
      code: peer.code,
      host,
      files: peer.ok ? items.map(publicFile) : [],
      batch: latestBatch(),
    }
  }
  async function receive(req, item) {
    check(item.up && ['ready', 'error'].includes(item.status), '文件尚未获准接收', 409)
    check(Number(req.headers['content-length']) === item.size, '上传大小不匹配')
    item.status = 'busy'
    item.bytes = 0
    const dir = directory
    const temp = path.join(dir, '.linkdrop-' + randomUUID() + '.part')
    const owner = peer
    active.add(req)
    try {
      const disk = await fsp.statfs(dir)
      check(disk.bavail * disk.bsize >= item.size, '电脑磁盘空间不足', 507)
      req.on('data', (chunk) => {
        item.bytes += chunk.length
      })
      await pipeline(req, fs.createWriteStream(temp, { flags: 'wx' }))
      check(peer === owner && item.bytes === item.size, '传输已中断')
      item.name = await commit(temp, dir, item.name)
      save(item)
    } catch (err) {
      item.status = 'error'
      throw err
    } finally {
      active.delete(req)
      await fsp.unlink(temp).catch(() => {})
    }
  }
  async function download(res, item) {
    check(!item.up && ['ready', 'done'].includes(item.status), '当前不可下载', 409)
    item.status = 'busy'
    item.bytes = 0
    const owner = peer
    active.add(res)
    try {
      const stat = await fsp.stat(item.source)
      check(stat.size === item.size && stat.mtimeMs === item.modified, '源文件有变化，请重新发送', 409)
      res.writeHead(200, {
        'Content-Type': 'application/octet-stream',
        'Content-Length': item.size,
        'Content-Disposition':
          "attachment; filename*=UTF-8''" +
          encodeURIComponent(item.name).replace(/['()*]/g, (x) => '%' + x.charCodeAt(0).toString(16)),
      })
      const stream = fs.createReadStream(item.source)
      stream.on('data', (chunk) => {
        item.bytes += chunk.length
      })
      await pipeline(stream, res)
      if (peer === owner && item.bytes === item.size) save(item)
    } catch (err) {
      item.status = 'ready'
      item.bytes = 0
      throw err
    } finally {
      active.delete(res)
    }
  }
  async function route(req, res) {
    const { url, headers, method } = req
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; img-src 'self' blob:; frame-ancestors 'none'; object-src 'none'; base-uri 'none'",
    )
    check(
      headers.host === host && (!headers.origin || headers.origin === 'http://' + host),
      '来源无效',
      403,
    )
    if (url !== '/')
      check(
        !['cross-site', 'same-site'].includes(headers['sec-fetch-site']),
        '请用系统浏览器扫码打开',
        403,
      )
    if (method === 'GET' && (url === '/' || /^\/(assets\/)?[\w-]+\.(js|css|png|svg)$/.test(url))) {
      const file = path.join(root, url === '/' ? 'index.html' : url)
      check(fs.existsSync(file), '资源不存在', 404)
      res.setHeader('Content-Type', mime[path.extname(file)])
      return pipeline(fs.createReadStream(file), res)
    }
    expire()
    const send = (data) => {
      res.setHeader('Content-Type', 'application/json')
      res.end(JSON.stringify(data))
    }
    if (method === 'POST') check(headers['x-linkdrop'] === '1', '来源无效', 403)
    if (url === '/pair' && method === 'POST') {
      const data = await body(req)
      expire()
      check(!peer && data?.token === invite, '二维码已失效，请重新扫码', 403)
      peer = {
        key: secret(),
        code: String(randomInt(100000, 1000000)),
        ip: req.socket.remoteAddress,
        ok: false,
        since: Date.now(),
      }
      res.setHeader('Set-Cookie', 'ld=' + peer.key + '; HttpOnly; SameSite=Strict; Path=/')
      return send(mobile())
    }
    check(
      peer && headers.cookie?.split(/;\s*/).includes('ld=' + peer.key),
      '连接已结束，请重新扫码',
      401,
    )
    if (url === '/state' && method === 'GET') return send(mobile())
    if (url === '/leave' && method === 'POST') {
      disconnect()
      return send({})
    }
    check(peer.ok, '请在电脑确认', 403)
    if (url === '/offer' && method === 'POST') {
      const owner = peer
      const files = await body(req)
      check(
        peer === owner &&
          Array.isArray(files) &&
          files.length > 0 &&
          files.length <= 100 &&
          items.length + files.length <= 500,
        '每批最多 100 个文件，每次连接最多 500 个',
      )
      check(
        files.every((f) => validName(f?.name) && Number.isSafeInteger(f.size) && f.size >= 0),
        '文件名不适用于 Windows，请重命名后重试',
      )
      const batchId = randomUUID()
      const batch = files.map((f) => ({ ...add(f.name, f.size), batchId }))
      items.unshift(...batch)
      return send(batch.map(publicFile))
    }
    if (url === '/cancel' && method === 'POST') {
      const owner = peer
      const id = await body(req)
      const queued = items.find((i) => i.up && i.id === id)
      check(
        peer === owner && queued && ['ask', 'ready', 'error'].includes(queued.status),
        '文件状态已改变',
      )
      queued.status = 'revoked'
      return send({})
    }
    const item = items.find((i) => url === (i.up ? '/upload/' : '/download/') + i.id)
    check(item, '文件不存在', 404)
    if (item.up && method === 'POST') {
      await receive(req, item)
      return send(publicFile(item))
    }
    if (!item.up && method === 'GET') return download(res, item)
    check(false)
  }
  async function listen(ip, port = 53581) {
    if (server) {
      disconnect()
      server.close()
      server.closeAllConnections()
    }
    server = http.createServer((req, res) =>
      route(req, res).catch((err) => {
        if (res.headersSent) return res.destroy()
        res.writeHead(err.status || 500, { 'Content-Type': 'application/json' })
        res.end(
          JSON.stringify({ error: err.status ? err.message : '文件读写失败，请检查文件及目录权限' }),
        )
      }),
    )
    server.requestTimeout = 0
    server.setTimeout(120000)
    server.maxConnections = 32
    async function bind(p) {
      await new Promise((resolve, reject) => {
        server.once('error', reject)
        server.listen(p, ip, () => {
          server.removeListener('error', reject)
          resolve()
        })
      })
    }
    try {
      await bind(port)
    } catch (err) {
      if (err.code !== 'EADDRINUSE') throw err
      await bind(0)
    }
    host = ip + ':' + server.address().port
    rotate()
    return 'http://' + host
  }
  async function state() {
    expire()
    if (!peer && host && !qr) {
      const key = invite
      const image = await QR.toDataURL('http://' + host + '/#' + key, { margin: 4, scale: 8 })
      if (key === invite) qr = image
    }
    return desktop()
  }
  async function action(type, data) {
    expire()
    if (type === 'clear') {
      db.exec('DELETE FROM history')
      history = []
      return
    }
    if (type === 'refresh' && !peer) return rotate()
    check(peer, '请先扫码连接手机')
    if (type === 'leave' && peer.code === data) return disconnect()
    if (type === 'pair' && peer.code === data && !peer.ok) {
      peer.ok = true
      peer.since = Date.now()
      return
    }
    check(peer.ok, '请先确认配对')
    if (type === 'share') {
      const owner = peer
      check(
        data.length <= 100 && items.length + data.length <= 500,
        '每批最多 100 个文件，每次连接最多 500 个',
      )
      const batch = await Promise.all(
        data.map(async (source) => {
          const stat = await fsp.stat(source)
          check(stat.isFile(), '请选择普通文件')
          return { ...add(path.basename(source), stat.size, source), modified: stat.mtimeMs }
        }),
      )
      check(peer === owner, '连接已变更')
      items.unshift(...batch)
      return
    }
    if (['accept', 'reject', 'withdraw'].includes(type)) {
      for (const item of items.filter((i) => data.includes(i.id))) {
        if (type === 'withdraw' && !item.up && item.status === 'ready') item.status = 'revoked'
        else if (item.status === 'ask' && type !== 'withdraw')
          item.status = type === 'accept' ? 'ready' : 'rejected'
      }
      return
    }
    check(false, '连接已变更，请重试')
  }
  return {
    listen,
    state,
    action,
    setDir(dir) {
      directory = dir
    },
    close() {
      if (stopped) return
      stopped = true
      disconnect()
      server?.close()
      server?.closeAllConnections()
      db.close()
    },
  }
}
module.exports = { createService, addresses }

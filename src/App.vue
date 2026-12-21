<script setup lang="ts">
import { ref, computed, onMounted, shallowReactive } from 'vue'
import Selection from './Selection.vue'
import { formatSize as size } from './size'
import {
  Settings,
  ScanLine,
  Send,
  Layers,
  RefreshCw,
  Plus,
  FolderOpen,
  Monitor,
  Smartphone,
  Download,
  FileText,
  Image as Photo,
  CheckCircle2,
  X,
  LogOut,
  ArrowDownLeft,
  ArrowUpRight,
  Clock3,
  WifiOff,
} from 'lucide-vue-next'

type Item = {
  id: string
  name: string
  size: number
  date: number
  status: string
  up: boolean
  bytes: number
}
type Network = { name: string; ip: string }
type State = {
  host: string
  qr?: string
  until: number
  network?: Network
  networks: Network[]
  directory: string
  files: Item[]
  pending: Item[]
  batch: Item[]
  peer?: { ok: boolean; ip: string; code: string }
  ok?: boolean
  code?: string
}
const desktop = (window as any).desktop
const s = ref<State>(),
  settings = ref(false),
  dragging = ref(false),
  input = ref<HTMLInputElement>()
const notice = ref(''),
  error = ref(''),
  offline = ref(false),
  busy = ref(false),
  now = ref(Date.now())
const staged = ref<File[]>([])
const paired = computed(() => (desktop ? s.value?.peer?.ok : s.value?.ok))
const files = computed(() => s.value?.files || [])
const inbox = computed(() => files.value.filter((i) => !i.up && i.status !== 'revoked'))
const sent = computed(() => files.value.filter((i) => i.up))
const statuses: Record<string, string> = {
  ask: '等待电脑确认',
  ready: '等待下载',
  rejected: '已拒收',
  done: '传输完成',
  error: '传输失败',
  revoked: '已撤回',
  busy: '传输中',
}
const batch = computed(() => s.value?.batch || [])
const completed = computed(() => batch.value.filter((i) => i.status === 'done').length)
const totalSize = (list: Item[]) => list.reduce((n, i) => n + i.size, 0)
const received = computed(() =>
  batch.value.reduce((n, i) => n + (['done', 'busy'].includes(i.status) ? i.bytes : 0), 0),
)
const time = (t: number) =>
  new Date(t).toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })
const image = (name: string) => /\.(heic|webp|jpe?g|gif|png|bmp|avif|tiff)$/i.test(name)
let timer: number
function warn(e: any) {
  notice.value = String(e?.message || e).replace(/^Error invoking remote method .*?: Error: /, '')
  clearTimeout(timer)
  timer = window.setTimeout(() => (notice.value = ''), 5000)
}
async function request(url: string, data?: unknown) {
  const res = await fetch(
    '/' + url,
    data === undefined
      ? {}
      : {
          method: 'POST',
          headers: { 'X-LinkDrop': '1' },
          body: data instanceof File ? data : JSON.stringify(data),
        },
  )
  const json = await res.json()
  if (!res.ok) {
    if (res.status === 401 || res.status === 403) {
      error.value = json.error
      s.value = undefined
    }
    throw Error(json.error)
  }
  return json
}
const queue = shallowReactive(new Map<string, File>())
const failed = shallowReactive(new Map<string, string>())
const attempts = new Map<string, number>()
const inFlight = new Set<string>()
const nextTry = new Map<string, number>()
function forget(id: string) {
  queue.delete(id)
  attempts.delete(id)
  nextTry.delete(id)
  failed.delete(id)
}
function retry(id: string) {
  failed.delete(id)
  nextTry.delete(id)
  attempts.delete(id)
  void poll()
}
async function submit(files: File[]) {
  const offered: Item[] = await request(
    'offer',
    files.map(({ name, size }) => ({ name, size })),
  )
  offered.forEach((item, i) => queue.set(item.id, files[i]))
  await poll()
}
async function cancel(id: string) {
  try {
    await request('cancel', id)
    forget(id)
    await poll()
  } catch (e) {
    warn(e)
  }
}
let polling = false
async function uploadOne(id: string, file: File) {
  inFlight.add(id)
  try {
    await request('upload/' + id, file)
    // Wait for the next server snapshot before releasing the File.
    nextTry.set(id, Infinity)
  } catch (e: any) {
    const n = (attempts.get(id) || 0) + 1
    attempts.set(id, n)
    if (n < 3) nextTry.set(id, Date.now() + n * 800)
    else {
      failed.set(id, e?.message || '上传失败')
      warn(file.name + ' 上传失败，可在发送记录中重试')
    }
  } finally {
    inFlight.delete(id)
  }
}
function scheduleUploads() {
  for (const { id, status } of sent.value) {
    if (['rejected', 'done', 'revoked'].includes(status)) {
      forget(id)
      continue
    }
    if (inFlight.size >= 3 || !['ready', 'error'].includes(status)) continue
    const file = queue.get(id)
    if (file && !inFlight.has(id) && !failed.has(id) && (nextTry.get(id) || 0) <= Date.now())
      void uploadOne(id, file)
  }
}
async function poll() {
  if (polling || error.value) return
  polling = true
  try {
    const state: State = desktop ? await desktop.call('state') : await request('state')
    s.value = state
    offline.value = false
    now.value = Date.now()
    if (!desktop && state.ok) scheduleUploads()
  } catch (e) {
    offline.value = true
  } finally {
    polling = false
  }
}
onMounted(async () => {
  const token = location.hash.slice(1)
  if (!desktop && token) {
    history.replaceState(null, '', '/')
    try {
      s.value = await request('pair', { token })
    } catch (e: any) {
      error.value = e.message
    }
  }
  await poll()
  setInterval(poll, 650)
  document.addEventListener('visibilitychange', poll)
})
async function act(type: string, data?: unknown) {
  try {
    if (desktop) await desktop.call(type, data)
    else {
      await request(type, {})
      error.value = '已断开连接，请重新扫码'
      s.value = undefined
    }
    await poll()
  } catch (e) {
    warn(e)
  }
}
async function choose(list?: FileList | File[] | null) {
  dragging.value = false
  if (!list?.length || busy.value) return
  const files = Array.from(list)
  if (input.value) input.value.value = ''
  if (!paired.value) {
    staged.value = files
    return
  }
  busy.value = true
  try {
    await desktop.share(files)
    staged.value = []
    await poll()
  } catch (e) {
    warn(e)
  } finally {
    busy.value = false
  }
}
const pendingIds = () => s.value?.pending.map((i) => i.id)
function clearHistory() {
  void act('clear')
  settings.value = false
}
const minutesLeft = computed(() => Math.max(1, Math.ceil(((s.value?.until || 0) - now.value) / 60000)))
</script>

<template>
  <header>
    <div class="bar">
      <img src="/plane.svg" alt="" /><strong>轻传 LinkDrop</strong>
      <span class="online" :class="{ off: offline || error || (desktop && !s?.network) }">{{
        offline ? '正在重连' : error ? '未连接' : desktop && !s?.network ? '网络未连接' : '局域网在线'
      }}</span>
      <button v-if="desktop" class="icon gear" title="设置" @click="settings = true">
        <Settings />
      </button>
    </div>
  </header>
  <main :class="{ phone: !desktop }">
    <section v-if="error || !s" class="center">
      <WifiOff v-if="error || offline" :size="42" />
      <h2>{{ error || (offline ? '连接失败，请检查电脑和 Wi-Fi' : '正在连接…') }}</h2>
      <p v-if="error">打开电脑端轻传，用手机浏览器扫描新二维码。</p>
    </section>
    <template v-else>
      <div class="top">
        <section v-if="desktop">
          <h2><ScanLine />{{ s.peer ? '手机连接' : '扫码连接' }}</h2>
          <div v-if="s.peer" class="center">
            <Smartphone :size="48" />
            <h2>{{ paired ? '手机已连接' : '核对手机上的确认码' }}</h2>
            <b v-if="!paired" class="code">{{ s.peer.code }}</b>
            <p>{{ s.peer.ip }}</p>
            <div class="actions">
              <button @click="act('leave', s.peer.code)">{{ paired ? '断开连接' : '拒绝' }}</button>
              <button v-if="!paired" class="blue" @click="act('pair', s.peer.code)">允许连接</button>
            </div>
          </div>
          <template v-else>
            <div v-if="s.network" class="scan">
              <div class="qr"><img v-if="s.qr" :src="s.qr" alt="扫码连接二维码" /></div>
              <p>手机与电脑连接同一局域网 · {{ minutesLeft }} 分钟内有效</p>
            </div>
            <div v-else class="center">
              <WifiOff :size="40" />
              <p>请连接 Wi-Fi 或有线局域网</p>
            </div>
            <div class="ip">
              本机 IP <b>{{ s.network?.ip || '未连接' }}</b>
              <button @click="act('network', s.network?.ip)"><RefreshCw />刷新</button>
            </div>
          </template>
        </section>
        <section v-else-if="!paired" class="center">
          <Monitor :size="44" />
          <h2>请在电脑上允许连接</h2>
          <p>核对两端确认码是否一致</p>
          <b class="code">{{ s.code }}</b>
          <button @click="act('leave')">取消连接</button>
        </section>
        <section v-else class="computer">
          <Monitor />
          <div>
            <b>已连接电脑</b><small>{{ s.host }}</small>
          </div>
          <button class="icon" title="断开连接" @click="act('leave')"><LogOut /></button>
        </section>
        <section v-if="desktop || paired" class="send">
          <Selection v-if="!desktop" :submit="submit" />
          <h2 v-if="desktop"><Send />发送文件</h2>
          <div
            v-if="desktop"
            class="drop"
            :class="{ dragging }"
            @dragover.prevent="dragging = true"
            @dragleave="dragging = false"
            @drop.prevent="choose($event.dataTransfer?.files)"
          >
            <img src="/folder.png" alt="" draggable="false" />
            <h3>
              {{
                staged.length
                  ? '已选 ' + staged.length + ' 个文件'
                  : desktop
                    ? '拖放文件到这里'
                    : '发送到电脑'
              }}
            </h3>
            <p v-if="staged.length">{{ paired ? '确认发送到已连接的手机' : '连接手机后即可发送' }}</p>
            <div class="actions">
              <button v-if="staged.length" @click="staged = []">取消</button>
              <button
                v-if="staged.length && paired"
                class="blue"
                :disabled="busy"
                @click="choose(staged)"
              >
                发送
              </button>
              <template v-else>
                <button class="blue" :disabled="busy" @click="input?.click()"><Plus />选择文件</button>
              </template>
            </div>
            <input type="file" ref="input" multiple hidden @change="choose(input?.files)" />
          </div>
        </section>
      </div>
      <template v-if="desktop || paired">
        <section v-if="batch.length" class="batch" aria-live="polite">
          <b>{{ desktop ? '最近接收' : '最近发送' }} · 已完成 {{ completed }} / {{ batch.length }}</b>
          <small>{{ size(received) }} / {{ size(totalSize(batch)) }}</small>
          <progress
            :value="totalSize(batch) ? received : completed"
            :max="totalSize(batch) || batch.length"
          />
          <p v-if="batch.every((i) => i.status === 'done')" class="done">
            本批 {{ batch.length }} 个文件已全部保存到电脑
          </p>
          <p v-else-if="batch.some((i) => ['rejected', 'revoked'].includes(i.status))">
            部分文件已拒收或撤回，请查看记录。
          </p>
          <p v-else-if="batch.some((i) => failed.has(i.id) || i.status === 'error')" class="error">
            部分文件未传完，请在手机发送记录中查看重试状态。
          </p>
          <p v-else-if="batch.some((i) => i.status === 'ask')">等待电脑确认接收</p>
          <p v-else>传输中，请保持手机页面开启</p>
        </section>
        <section
          v-for="group in desktop ? ['传输记录'] : ['来自电脑', '发送记录']"
          :key="group"
          class="history"
        >
          <h2>
            <component :is="desktop ? Layers : group === '来自电脑' ? Download : Send" />{{ group }}
            <button v-if="desktop" class="icon" title="打开接收目录" @click="act('open')">
              <FolderOpen />
            </button>
          </h2>
          <div v-if="desktop && files.length" class="row labels">
            <span>文件名</span><span>时间</span><span>状态</span>
          </div>
          <div
            v-for="f in desktop ? files : group === '来自电脑' ? inbox : sent"
            :key="f.id"
            class="row"
          >
            <div class="file">
              <component :is="image(f.name) ? Photo : FileText" :class="{ doc: !image(f.name) }" />
              <div>
                <b :title="f.name">{{ f.name }}</b><small
                  ><component v-if="desktop" :is="f.up ? ArrowDownLeft : ArrowUpRight" />{{
                    desktop ? (f.up ? '接收' : '发送') : time(f.date)
                  }}
                  · {{ size(f.size) }}</small
                >
              </div>
            </div>
            <span v-if="desktop">{{ time(f.date) }}</span>
            <a
              v-if="!desktop && !f.up && f.status !== 'busy'"
              :href="'/download/' + f.id"
              :download="f.name"
              >{{ f.status === 'done' ? '再次下载' : '下载' }}</a
            >
            <div v-else-if="f.status === 'busy'" class="progress">
              {{ Math.floor((100 * f.bytes) / (f.size || 1)) }}%<progress
                :value="f.bytes"
                :max="f.size || 1"
              />
            </div>
            <span v-else-if="!desktop && f.up && ['ask', 'ready', 'error'].includes(f.status)">
              <button v-if="failed.has(f.id)" :title="failed.get(f.id)" @click="retry(f.id)">
                重试
              </button>
              <template v-else>{{
                queue.has(f.id)
                  ? f.status === 'ask'
                    ? '等待确认'
                    : attempts.has(f.id)
                      ? '重试中'
                      : '等待上传'
                  : '请重新选择文件'
              }}</template>
              <button class="icon" title="取消上传" @click="cancel(f.id)"><X /></button>
            </span>
            <span v-else :class="f.status"
              ><CheckCircle2 v-if="f.status === 'done'" />{{
                f.up && f.status === 'ready' ? '等待上传' : statuses[f.status]
              }}
              <button
                class="icon"
                v-if="desktop && !f.up && f.status === 'ready'"
                title="撤回"
                @click="act('withdraw', [f.id])"
              >
                <X />
              </button>
            </span>
          </div>
          <p v-if="!(desktop ? files : group === '来自电脑' ? inbox : sent).length" class="empty">
            <Clock3 />{{ group === '来自电脑' ? '暂无待下载文件' : '暂无传输记录' }}
          </p>
        </section>
        <footer>
          {{
            desktop
              ? '仅在可信局域网中使用 · HTTP 传输未加密'
              : '传输时请保持页面开启 · 仅在可信网络使用'
          }}
        </footer>
      </template>
      <div v-if="desktop && (settings || s.pending.length)" class="mask">
        <section v-if="settings" class="dialog">
          <h2>
            <Settings />设置<button class="icon" @click="settings = false"><X /></button>
          </h2>
          <h4>接收文件夹</h4>
          <p>{{ s.directory }}</p>
          <div class="actions">
            <button @click="act('folder')">更改目录</button
            ><button @click="act('open')">打开目录</button>
          </div>
          <h4>局域网地址</h4>
          <select
            :disabled="!!s.peer"
            :value="s.network?.ip"
            @change="act('network', ($event.target as HTMLSelectElement).value)"
          >
            <option v-for="n in s.networks" :key="n.ip" :value="n.ip">{{ n.name }} · {{ n.ip }}</option>
          </select>
          <p>
            {{
              s.peer
                ? '请断开连接后切换网卡。'
                : '扫码连不上时，请检查网卡及 Windows 专用网络防火墙权限。'
            }}
          </p>
          <button @click="clearHistory">清空已完成记录</button>
        </section>
        <section v-else class="dialog">
          <h2><Download />手机请求发送 {{ s.pending.length }} 个文件</h2>
          <p>合计 {{ size(totalSize(s.pending)) }} · 同名文件自动编号</p>
          <div class="names">
            <p v-for="i of s.pending" :key="i.id">{{ i.name }} · {{ size(i.size) }}</p>
          </div>
          <p>保存到 {{ s.directory }}</p>
          <div class="actions">
            <button @click="act('reject', pendingIds())">拒收</button>
            <button class="blue" @click="act('accept', pendingIds())">
              接收全部（{{ s.pending.length }}）
            </button>
          </div>
        </section>
      </div>
    </template>
  </main>
  <div v-if="notice" class="toast" role="alert">{{ notice }}</div>
</template>

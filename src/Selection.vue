<script setup lang="ts">
import { computed, ref, shallowRef, onUnmounted } from 'vue'
import { Image as Photo, FileText, Plus, X, Send, FolderOpen } from 'lucide-vue-next'
import Album from './Album.vue'
import { formatSize } from './size'

const props = defineProps<{ submit: (files: File[]) => Promise<void> }>()
type Entry = { file: File; key: number; preview?: string }
const entries = shallowRef<Entry[]>([])
const busy = ref(false),
  message = ref('')
const album = shallowRef<File[]>([])
const canBrowse = 'webkitdirectory' in document.createElement('input')
const singlePhoto = ref(false)
const imageTypes =
  'image/jpeg,image/png,image/webp,image/heic,image/heif,image/gif,image/avif,image/bmp,image/tiff'
// Keep each native control mounted. A picker may emit multiple results for
// one interaction. input and change often refer to the same File objects.
const seen = new WeakSet<File>()
let photoCount = 0
function begin(event: Event) {
  const input = event.currentTarget as HTMLInputElement
  input.value = ''
  photoCount = 0
  message.value = ''
}
function readSelection(event: Event) {
  const input = event.currentTarget as HTMLInputElement
  const fresh = Array.from(input.files || []).filter((file) => !seen.has(file))
  if (!fresh.length) return
  fresh.forEach((file) => seen.add(file))
  photoCount += fresh.length
  singlePhoto.value = input.name === 'photos' && photoCount === 1
  append(fresh)
}
function browse(event: Event) {
  const input = event.currentTarget as HTMLInputElement
  const photos = Array.from(input.files || []).filter((f) =>
    /\.(jpe?g|png|webp|heic|heif|gif|avif|bmp|tiff?)$/i.test(f.name),
  )
  if (!photos.length) {
    message.value = '这里没有可选照片，请选择存放照片的文件夹。'
    return
  }
  album.value = photos.sort((a, b) => b.lastModified - a.lastModified)
}
function closeAlbum() {
  album.value = []
  if (folder.value) folder.value.value = ''
}
const folder = ref<HTMLInputElement>()
function addAlbum(files: File[]) {
  append(files)
  singlePhoto.value = false
  closeAlbum()
}
const total = computed(() => entries.value.reduce((sum, e) => sum + e.file.size, 0))
let key = 0
function append(list?: FileList | File[] | null) {
  if (!list?.length || busy.value) return
  const chosen = Array.from(list)
  if (entries.value.length + chosen.length > 100) {
    message.value = '本次未添加。每批最多 100 个文件，请分批发送。'
    return
  }
  const next = entries.value.slice()
  for (const file of chosen) {
    const preview =
      next.length < 4 && /^image\/(jpeg|png|webp)$/i.test(file.type)
        ? URL.createObjectURL(file)
        : undefined
    next.push({ file, key: ++key, preview })
  }
  entries.value = next
  message.value = ''
}
function remove(key?: number) {
  entries.value = entries.value.filter((e) => {
    if (key !== undefined && key !== e.key) return true
    if (e.preview) URL.revokeObjectURL(e.preview)
    return false
  })
  if (!entries.value.length) singlePhoto.value = false
  message.value = ''
}
async function send() {
  if (busy.value || !entries.value.length) return
  busy.value = true
  try {
    await props.submit(entries.value.map((e) => e.file))
    remove()
  } catch (e: any) {
    message.value = e.message || '提交失败，请重试'
  } finally {
    busy.value = false
  }
}
onUnmounted(() => remove())
</script>
<template>
  <div
    class="drop picker"
    :class="{ editing: entries.length }"
    @dragover.prevent
    @drop.prevent="append($event.dataTransfer?.files)"
  >
    <template v-if="!entries.length">
      <img src="/folder.png" alt="" draggable="false" />
      <h3>发送到电脑</h3>
    </template>
    <template v-else>
      <div class="selectionHead">
        <strong aria-live="polite">已选 {{ entries.length }} 个文件</strong>
        <small>{{ formatSize(total) }}</small>
        <button class="clear" :disabled="busy" @click="remove()">清空</button>
      </div>
      <div class="selectionList">
        <div v-for="(entry, index) in entries" :key="entry.key" class="picked">
          <img
            v-if="entry.preview"
            :src="entry.preview"
            alt=""
            @error="($event.target as HTMLImageElement).hidden = true"
          />
          <FileText v-else />
          <div>
            <b>{{ entry.file.name }}</b><small>{{ formatSize(entry.file.size) }}</small>
          </div>
          <button
            class="icon"
            :disabled="busy"
            :aria-label="'移除第 ' + (index + 1) + ' 项'"
            @click="remove(entry.key)"
          >
            <X />
          </button>
        </div>
      </div>
    </template>
    <div class="pickActions">
      <label class="pickControl" :class="{ blue: !entries.length }">
        <Photo />多选照片
        <input
          type="file"
          name="photos"
          multiple
          :accept="imageTypes"
          :disabled="busy"
          aria-label="多选照片"
          @click="begin"
          @input="readSelection"
          @change="readSelection"
        />
      </label>
      <label class="pickControl">
        <Plus />选择文件
        <input
          type="file"
          name="files"
          multiple
          :disabled="busy"
          aria-label="选择文件"
          @click="begin"
          @input="readSelection"
          @change="readSelection"
        />
      </label>
    </div>
    <p class="hint" v-if="singlePhoto">
      浏览器这次只返回了 1 张。{{
        canBrowse ? '想一次选多张？可从照片文件夹勾选。' : '请点「选择文件」，在文件管理器长按多选。'
      }}
    </p>
    <label v-if="canBrowse && entries.length < 100" class="pickControl folderLink">
      <FolderOpen />从文件夹勾选照片
      <input
        type="file"
        name="album"
        ref="folder"
        webkitdirectory
        multiple
        :disabled="busy"
        aria-label="从文件夹勾选照片"
        @click="begin"
        @change="browse"
      />
    </label>
    <small v-if="canBrowse && !entries.length" class="hint">文件夹仅在手机预览，勾选后再发送</small>
    <p v-if="message" class="error" role="alert">{{ message }}</p>
    <button v-if="entries.length" :disabled="busy" class="blue submit" @click="send">
      <Send />{{ busy ? '正在提交…' : '发送 ' + entries.length + ' 个文件' }}
    </button>
    <Teleport to="body">
      <Album
        v-if="album.length"
        :photos="album"
        :limit="100 - entries.length"
        @add="addAlbum"
        @close="closeAlbum"
      />
    </Teleport>
  </div>
</template>
<style scoped>
.pickActions {
  display: flex;
  gap: 10px;
  justify-content: center;
  width: 100%;
}
.pickControl {
  position: relative;
  overflow: hidden;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  background: #fff;
  border: 1px solid #cddfff;
  border-radius: 10px;
  color: var(--blue);
  padding: 12px 14px;
  font-weight: 600;
}
.pickControl.blue {
  background: var(--blue);
  color: white;
  border-color: var(--blue);
}
.pickControl svg {
  width: 19px;
  height: 19px;
}
.pickControl input {
  opacity: 0;
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  cursor: pointer;
  font-size: 16px;
}
.pickControl:focus-within {
  outline: 2px solid #73a9ff;
  outline-offset: 2px;
}
.folderLink {
  font-weight: 500;
  background: none;
  border: 0;
  padding: 7px 10px;
  font-size: 14px;
}
.folderLink + .hint {
  margin-top: -14px;
}
@media (max-width: 355px) {
  .pickControl {
    padding: 10px 8px;
    font-size: 14px;
  }
}
.picker {
  padding: 18px 14px;
  gap: 14px;
}
.editing {
  background: white;
  border: 1px solid var(--line);
  text-align: left;
}
.selectionHead,
.picked {
  display: flex;
  align-items: center;
  gap: 9px;
  width: 100%;
}
.selectionHead small {
  margin: 0;
}
.clear {
  margin-left: auto;
  padding: 4px 6px !important;
  border: 0;
  font-size: 14px !important;
}
.selectionList {
  width: 100%;
  max-height: 235px;
  overflow: auto;
}
.picked {
  padding: 8px 0;
  border-top: 1px solid #e8eff7;
}
.picked div {
  flex: 1;
  min-width: 0;
}
.picked img,
.picked > svg {
  width: 38px;
  height: 38px;
  border-radius: 8px;
  object-fit: cover;
  color: var(--blue);
}
.picked b {
  display: block;
  font-weight: 500;
  white-space: nowrap;
  text-overflow: ellipsis;
  overflow: hidden;
}
.picked button {
  padding: 7px !important;
}
.hint {
  font-size: 13px;
  text-align: center;
  max-width: 320px;
}
.submit {
  width: 100%;
}
</style>

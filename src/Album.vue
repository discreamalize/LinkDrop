<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue'
import { Check, ChevronLeft, ChevronRight, X } from 'lucide-vue-next'
const props = defineProps<{ photos: File[]; limit: number }>()
const emit = defineEmits<{ add: [files: File[]]; close: [] }>()
const count = 12
const page = ref(0)
const pages = computed(() => Math.ceil(props.photos.length / count))
const chosen = ref(new Set<number>())
const cells = shallowRef<{ index: number; name: string; url: string }[]>([])
watch(
  page,
  (p, _, cleanup) => {
    const start = p * count
    const group = props.photos.slice(start, start + count).map((file, i) => ({
      index: start + i,
      name: file.name,
      url: URL.createObjectURL(file),
    }))
    cells.value = group
    cleanup(() => group.forEach((cell) => URL.revokeObjectURL(cell.url)))
  },
  { immediate: true },
)
function toggle(index: number) {
  if (chosen.value.has(index)) chosen.value.delete(index)
  else if (chosen.value.size < props.limit) chosen.value.add(index)
}
const all = computed(() => cells.value.every((i) => chosen.value.has(i.index)))
function togglePage() {
  const clear = all.value
  for (const cell of cells.value) {
    if (clear) chosen.value.delete(cell.index)
    else if (chosen.value.size < props.limit) chosen.value.add(cell.index)
  }
}
</script>
<template>
  <div class="album" role="dialog" aria-modal="true" aria-label="从文件夹选照片">
    <div class="albumBody">
      <div class="tools">
        <h2>选择照片</h2>
        <button class="icon" aria-label="关闭相册" @click="emit('close')"><X /></button>
      </div>
      <div class="tools">
        <small>共 {{ photos.length }} 张 · 最新在前</small>
        <button @click="togglePage">{{ all ? '取消本页' : '全选本页' }}</button>
      </div>
      <div class="grid">
        <button
          v-for="cell in cells"
          :key="cell.index"
          :aria-label="cell.name"
          :aria-pressed="chosen.has(cell.index)"
          @click="toggle(cell.index)"
        >
          <img :src="cell.url" :alt="cell.name" decoding="async" />
          <span><Check v-if="chosen.has(cell.index)" /></span>
        </button>
      </div>
      <div class="tools" v-if="pages > 1">
        <button :disabled="!page" @click="page--"><ChevronLeft />上页</button>
        <small>{{ page + 1 }} / {{ pages }}</small>
        <button :disabled="page + 1 >= pages" @click="page++">下页<ChevronRight /></button>
      </div>
      <p>
        {{ chosen.size === limit ? '已达到本批上限' : '仅在手机上预览，点击发送后才会提交所选照片。' }}
      </p>
      <button
        class="blue"
        :disabled="!chosen.size"
        @click="
          emit(
            'add',
            Array.from(chosen, (i) => photos[i]),
          )
        "
      >
        添加 {{ chosen.size }} 张照片
      </button>
    </div>
  </div>
</template>
<style scoped>
.album {
  position: fixed;
  inset: 0;
  background: #f5f8fd;
  overflow: auto;
  z-index: 10;
  overscroll-behavior: contain;
}
.albumBody {
  max-width: 560px;
  margin: auto;
  padding: 14px 16px 28px;
  display: grid;
  gap: 14px;
  text-align: left;
}
.tools {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
}
.grid button {
  display: block;
  position: relative;
  aspect-ratio: 1;
  overflow: hidden;
  background: #e5edf9;
  border: 0;
  padding: 0 !important;
}
.album .grid img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.grid span {
  position: absolute;
  right: 7px;
  top: 7px;
  border: 2px solid #fff;
  border-radius: 50%;
  background: #0003;
  display: grid;
  place-items: center;
  width: 23px;
  height: 23px;
}
.grid [aria-pressed='true'] {
  outline: 3px solid var(--blue);
  outline-offset: -3px;
}
.grid [aria-pressed='true'] span {
  color: white;
  background: var(--blue);
}
.grid span svg {
  width: 16px;
  height: 16px;
}
.tools button {
  font-size: 14px !important;
  padding: 6px 10px !important;
}
.albumBody p {
  font-size: 13px;
  text-align: center;
}
</style>

<script lang="ts" setup>
import type { DropdownOption } from 'naive-ui';

import { computed, ref, watch } from 'vue';

import { IconifyIcon } from '@vben/icons';

import { NButton, NDropdown, NTooltip } from 'naive-ui';

import MediaPoster from '#/components/media/MediaPoster.vue';
import {
  downloadStateClass,
  downloadStateIcon,
  downloadStateLabel,
  normalizeDownloadState,
} from '#/utils/download-display';

interface DownloadTaskItem {
  category?: string;
  client_id?: string;
  content_profile?: string;
  downloader_color?: string;
  downloader_name?: string;
  id: string;
  image?: string;
  labels?: string[];
  name?: string;
  nomenu?: boolean;
  noprogress?: boolean;
  progress?: number | string;
  save_path?: string;
  site?: string;
  size?: null | number | string;
  speed?: null | number | string;
  state?: string;
  title?: string;
}

const props = withDefaults(
  defineProps<{
    downloaderColor?: string;
    favicon?: string;
    options?: DropdownOption[];
    selected?: boolean;
    torrent: DownloadTaskItem;
    viewMode?: 'grid' | 'list';
  }>(),
  {
    downloaderColor: 'hsl(var(--primary))',
    favicon: '',
    options: () => [],
    selected: false,
    viewMode: 'grid',
  },
);

const emit = defineEmits<{
  action: [key: string, torrent: DownloadTaskItem];
  toggle: [id: string];
}>();

const contextMenuShow = ref(false);
const contextMenuX = ref(0);
const contextMenuY = ref(0);
const faviconFailed = ref(false);

const displayTitle = computed(
  () => props.torrent.title || props.torrent.name || '未命名任务',
);
const showFileName = computed(() =>
  Boolean(props.torrent.name && props.torrent.name !== displayTitle.value),
);
const progressValue = computed(() => {
  const value = Number.parseFloat(String(props.torrent.progress ?? 0));
  return Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 0;
});
const progressLabel = computed(() => {
  const value = progressValue.value;
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
});
const stateText = computed(() => downloadStateLabel(props.torrent.state));
const stateClass = computed(() => downloadStateClass(props.torrent.state));
const stateIcon = computed(() => downloadStateIcon(props.torrent.state));
const normalizedState = computed(() =>
  normalizeDownloadState(props.torrent.state),
);
const isPaused = computed(() => normalizedState.value === 'paused');
const isDownloading = computed(() => normalizedState.value === 'downloading');
const canToggleState = computed(() => isPaused.value || isDownloading.value);
const toggleAction = computed(() => (isPaused.value ? 'start' : 'pause'));
const toggleTitle = computed(() =>
  isPaused.value ? '点击继续下载' : '点击暂停下载',
);
const siteInitial = computed(() =>
  (props.torrent.site || '?').charAt(0).toUpperCase(),
);
const hasSize = computed(
  () =>
    props.torrent.size !== null &&
    props.torrent.size !== undefined &&
    props.torrent.size !== '',
);
const displaySpeed = computed(() => {
  const speed = props.torrent.speed;
  if (speed === null || speed === undefined || speed === '') return '';
  if (speed === stateText.value) return '';
  return String(speed);
});
const hasSpeed = computed(() => Boolean(displaySpeed.value));
const speedParts = computed(() => {
  const match = /^↓\s*(\S+)\s+↑\s*(\S+)(?:\s+(.*))?$/.exec(
    displaySpeed.value.trim(),
  );
  return match ? { down: match[1], up: match[2], eta: match[3] || '' } : null;
});
const downloaderStyle = computed(() => ({
  backgroundColor: `color-mix(in srgb, ${props.downloaderColor} 10%, transparent)`,
  borderColor: `color-mix(in srgb, ${props.downloaderColor} 24%, transparent)`,
  color: props.downloaderColor,
}));
const progressStyle = computed(() => ({
  backgroundColor: isPaused.value
    ? 'hsl(var(--warning))'
    : props.downloaderColor,
  width: `${progressValue.value}%`,
}));

const TAG_COLORS = [
  'hsl(var(--primary))',
  'hsl(var(--success))',
  'var(--tblr-cyan)',
  'var(--tblr-purple)',
  'var(--tblr-orange)',
  'var(--tblr-pink)',
  'var(--tblr-teal)',
  'var(--tblr-indigo)',
  'var(--tblr-lime)',
  'hsl(var(--warning))',
  'hsl(var(--destructive))',
];

function getTagColor(tag: string) {
  const hash = [...tag].reduce((total, char) => total + char.charCodeAt(0), 0);
  return TAG_COLORS[hash % TAG_COLORS.length] || 'hsl(var(--primary))';
}

function tagBadgeStyle(tag: string) {
  const color = getTagColor(tag);
  return {
    backgroundColor: `color-mix(in srgb, ${color} 10%, transparent)`,
    borderColor: `color-mix(in srgb, ${color} 24%, transparent)`,
    color,
  };
}

function openContextMenu(event: MouseEvent) {
  if (props.torrent.nomenu) return;
  contextMenuX.value = event.clientX;
  contextMenuY.value = event.clientY;
  contextMenuShow.value = true;
}

function handleAction(key: number | string) {
  contextMenuShow.value = false;
  emit('action', String(key), props.torrent);
}

watch(
  () => props.favicon,
  () => {
    faviconFailed.value = false;
  },
);
</script>

<template>
  <article
    class="download-task-card"
    :class="[
      viewMode === 'grid' ? 'torrent-card' : 'torrent-list-item',
      `download-task-card--${viewMode}`,
      {
        'torrent-card-selected': viewMode === 'grid' && selected,
        'torrent-list-selected': viewMode === 'list' && selected,
      },
    ]"
    @contextmenu.prevent="openContextMenu"
  >
    <div class="task-card-main">
      <input
        type="checkbox"
        class="task-checkbox"
        :checked="selected"
        :aria-label="`选择任务 ${displayTitle}`"
        @click.stop
        @change="emit('toggle', torrent.id)"
      />

      <div class="task-poster">
        <MediaPoster
          v-if="torrent.image"
          :src="torrent.image"
          :content-profile="torrent.content_profile"
          :alt="displayTitle"
          class="task-poster-image"
        />
        <div v-else class="task-poster-placeholder">
          <IconifyIcon icon="lucide:film" class="size-8" />
        </div>
      </div>

      <div class="task-content">
        <NTooltip :show-arrow="false">
          <template #trigger>
            <h3 class="task-title">{{ displayTitle }}</h3>
          </template>
          <div class="task-tooltip-content">{{ displayTitle }}</div>
        </NTooltip>

        <NTooltip v-if="showFileName" :show-arrow="false">
          <template #trigger>
            <div class="task-file-name">
              <IconifyIcon icon="lucide:file-box" class="size-3.5" />
              <span>{{ torrent.name }}</span>
            </div>
          </template>
          <div class="task-tooltip-content">{{ torrent.name }}</div>
        </NTooltip>

        <div class="task-meta-row">
          <NTooltip v-if="torrent.site" :show-arrow="false">
            <template #trigger>
              <span class="task-badge site-badge">
                <span class="site-favicon">
                  <img
                    v-if="favicon && !faviconFailed"
                    :src="favicon"
                    alt=""
                    @error="faviconFailed = true"
                  />
                  <span v-else>{{ siteInitial }}</span>
                </span>
                <span class="task-badge-text">{{ torrent.site }}</span>
              </span>
            </template>
            {{ torrent.site }}
          </NTooltip>

          <span
            v-if="torrent.downloader_name"
            class="task-badge downloader-badge"
            :style="downloaderStyle"
          >
            <IconifyIcon icon="lucide:server" class="size-3" />
            <span class="task-badge-text">{{ torrent.downloader_name }}</span>
          </span>

          <span v-if="torrent.category" class="task-badge category-badge">
            <IconifyIcon icon="lucide:folder" class="size-3" />
            <span class="task-badge-text">{{ torrent.category }}</span>
          </span>
        </div>

        <div v-if="torrent.labels?.length" class="task-tags-row">
          <span
            v-for="tag in torrent.labels"
            :key="tag"
            class="task-tag"
            :style="tagBadgeStyle(tag)"
          >
            {{ tag }}
          </span>
        </div>

        <NTooltip v-if="torrent.save_path" :show-arrow="false">
          <template #trigger>
            <div class="task-save-path">
              <IconifyIcon icon="lucide:folder-down" class="size-3.5" />
              <span>{{ torrent.save_path }}</span>
            </div>
          </template>
          <div class="task-tooltip-content">{{ torrent.save_path }}</div>
        </NTooltip>
      </div>
    </div>

    <div
      class="task-progress-section"
      :class="{ 'task-progress-section--static': torrent.noprogress }"
    >
      <div v-if="!torrent.noprogress" class="task-progress-main">
        <div class="task-progress-heading">
          <span>下载进度</span>
          <strong>{{ progressLabel }}%</strong>
        </div>
        <div
          class="task-progress-track"
          role="progressbar"
          aria-label="下载进度"
          aria-valuemin="0"
          aria-valuemax="100"
          :aria-valuenow="progressValue"
        >
          <div class="task-progress-fill" :style="progressStyle"></div>
        </div>
      </div>

      <div class="task-transfer">
        <div class="task-metrics">
          <span v-if="hasSize" class="task-metric">
            <IconifyIcon icon="lucide:hard-drive" class="size-3.5" />
            {{ torrent.size }}
          </span>
          <span v-if="hasSpeed" class="task-metric task-speed">
            <IconifyIcon icon="lucide:gauge" class="size-3.5" />
            <template v-if="speedParts">
              <span class="task-speed-down">↓{{ speedParts.down }}</span>
              <span class="task-speed-up">↑{{ speedParts.up }}</span>
              <span v-if="speedParts.eta" class="task-speed-eta">
                {{ speedParts.eta }}
              </span>
            </template>
            <template v-else>{{ displaySpeed }}</template>
          </span>
        </div>
        <button
          v-if="canToggleState && !torrent.nomenu"
          type="button"
          class="task-state task-state--action"
          :class="stateClass"
          :title="toggleTitle"
          :aria-label="toggleTitle"
          @click.stop="emit('action', toggleAction, torrent)"
        >
          <IconifyIcon :icon="stateIcon" class="size-3.5" />
          {{ stateText }}
        </button>
        <span v-else-if="stateText" class="task-state" :class="stateClass">
          <IconifyIcon :icon="stateIcon" class="size-3.5" />
          {{ stateText }}
        </span>
      </div>
    </div>

    <div v-if="!torrent.nomenu" class="task-menu">
      <NDropdown trigger="click" :options="options" @select="handleAction">
        <NButton
          text
          class="task-menu-button"
          aria-label="任务操作"
          title="任务操作"
          @click.stop
        >
          <IconifyIcon icon="lucide:more-vertical" class="size-5" />
        </NButton>
      </NDropdown>
    </div>

    <NDropdown
      v-if="!torrent.nomenu"
      placement="bottom-start"
      trigger="manual"
      :show="contextMenuShow"
      :options="options"
      :x="contextMenuX"
      :y="contextMenuY"
      @clickoutside="contextMenuShow = false"
      @select="handleAction"
    />
  </article>
</template>

<style scoped>
.download-task-card {
  position: relative;
  display: flex;
  flex-direction: column;
  min-width: 0;
  max-width: 100%;
  height: 100%;
  overflow: hidden;
  background-color: hsl(var(--card));
  border: 1px solid hsl(var(--border));
  border-radius: var(--radius);
  transition:
    border-color 0.2s ease,
    box-shadow 0.2s ease;
}

.download-task-card:hover {
  border-color: hsl(var(--primary) / 22%);
  box-shadow: 0 4px 16px hsl(var(--foreground) / 7%);
}

.torrent-card-selected,
.torrent-list-selected {
  border-color: hsl(var(--primary) / 45%);
  box-shadow: 0 0 0 1px hsl(var(--primary) / 18%);
}

.task-card-main {
  display: flex;
  flex: 1;
  gap: 0.875rem;
  align-items: flex-start;
  min-width: 0;
  padding: 1rem 1rem 0.875rem;
}

.task-checkbox {
  flex-shrink: 0;
  width: 1rem;
  height: 1rem;
  margin: 0.25rem 0 0;
  accent-color: hsl(var(--primary));
  cursor: pointer;
}

/* 桌面端仅悬停/已选中时显示选择框，移动端保持常显 */
@media (min-width: 641px) {
  .task-checkbox {
    pointer-events: none;
    opacity: 0;
    transition: opacity 0.16s ease;
  }

  .download-task-card:hover .task-checkbox,
  .task-checkbox:focus-visible,
  .task-checkbox:checked {
    pointer-events: auto;
    opacity: 1;
  }
}

.task-poster {
  flex: 0 0 96px;
  width: 96px;
  height: 144px;
  overflow: hidden;
  background-color: hsl(var(--muted));
  border: 1px solid hsl(var(--border) / 70%);
  border-radius: var(--radius);
}

.task-poster-image,
.task-poster-placeholder {
  display: block;
  width: 100%;
  height: 100%;
}

.task-poster-image {
  object-fit: cover;
}

.task-poster-placeholder {
  display: flex;
  align-items: center;
  justify-content: center;
  color: hsl(var(--muted-foreground));
}

.task-content {
  flex: 1;
  min-width: 0;
  padding-right: 1.75rem;
}

.task-title {
  display: -webkit-box;
  margin: 0;
  overflow: hidden;
  -webkit-line-clamp: 2;
  font-size: 1rem;
  font-weight: 650;
  line-height: 1.4;
  color: hsl(var(--card-foreground));
  overflow-wrap: anywhere;
  -webkit-box-orient: vertical;
}

.task-tooltip-content {
  max-width: min(32rem, 80vw);
  overflow-wrap: anywhere;
}

.task-file-name,
.task-save-path {
  display: flex;
  gap: 0.375rem;
  align-items: center;
  min-width: 0;
  color: hsl(var(--muted-foreground));
}

.task-file-name {
  margin-top: 0.375rem;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 0.6875rem;
  line-height: 1.4;
}

.task-file-name > span,
.task-save-path > span {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.task-file-name > svg,
.task-save-path > svg {
  flex-shrink: 0;
}

.task-meta-row,
.task-tags-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.375rem;
  align-items: center;
  min-width: 0;
  margin-top: 0.5rem;
}

.task-badge {
  display: inline-flex;
  gap: 0.3125rem;
  align-items: center;
  min-width: 0;
  max-width: 100%;
  padding: 0.1875rem 0.4375rem;
  font-size: 0.6875rem;
  font-weight: 600;
  line-height: 1.25;
  border: 1px solid transparent;
  border-radius: 9999px;
}

.task-badge-text {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.site-badge {
  max-width: 12rem;
  color: hsl(var(--primary));
  background-color: hsl(var(--primary) / 8%);
  border-color: hsl(var(--primary) / 20%);
}

.site-favicon {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 1rem;
  height: 1rem;
  overflow: hidden;
  font-size: 0.625rem;
  font-weight: 700;
  background-color: hsl(var(--primary) / 12%);
  border-radius: 50%;
}

.site-favicon img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.downloader-badge {
  max-width: 11rem;
}

.category-badge {
  max-width: 9rem;
  color: hsl(var(--foreground) / 80%);
  background-color: hsl(var(--muted) / 65%);
  border-color: hsl(var(--border) / 75%);
}

.task-tags-row {
  gap: 0.25rem;
  margin-top: 0.375rem;
}

.task-tag {
  max-width: 100%;
  padding: 0.125rem 0.375rem;
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: 0.625rem;
  font-weight: 500;
  line-height: 1.35;
  white-space: nowrap;
  border: 1px solid;
  border-radius: 0.25rem;
}

.task-save-path {
  margin-top: 0.5rem;
  font-size: 0.6875rem;
  line-height: 1.4;
}

.task-progress-section {
  display: grid;
  grid-template-areas:
    'heading metrics state'
    'track track track';
  grid-template-columns: auto minmax(0, 1fr) auto;
  gap: 0.45rem 0.75rem;
  align-items: center;
  min-width: 0;
  min-height: 3.75rem;
  padding: 0.55rem 1rem 0.65rem;
  background-color: hsl(var(--muted) / 18%);
  border-top: 1px solid hsl(var(--border) / 55%);
}

.task-progress-section--static {
  display: flex;
  gap: 0.75rem;
  align-items: center;
  justify-content: flex-end;
}

.task-progress-main,
.task-transfer {
  display: contents;
}

.task-progress-heading {
  display: flex;
  grid-area: heading;
  gap: 0.5rem;
  align-items: baseline;
  justify-content: flex-start;
  min-height: 1.25rem;
  margin: 0;
  font-size: 0.6875rem;
  color: hsl(var(--muted-foreground));
}

.task-progress-heading strong {
  font-size: 0.9375rem;
  font-variant-numeric: tabular-nums;
  line-height: 1;
  color: hsl(var(--card-foreground));
}

.task-progress-track {
  grid-area: track;
  width: 100%;
  height: 0.5rem;
  overflow: hidden;
  background-color: hsl(var(--muted));
  border-radius: 9999px;
}

.task-progress-fill {
  height: 100%;
  border-radius: inherit;
  transition: width 0.4s ease;
}

.task-metrics {
  display: flex;
  flex-wrap: nowrap;
  grid-area: metrics;
  gap: 0.25rem 0.75rem;
  align-items: center;
  justify-content: flex-end;
  min-width: 0;
  overflow: hidden;
}

.task-metric,
.task-state {
  display: inline-flex;
  gap: 0.25rem;
  align-items: center;
  font-size: 0.6875rem;
  font-variant-numeric: tabular-nums;
  line-height: 1.25;
  white-space: nowrap;
}

.task-metric {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  color: hsl(var(--muted-foreground));
}

.task-speed {
  gap: 0.3rem;
  color: hsl(var(--foreground) / 82%);
}

.task-speed-down {
  font-weight: 600;
  color: hsl(var(--success));
}

.task-speed-up {
  font-weight: 600;
  color: hsl(var(--primary));
}

.task-speed-eta {
  color: hsl(var(--muted-foreground));
}

.task-state {
  grid-area: state;
  justify-self: end;
  font-weight: 600;
}

.task-progress-section--static .task-transfer {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 0.75rem;
  align-items: center;
  justify-content: flex-end;
}

.task-progress-section--static .task-metrics {
  display: flex;
}

.task-menu {
  position: absolute;
  top: 0.5rem;
  right: 0.5rem;
  z-index: 1;
}

.task-menu-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.75rem;
  height: 1.75rem;
  color: hsl(var(--muted-foreground));
  border-radius: 0.375rem;
}

.task-menu-button:hover {
  color: hsl(var(--foreground));
  background-color: hsl(var(--muted) / 70%);
}

.download-task-card--list .task-card-main {
  padding: 0.75rem 0.875rem;
}

.download-task-card--list .task-poster {
  flex-basis: 56px;
  width: 56px;
  height: 84px;
}

.download-task-card--list .task-title {
  -webkit-line-clamp: 1;
  font-size: 0.9375rem;
}

.download-task-card--list .task-meta-row {
  margin-top: 0.375rem;
}

.download-task-card--list .task-save-path {
  margin-top: 0.375rem;
}

@media (min-width: 1024px) {
  .download-task-card--list {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(17rem, 30%);
  }

  .download-task-card--list .task-progress-section {
    grid-template-columns: minmax(0, 1fr);
    gap: 0.5rem;
    align-content: center;
    min-height: 0;
    padding: 0.75rem 1rem;
    background-color: transparent;
    border-top: 0;
    border-left: 1px solid hsl(var(--border) / 55%);
  }

  .download-task-card--list .task-transfer {
    grid-template-rows: 1.5rem;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 0.75rem;
    justify-items: start;
    min-height: 1.5rem;
  }

  .download-task-card--list .task-metrics {
    justify-content: flex-start;
    height: 1.5rem;
  }

  .download-task-card--list .task-state {
    justify-self: end;
  }
}

@media (max-width: 640px) {
  .task-card-main,
  .download-task-card--list .task-card-main {
    gap: 0.625rem;
    padding: 0.75rem;
  }

  .task-checkbox {
    position: absolute;
    top: 0.875rem;
    left: 0.875rem;
    z-index: 2;
    margin: 0;
    background-color: hsl(var(--card) / 85%);
    border-radius: 0.25rem;
    box-shadow: 0 0 0 2px hsl(var(--card) / 85%);
  }

  .task-poster {
    flex-basis: 80px;
    width: 80px;
    height: 120px;
  }

  .download-task-card--list .task-poster {
    flex-basis: 64px;
    width: 64px;
    height: 96px;
  }

  .task-content {
    padding-right: 1.5rem;
  }

  .task-title,
  .download-task-card--list .task-title {
    font-size: 0.875rem;
  }

  .task-file-name,
  .task-save-path {
    font-size: 0.625rem;
  }

  .task-badge {
    max-width: 100%;
    padding: 0.125rem 0.375rem;
    font-size: 0.625rem;
  }

  .site-badge {
    max-width: 10rem;
  }

  .task-menu {
    top: 0.25rem;
    right: 0.25rem;
  }

  .task-menu-button {
    width: 2.25rem;
    height: 2.25rem;
  }

  .task-progress-section,
  .download-task-card--list .task-progress-section {
    gap: 0.35rem 0.5rem;
    padding: 0.625rem 0.75rem 0.7rem;
  }

  .task-transfer {
    gap: 0.375rem 0.625rem;
  }

  .task-metrics {
    gap: 0.375rem 0.625rem;
  }
}

@media (prefers-reduced-motion: reduce) {
  .download-task-card,
  .task-progress-fill {
    transition: none;
  }
}
</style>

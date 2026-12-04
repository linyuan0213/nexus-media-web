<script lang="ts" setup>
import { computed } from 'vue';

import { IconifyIcon } from '@vben/icons';

import { NButton } from 'naive-ui';

import MediaPoster from '#/components/media/MediaPoster.vue';
import { getContentProfileLabel } from '#/plugin-framework/loader';

interface HistoryItem {
  id: number | string;
  title: string;
  year: string;
  season: string;
  tmdbid: string;
  metadata_ref?: string;
  anchor_provider?: string;
  anchor_external_id?: string;
  provider_label?: string;
  image: string;
  content_profile?: string;
  total: number;
  start: number;
  desc: string;
  finishTime: string;
  type: 'movie' | 'tv';
  profile?: string;
}

interface Props {
  item: HistoryItem;
}

const props = defineProps<Props>();
const emit = defineEmits<{
  delete: [item: HistoryItem];
  reRss: [item: HistoryItem];
}>();

const detailUrl = computed(() => {
  const provider = String(props.item.anchor_provider || '').toLowerCase();
  const external = String(props.item.anchor_external_id || '');
  if (provider === 'douban' && external) {
    return `https://movie.douban.com/subject/${external}`;
  }
  if (provider === 'bangumi' && external) {
    return `https://bgm.tv/subject/${external}`;
  }
  if (String(props.item.tmdbid || '').match(/^\d+$/)) {
    const type = props.item.type === 'tv' ? 'tv' : 'movie';
    return `https://www.themoviedb.org/${type}/${props.item.tmdbid}`;
  }
  return '';
});

const typeLabel = computed(() => {
  const profile = props.item.profile || '';
  if (profile && profile !== 'default') {
    return getContentProfileLabel(profile) || profile;
  }
  return props.item.type === 'tv' ? '剧集' : '电影';
});

function openDetail() {
  if (detailUrl.value) {
    window.open(detailUrl.value, '_blank', 'noopener');
  }
}
</script>

<template>
  <article
    class="history-poster-card"
    :class="{ 'is-clickable': detailUrl }"
    @click="openDetail"
  >
    <div class="history-poster-wrap">
      <MediaPoster
        :src="item.image"
        :content-profile="item.content_profile"
        class="history-poster"
        :alt="item.title"
      />
      <span class="history-type-badge">{{ typeLabel }}</span>

      <div class="history-actions">
        <NButton
          size="small"
          type="primary"
          round
          @click.stop="emit('reRss', item)"
        >
          <template #icon>
            <IconifyIcon icon="lucide:rotate-cw" class="h-4 w-4" />
          </template>
          重新订阅
        </NButton>
        <NButton
          size="small"
          ghost
          round
          class="history-delete-button"
          @click.stop="emit('delete', item)"
        >
          <template #icon>
            <IconifyIcon icon="lucide:trash-2" class="h-4 w-4" />
          </template>
          删除
        </NButton>
      </div>
    </div>

    <div class="history-info">
      <div class="history-source">
        {{ item.provider_label || '订阅历史' }}
      </div>
      <div class="history-title" :title="item.title">
        {{ item.title }}
      </div>
      <div class="history-meta">
        <span v-if="item.year">{{ item.year }}</span>
        <span v-if="item.season">{{ item.season }}</span>
        <span v-if="item.total > 0">共 {{ item.total }} 集</span>
      </div>
      <div v-if="item.finishTime" class="history-finish">
        <IconifyIcon icon="lucide:check-circle" class="h-3 w-3" />
        {{ item.finishTime }}
      </div>
    </div>
  </article>
</template>

<style scoped>
.history-poster-card {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  min-width: 0;
  cursor: default;
}

.history-poster-card.is-clickable {
  cursor: pointer;
}

.history-poster-wrap {
  position: relative;
  aspect-ratio: 2 / 3;
  overflow: hidden;
  background: hsl(var(--muted));
  border: 1px solid hsl(var(--border) / 60%);
  border-radius: 0.5rem;
  transition:
    border-color 180ms ease,
    box-shadow 180ms ease,
    transform 180ms ease;
}

.history-poster-card:hover .history-poster-wrap {
  border-color: hsl(var(--primary) / 30%);
  box-shadow: 0 6px 20px hsl(var(--foreground) / 14%);
  transform: translateY(-1px);
}

.history-poster {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.history-type-badge {
  position: absolute;
  top: 0.375rem;
  left: 0.375rem;
  z-index: 3;
  padding: 0.125rem 0.375rem;
  font-size: 0.625rem;
  font-weight: 600;
  line-height: 1.2;
  color: hsl(var(--primary-foreground));
  background: hsl(var(--primary));
  border-radius: 0.25rem;
}

.history-actions {
  position: absolute;
  inset: 0;
  z-index: 2;
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
  align-items: center;
  justify-content: center;
  pointer-events: none;
  background: hsl(0deg 0% 0% / 48%);
  opacity: 0;
  transition: opacity 180ms ease;
}

.history-poster-card:hover .history-actions,
.history-poster-card:focus-within .history-actions {
  pointer-events: auto;
  opacity: 1;
}

.history-actions :deep(.n-button) {
  --n-height: 28px !important;
  --n-font-size: 12px !important;

  min-width: 6.5rem;
  border-radius: 9999px !important;
}

.history-actions :deep(.history-delete-button) {
  color: #fff;
  border-color: hsl(0deg 0% 100% / 60%);
}

.history-actions :deep(.history-delete-button:hover) {
  color: hsl(var(--destructive));
  border-color: hsl(var(--destructive));
}

.history-info {
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
  min-width: 0;
}

.history-source {
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: 0.625rem;
  font-weight: 500;
  color: hsl(var(--muted-foreground));
  white-space: nowrap;
}

.history-title {
  display: -webkit-box;
  overflow: hidden;
  -webkit-line-clamp: 2;
  font-size: 0.875rem;
  font-weight: 650;
  line-height: 1.35;
  color: hsl(var(--card-foreground));
  -webkit-box-orient: vertical;
}

.history-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 0.375rem;
  font-size: 0.6875rem;
  color: hsl(var(--muted-foreground));
}

.history-finish {
  display: inline-flex;
  gap: 0.25rem;
  align-items: center;
  font-size: 0.6875rem;
  color: hsl(var(--success));
}

@media (hover: none) {
  .history-actions {
    inset: auto 0 0;
    flex-direction: row;
    gap: 0.375rem;
    padding: 0.5rem;
    pointer-events: auto;
    background: linear-gradient(transparent, hsl(0deg 0% 0% / 72%));
    opacity: 1;
  }

  .history-actions :deep(.n-button) {
    --n-height: 36px !important;

    flex: 1;
    min-width: 0;
    font-size: 12px !important;
  }
}

@media (max-width: 640px) {
  .history-title {
    font-size: 0.8125rem;
  }
}
</style>

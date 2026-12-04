<script setup lang="ts">
import type { SiteSearchStatus } from '#/api/modules/media';
import type { MediaItem } from '#/components/search/types';

import { computed } from 'vue';

import { IconifyIcon } from '@vben/icons';

import MediaPoster from '#/components/media/MediaPoster.vue';

interface Props {
  target?: MediaItem | null;
  keyword: string;
  percentage: number;
  statusText?: string;
  sites?: SiteSearchStatus[];
  totalSites?: number;
  fallbackPoster?: string;
  contentProfile?: string;
  matchLabel?: string;
  matchMode?: 'fallback' | 'matched';
}

const props = withDefaults(defineProps<Props>(), {
  target: null,
  statusText: '',
  sites: () => [],
  totalSites: 0,
  fallbackPoster: '',
  contentProfile: '',
  matchLabel: '',
  matchMode: 'matched',
});

const progress = computed(() =>
  Math.max(0, Math.min(100, Math.round(props.percentage))),
);
const poster = computed(
  () => props.target?.poster || props.target?.image || props.fallbackPoster,
);
const profile = computed(
  () => props.target?.content_profile || props.contentProfile,
);
const latestSite = computed(() => props.sites.at(-1));
const stageStatus = computed(() => {
  if (progress.value >= 100) return '聚合完成';
  if (latestSite.value) return `已完成：${latestSite.value.name}`;
  return props.statusText || '正在连接索引器';
});
</script>

<template>
  <section
    class="search-progress-card"
    aria-label="资源搜索进度"
    aria-live="polite"
    aria-busy="true"
  >
    <div class="progress-heading">
      <div class="progress-poster-wrap">
        <MediaPoster
          v-if="poster"
          :src="poster"
          :content-profile="profile"
          class="progress-poster"
          :alt="`${target?.title || keyword} 海报`"
        />
        <div v-else class="progress-poster-empty" aria-hidden="true">
          <IconifyIcon icon="lucide:search" class="size-5" />
        </div>
      </div>
      <div class="progress-copy">
        <h2>正在搜索「{{ target?.title || keyword }}」</h2>
        <p>{{ statusText || '正在匹配索引站并聚合结果…' }}</p>
      </div>
      <strong class="progress-percentage">{{ progress }}%</strong>
    </div>
    <div v-if="matchLabel" class="progress-match">
      <IconifyIcon
        :icon="matchMode === 'matched' ? 'lucide:badge-check' : 'lucide:search'"
        class="size-3.5"
      />
      <span>{{ matchLabel }}</span>
    </div>
    <div
      class="progress-track"
      role="progressbar"
      :aria-valuenow="progress"
      aria-valuemin="0"
      aria-valuemax="100"
    >
      <span :style="{ width: `${progress}%` }"></span>
    </div>
    <div class="progress-status">
      <span>索引器 {{ sites.length }}/{{ totalSites || '—' }}</span>
      <span class="progress-stage">{{ stageStatus }}</span>
    </div>
  </section>
</template>

<style scoped>
.search-progress-card {
  width: 100%;
  max-width: 560px;
  padding: 28px;
  margin: 24px auto 0;
  background: hsl(var(--card));
  border: 1px solid hsl(var(--border) / 70%);
  border-radius: 20px;
  box-shadow: 0 16px 40px -30px hsl(var(--background-deep) / 35%);
}

html.theme-glass .search-progress-card {
  background:
    linear-gradient(hsl(var(--primary) / 6%), transparent 70%),
    hsl(var(--glass-surface) / var(--glass-card-opacity));
  border-color: hsl(
    var(--glass-card-border) / var(--glass-card-border-opacity)
  );
  box-shadow: 0 24px 64px hsl(var(--background-deep) / 32%);
  backdrop-filter: blur(28px) saturate(130%);
}

.progress-heading {
  display: flex;
  gap: 16px;
  align-items: center;
  margin-bottom: 22px;
}

.progress-poster-wrap {
  flex: 0 0 52px;
}

.progress-poster,
.progress-poster-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 52px;
  height: 74px;
  overflow: hidden;
  color: hsl(var(--muted-foreground));
  background: hsl(var(--muted) / 60%);
  border: 1px solid hsl(var(--border));
  border-radius: 8px;
}

.progress-copy {
  flex: 1;
  min-width: 0;
}

.progress-copy h2,
.progress-copy p {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.progress-copy h2 {
  font-size: 16px;
  font-weight: 600;
  color: hsl(var(--card-foreground));
}

.progress-copy p {
  margin-top: 4px;
  font-size: 13px;
  color: hsl(var(--muted-foreground));
}

.progress-percentage {
  margin-left: auto;
  font-size: 34px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  color: hsl(var(--primary));
  letter-spacing: -0.02em;
}

.progress-track {
  height: 6px;
  overflow: hidden;
  background: hsl(var(--muted));
  border-radius: 999px;
}

.progress-match {
  display: inline-flex;
  gap: 6px;
  align-items: center;
  max-width: 100%;
  padding: 4px 10px;
  margin-bottom: 10px;
  font-size: 12px;
  color: hsl(var(--primary));
  background: hsl(var(--primary) / 10%);
  border: 1px solid hsl(var(--primary) / 24%);
  border-radius: 999px;
}

.progress-match span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.progress-track span {
  display: block;
  height: 100%;
  background: linear-gradient(
    90deg,
    hsl(var(--primary) / 65%),
    hsl(var(--primary))
  );
  border-radius: inherit;
  box-shadow: 0 0 12px hsl(var(--primary) / 45%);
  transition: width 0.3s ease;
}

.progress-status {
  display: flex;
  gap: 12px;
  justify-content: space-between;
  margin-top: 14px;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  color: hsl(var(--muted-foreground));
}

.progress-stage {
  overflow: hidden;
  text-overflow: ellipsis;
  color: hsl(var(--primary));
  white-space: nowrap;
}

@media (max-width: 640px) {
  .search-progress-card {
    padding: 20px;
    margin-top: 16px;
  }

  .progress-heading {
    gap: 12px;
  }

  .progress-percentage {
    font-size: 26px;
  }

  .progress-status {
    flex-direction: column;
    gap: 6px;
    align-items: flex-start;
  }

  .progress-stage {
    max-width: 100%;
  }
}

@media (prefers-reduced-motion: reduce) {
  .progress-track span {
    transition: none;
  }
}
</style>

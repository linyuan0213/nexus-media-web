<script setup lang="ts">
import type { SearchResultWithFilter } from '#/components/search/types';

import { IconifyIcon } from '@vben/icons';

import MediaPoster from '#/components/media/MediaPoster.vue';

interface Props {
  item: SearchResultWithFilter;
  primaryLink?: string;
  links?: Array<{ label: string; url: string }>;
  typeLabel?: string;
  sourceLabel?: string;
  overview: string;
  torrentCount: number;
  siteCount: number;
  freeCount: number;
  seasonCount?: number;
  canSubscribe: boolean;
}

withDefaults(defineProps<Props>(), {
  primaryLink: '',
  links: () => [],
  typeLabel: '',
  sourceLabel: '',
  seasonCount: 0,
});

const emit = defineEmits<{
  detail: [];
  subscribe: [event: MouseEvent];
}>();
</script>

<template>
  <aside class="result-info-panel">
    <button
      type="button"
      class="result-poster-button"
      aria-label="查看媒体详情"
      @click="emit('detail')"
    >
      <MediaPoster
        :src="item.poster"
        :content-profile="item.content_profile"
        class="result-poster"
        :alt="`${item.title || '媒体'} 海报`"
      />
      <span v-if="item.fav === '2'" class="result-library-badge" title="已入库">
        <IconifyIcon icon="lucide:check" class="size-3" />
      </span>
    </button>

    <div class="result-info-main">
      <h2 class="result-title">
        <a
          v-if="primaryLink"
          :href="primaryLink"
          target="_blank"
          rel="noopener"
          class="result-title-link"
        >
          {{ item.title }}
        </a>
        <span v-else>{{ item.title }}</span>
      </h2>
      <div class="result-year">
        {{ item.year || '年份未知' }}
        <template v-if="seasonCount > 0"> · {{ seasonCount }} 季</template>
      </div>
      <div class="result-tag-row">
        <span
          v-if="item.vote && item.vote !== '0' && item.vote !== '0.0'"
          class="result-mini-tag result-rating"
        >
          <IconifyIcon icon="lucide:star" class="size-3" />
          {{ item.vote }}
        </span>
        <span v-if="typeLabel" class="result-mini-tag">{{ typeLabel }}</span>
        <span v-if="sourceLabel" class="result-mini-tag">{{
          sourceLabel
        }}</span>
      </div>
      <button
        v-if="canSubscribe"
        type="button"
        class="result-subscribe-button"
        :class="{ 'is-subscribed': item.fav === '1' }"
        @click="emit('subscribe', $event)"
      >
        <IconifyIcon
          icon="lucide:heart"
          class="size-4"
          :class="{ 'is-filled': item.fav === '1' }"
        />
        {{ item.fav === '1' ? '已订阅' : '订阅' }}
      </button>
      <div v-if="links.length > 1" class="result-source-links">
        <a
          v-for="source in links"
          :key="source.url"
          :href="source.url"
          target="_blank"
          rel="noopener"
        >
          {{ source.label }}
        </a>
      </div>
    </div>

    <p class="result-overview">{{ overview }}</p>
    <div class="result-stats">
      <div class="result-stat">
        <strong>{{ torrentCount }}</strong>
        <span>种子</span>
      </div>
      <div class="result-stat">
        <strong>{{ siteCount }}</strong>
        <span>有结果站点</span>
      </div>
      <div class="result-stat">
        <strong>{{ freeCount }}</strong>
        <span>免费</span>
      </div>
    </div>
  </aside>
</template>

<style scoped>
.result-info-panel {
  position: sticky;
  top: 84px;
  align-self: start;
  padding: 18px;
  background: hsl(var(--card));
  border: 1px solid hsl(var(--border) / 70%);
  border-radius: 20px;
  box-shadow: 0 16px 40px -30px hsl(var(--background-deep) / 35%);
}

html.theme-glass .result-info-panel {
  background:
    linear-gradient(hsl(var(--primary) / 6%), transparent 70%),
    hsl(var(--glass-surface) / var(--glass-card-opacity));
  border-color: hsl(
    var(--glass-card-border) / var(--glass-card-border-opacity)
  );
  box-shadow: 0 20px 48px hsl(var(--background-deep) / 28%);
  backdrop-filter: blur(28px) saturate(130%);
}

.result-poster-button {
  position: relative;
  display: block;
  width: 100%;
  padding: 0;
  overflow: hidden;
  cursor: pointer;
  background: hsl(var(--muted));
  border: 1px solid hsl(var(--border));
  border-radius: 12px;
}

.result-poster-button:focus-visible {
  outline: 2px solid hsl(var(--primary));
  outline-offset: 2px;
}

.result-poster {
  display: block;
  width: 100%;
  aspect-ratio: 2 / 3;
}

.result-library-badge {
  position: absolute;
  top: 10px;
  right: 10px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 24px;
  padding: 3px;
  font-size: 11px;
  font-weight: 600;
  color: hsl(var(--success-foreground));
  background: hsl(var(--success));
  border: 1px solid hsl(var(--success));
  border-radius: 999px;
  backdrop-filter: blur(10px);
}

.result-info-main {
  min-width: 0;
}

.result-title {
  margin-top: 14px;
  font-size: 18px;
  font-weight: 700;
  line-height: 1.4;
  color: hsl(var(--card-foreground));
}

.result-title-link {
  color: inherit;
  text-decoration: none;
}

.result-title-link:hover {
  color: hsl(var(--primary));
}

.result-year {
  margin-top: 2px;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
  color: hsl(var(--muted-foreground));
}

.result-tag-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 10px 0 12px;
}

.result-mini-tag {
  display: inline-flex;
  gap: 4px;
  align-items: center;
  padding: 3px 10px;
  font-size: 11px;
  color: hsl(var(--muted-foreground));
  border: 1px solid hsl(var(--border));
  border-radius: 999px;
}

.result-rating {
  font-weight: 600;
  color: hsl(var(--primary));
  border-color: hsl(var(--primary) / 35%);
}

.result-rating :deep(svg) {
  fill: currentcolor;
}

.result-subscribe-button {
  display: flex;
  gap: 7px;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 40px;
  font-size: 14px;
  font-weight: 600;
  color: hsl(var(--primary));
  cursor: pointer;
  background: transparent;
  border: 1px solid hsl(var(--primary) / 50%);
  border-radius: 11px;
  transition:
    background-color 0.2s ease,
    color 0.2s ease;
}

.result-subscribe-button:hover,
.result-subscribe-button.is-subscribed {
  color: hsl(var(--primary-foreground));
  background: hsl(var(--primary));
}

.result-subscribe-button:focus-visible {
  outline: 2px solid hsl(var(--primary));
  outline-offset: 2px;
}

.is-filled {
  fill: currentcolor;
}

.result-source-links {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 10px;
}

.result-source-links a {
  font-size: 12px;
  color: hsl(var(--primary));
}

.result-overview {
  display: -webkit-box;
  margin-top: 14px;
  overflow: hidden;
  -webkit-line-clamp: 4;
  font-size: 13px;
  line-height: 1.7;
  color: hsl(var(--muted-foreground));
  -webkit-box-orient: vertical;
}

.result-stats {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  margin-top: 16px;
}

.result-stat {
  padding: 10px 4px;
  text-align: center;
  background: hsl(var(--card) / 45%);
  border: 1px solid hsl(var(--border) / 70%);
  border-radius: 12px;
}

.result-stat strong,
.result-stat span {
  display: block;
}

.result-stat strong {
  font-size: 19px;
  font-variant-numeric: tabular-nums;
  color: hsl(var(--primary));
}

.result-stat span {
  margin-top: 2px;
  font-size: 11px;
  color: hsl(var(--muted-foreground));
  white-space: nowrap;
}

@media (max-width: 900px) {
  .result-info-panel {
    position: static;
    display: grid;
    grid-template-columns: 148px minmax(0, 1fr);
    column-gap: 18px;
    align-items: start;
  }

  .result-poster-button {
    grid-row: 1 / span 2;
  }

  .result-title {
    margin-top: 4px;
  }

  .result-subscribe-button {
    width: auto;
    padding: 0 22px;
  }

  .result-overview,
  .result-stats {
    grid-column: 1 / -1;
  }

  .result-overview {
    -webkit-line-clamp: 2;
  }

  .result-stat {
    padding: 9px 8px;
  }
}

@media (max-width: 640px) {
  .result-info-panel {
    grid-template-columns: 120px minmax(0, 1fr);
    column-gap: 14px;
    padding: 14px;
    border-radius: 16px;
  }

  .result-title {
    font-size: 16px;
  }

  .result-tag-row {
    margin: 8px 0 10px;
  }

  .result-mini-tag {
    padding: 2px 8px;
  }

  .result-subscribe-button {
    width: 100%;
    height: 36px;
    padding: 0 12px;
  }

  .result-stat strong,
  .result-stat span {
    display: inline;
  }

  .result-stat strong {
    margin-right: 5px;
    font-size: 16px;
  }
}
</style>

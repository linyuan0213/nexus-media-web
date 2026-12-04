<script lang="ts" setup>
import { computed } from 'vue';
import { useRouter } from 'vue-router';

import { IconifyIcon } from '@vben/icons';

interface TrafficTrend {
  text: string;
  type: 'down' | 'neutral' | 'up';
}

interface Props {
  to?: string;
  upload: string;
  download: string;
  uploadTrend?: TrafficTrend;
  downloadTrend?: TrafficTrend;
}

const props = withDefaults(defineProps<Props>(), {
  to: undefined,
  upload: '0',
  download: '0',
  uploadTrend: undefined,
  downloadTrend: undefined,
});

const router = useRouter();
const clickable = computed(() => !!props.to);

function handleClick() {
  if (props.to) router.push(props.to);
}

function handleKeydown(event: KeyboardEvent) {
  if (!props.to) return;
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    router.push(props.to);
  }
}

function trendColor(type?: TrafficTrend['type']) {
  if (type === 'up') return 'var(--tblr-success)';
  if (type === 'down') return 'var(--tblr-danger)';
  return 'var(--tblr-text-muted)';
}
</script>

<template>
  <div
    class="tbl-card stat-card relative p-4"
    :class="{ 'stat-card--link': clickable }"
    :role="clickable ? 'button' : undefined"
    :tabindex="clickable ? 0 : undefined"
    @click="handleClick"
    @keydown="handleKeydown"
  >
    <div class="mb-3 flex items-start justify-between">
      <div
        class="stat-icon-box flex items-center justify-center"
        :style="{
          background: 'var(--tblr-primary-light)',
          borderRadius: 'var(--tblr-card-border-radius)',
        }"
      >
        <IconifyIcon
          icon="lucide:arrow-up-down"
          class="size-[22px]"
          style="color: var(--tblr-primary)"
        />
      </div>
      <IconifyIcon
        v-if="clickable"
        icon="lucide:arrow-up-right"
        class="jump-icon size-3.5"
      />
    </div>

    <!-- 上传/下载各占两行：标签 + 数值，增量单独一行，避免窄卡片截断 -->
    <div class="traffic-rows">
      <div class="traffic-block">
        <div class="traffic-line">
          <span class="traffic-label">上传</span>
          <span class="traffic-value" :title="upload">
            <span class="arrow-up">↑</span>
            {{ upload }}
          </span>
        </div>
        <span
          v-if="uploadTrend"
          class="traffic-delta"
          :style="{ color: trendColor(uploadTrend.type) }"
          :title="uploadTrend.text"
          >{{ uploadTrend.text }}</span
        >
      </div>
      <div class="traffic-block">
        <div class="traffic-line">
          <span class="traffic-label">下载</span>
          <span class="traffic-value" :title="download">
            <span class="arrow-down">↓</span>
            {{ download }}
          </span>
        </div>
        <span
          v-if="downloadTrend"
          class="traffic-delta"
          :style="{ color: trendColor(downloadTrend.type) }"
          :title="downloadTrend.text"
          >{{ downloadTrend.text }}</span
        >
      </div>
    </div>
  </div>
</template>

<style scoped>
.stat-card {
  transition:
    transform 0.2s ease,
    box-shadow 0.2s ease;
}

.stat-card--link {
  cursor: pointer;
}

.stat-card--link:hover,
.stat-card--link:focus-visible {
  outline: none;
  box-shadow: var(--tblr-box-shadow);
  transform: translateY(-2px);
}

.stat-icon-box {
  width: 44px;
  height: 44px;
}

.traffic-rows {
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
}

.traffic-block {
  min-width: 0;
}

.traffic-line {
  display: flex;
  gap: 0.5rem;
  align-items: baseline;
  justify-content: space-between;
}

.traffic-label {
  flex: none;
  font-size: 0.75rem;
  color: var(--tblr-text-muted);
  white-space: nowrap;
}

.traffic-value {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: 0.9375rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: var(--tblr-text-heading);
  letter-spacing: -0.02em;
  white-space: nowrap;
}

.traffic-delta {
  display: block;
  margin-top: 0.125rem;
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: 0.6875rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  text-align: right;
  white-space: nowrap;
}

.arrow-up {
  color: var(--tblr-success);
}

.arrow-down {
  color: var(--tblr-warning);
}

.jump-icon {
  color: var(--tblr-primary);
  opacity: 0;
  transition: opacity 0.2s ease;
}

.stat-card--link:hover .jump-icon,
.stat-card--link:focus-visible .jump-icon {
  opacity: 1;
}
</style>

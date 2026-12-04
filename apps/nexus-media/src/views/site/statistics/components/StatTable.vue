<script lang="ts" setup>
import { computed, h, ref, watch } from 'vue';

import { IconifyIcon } from '@vben/icons';

import { NButton, NDataTable, NPagination } from 'naive-ui';

import { type StatisticsItem, useSiteStats } from '#/composables/useSiteStats';

import SiteLogo from '../SiteLogo.vue';

interface Props {
  data: StatisticsItem[];
  favicons: Record<string, string>;
  isMobile: boolean;
  showAll?: boolean;
}

const props = defineProps<Props>();
const emit = defineEmits<{
  detail: [row: StatisticsItem];
  refresh: [siteName: string];
}>();

const { parseNumber, parseSize } = useSiteStats();

function getFavicon(name: string): string {
  const data = props.favicons[name];
  if (!data) return '';
  if (data.startsWith('data:') || data.startsWith('http')) return data;
  return data;
}

function getFaviconFallback(name: string): string {
  return `https://www.google.com/s2/favicons?domain=${name.toLowerCase()}.com&sz=64`;
}

function getRowClassName(row: StatisticsItem): string {
  return parseSize(row.upload) <= 0 && parseSize(row.download) <= 0
    ? 'row-inactive'
    : '';
}

function formatJoin(value?: string): string {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function ratioColor(value: string): string {
  const ratio = Number.parseFloat(value);
  if (ratio >= 5) return 'hsl(var(--success))';
  if (ratio >= 1) return 'hsl(var(--warning))';
  if (ratio > 0) return 'hsl(var(--destructive))';
  return 'hsl(var(--muted-foreground))';
}

const MOBILE_PAGE_SIZE = 20;
const mobilePage = ref(1);
const mobilePageCount = computed(() =>
  Math.max(1, Math.ceil(props.data.length / MOBILE_PAGE_SIZE)),
);
const mobileRows = computed(() => {
  if (props.showAll) return props.data;
  const start = (mobilePage.value - 1) * MOBILE_PAGE_SIZE;
  return props.data.slice(start, start + MOBILE_PAGE_SIZE);
});
watch(
  () => props.data,
  () => {
    mobilePage.value = 1;
  },
);

function getColumns(isMobile: boolean): any[] {
  const baseColumns = [
    {
      title: '站点',
      key: 'site_name',
      width: isMobile ? 100 : 150,
      fixed: 'left' as const,
      render(row: any) {
        return h(
          'div',
          {
            class: 'site-cell',
            style: {
              display: 'flex',
              gap: '0.75rem',
              alignItems: 'center',
            },
          },
          [
            h('div', { style: { position: 'relative', flexShrink: '0' } }, [
              h(SiteLogo, {
                src: getFavicon(row.site_name),
                fallback: getFaviconFallback(row.site_name),
                name: row.site_name,
                url: row.url,
              }),
              row.message_count
                ? h(
                    'span',
                    {
                      style: {
                        position: 'absolute',
                        top: '-4px',
                        right: '-6px',
                        minWidth: '16px',
                        height: '16px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: '0 4px',
                        fontSize: '10px',
                        fontWeight: '700',
                        lineHeight: '1',
                        color: 'hsl(var(--primary-foreground))',
                        backgroundColor: 'hsl(var(--destructive))',
                        border: '2px solid hsl(var(--background))',
                        borderRadius: '999px',
                      },
                    },
                    row.message_count > 99 ? '99+' : String(row.message_count),
                  )
                : null,
            ]),
            h('span', { class: 'site-cell-name' }, row.site_name),
          ],
        );
      },
    },
    {
      title: '用户名',
      key: 'username',
      width: isMobile ? 80 : 100,
      render(row: StatisticsItem) {
        return row.username || '-';
      },
    },
    {
      title: '等级',
      key: 'user_level',
      width: isMobile ? 60 : 80,
      render(row: StatisticsItem) {
        return row.user_level || '-';
      },
    },
    {
      title: '加入日期',
      key: 'join_at',
      width: isMobile ? 100 : 140,
      render(row: StatisticsItem) {
        return formatJoin(row.join_at);
      },
      sorter: (a: StatisticsItem, b: StatisticsItem) => {
        const ta = a.join_at ? Date.parse(a.join_at) : 0;
        const tb = b.join_at ? Date.parse(b.join_at) : 0;
        if (Number.isNaN(ta) && Number.isNaN(tb)) {
          return String(a.join_at || '').localeCompare(String(b.join_at || ''));
        }
        if (Number.isNaN(ta)) return 1;
        if (Number.isNaN(tb)) return -1;
        return ta - tb;
      },
    },
    {
      title: '上传',
      key: 'upload',
      width: isMobile ? 90 : 110,
      sorter: (a: StatisticsItem, b: StatisticsItem) =>
        parseSize(a.upload) - parseSize(b.upload),
    },
    {
      title: '下载',
      key: 'download',
      width: isMobile ? 90 : 110,
      sorter: (a: StatisticsItem, b: StatisticsItem) =>
        parseSize(a.download) - parseSize(b.download),
    },
    {
      title: '分享率',
      key: 'ratio',
      width: isMobile ? 75 : 90,
      render(row: StatisticsItem) {
        return h(
          'span',
          { class: 'ratio-text', style: { color: ratioColor(row.ratio) } },
          row.ratio,
        );
      },
      sorter: (a: StatisticsItem, b: StatisticsItem) =>
        Number.parseFloat(a.ratio) - Number.parseFloat(b.ratio),
    },
    {
      title: '做种',
      key: 'seeding_count',
      width: isMobile ? 70 : 85,
      sorter: (a: StatisticsItem, b: StatisticsItem) =>
        (a.seeding_count || 0) - (b.seeding_count || 0),
    },
  ];

  const extraColumns = isMobile
    ? []
    : [
        {
          title: '做种大小',
          key: 'seeding_size',
          width: 110,
        },
        {
          title: '魔力值',
          key: 'bonus',
          width: 100,
          sorter: (a: StatisticsItem, b: StatisticsItem) =>
            parseNumber(a.bonus) - parseNumber(b.bonus),
        },
      ];

  return [
    ...baseColumns,
    ...extraColumns,
    {
      title: '操作',
      key: 'actions',
      width: isMobile ? 75 : 90,
      fixed: 'right' as const,
      render(row: StatisticsItem) {
        return h('div', { class: 'flex items-center gap-4' }, [
          h(
            NButton,
            {
              text: true,
              size: 'small',
              onClick: () => emit('refresh', row.site_name),
              title: '刷新站点数据',
            },
            () => [
              h(IconifyIcon, {
                icon: 'lucide:refresh-cw',
                class: 'h-3.5 w-3.5',
              }),
            ],
          ),
          h(
            NButton,
            {
              text: true,
              size: 'small',
              onClick: () => emit('detail', row),
              title: '查看统计趋势',
            },
            () => [
              h(IconifyIcon, {
                icon: 'lucide:line-chart',
                class: 'h-3.5 w-3.5',
              }),
            ],
          ),
        ]);
      },
    },
  ];
}

const columns = computed(() => getColumns(props.isMobile));
</script>

<template>
  <div v-if="isMobile" class="mobile-stat-list">
    <article
      v-for="row in mobileRows"
      :key="row.site_name"
      class="mobile-stat-card"
      :class="getRowClassName(row)"
    >
      <div class="mobile-stat-head">
        <div class="site-logo-wrap">
          <SiteLogo
            :src="getFavicon(row.site_name)"
            :fallback="getFaviconFallback(row.site_name)"
            :name="row.site_name"
            :url="row.url"
          />
          <span v-if="row.message_count" class="msg-badge">
            {{ row.message_count > 99 ? '99+' : row.message_count }}
          </span>
        </div>
        <div class="mobile-stat-title">
          <div class="mobile-stat-name">{{ row.site_name }}</div>
          <div class="mobile-stat-user">
            {{ row.username || '-' }}
            <template v-if="row.user_level"> · {{ row.user_level }}</template>
          </div>
        </div>
        <div class="mobile-stat-actions">
          <NButton
            text
            size="small"
            aria-label="刷新站点数据"
            title="刷新站点数据"
            @click="emit('refresh', row.site_name)"
          >
            <template #icon>
              <IconifyIcon icon="lucide:refresh-cw" class="h-4 w-4" />
            </template>
          </NButton>
          <NButton
            text
            size="small"
            aria-label="查看统计趋势"
            title="查看统计趋势"
            @click="emit('detail', row)"
          >
            <template #icon>
              <IconifyIcon icon="lucide:line-chart" class="h-4 w-4" />
            </template>
          </NButton>
        </div>
      </div>
      <div class="mobile-stat-meta">
        <div><span>上传</span><b>{{ row.upload }}</b></div>
        <div><span>下载</span><b>{{ row.download }}</b></div>
        <div>
          <span>分享率</span>
          <b :style="{ color: ratioColor(row.ratio) }">{{ row.ratio }}</b>
        </div>
        <div><span>做种</span><b>{{ row.seeding_count ?? 0 }}</b></div>
      </div>
      <div class="mobile-stat-date">加入 {{ formatJoin(row.join_at) }}</div>
    </article>
    <NPagination
      v-if="!showAll && data.length > MOBILE_PAGE_SIZE"
      v-model:page="mobilePage"
      :page-count="mobilePageCount"
      size="small"
      class="mobile-stat-pager"
    />
  </div>
  <NDataTable
    v-else
    :columns="columns"
    :data="[...data]"
    :pagination="props.showAll ? false : { pageSize: 20 }"
    :bordered="false"
    size="small"
    striped
    :row-class-name="getRowClassName"
    :scroll-x="isMobile ? 500 : 1000"
  />
</template>

<style scoped>
.site-cell {
  display: flex;
  gap: 0.75rem;
  align-items: center;
}

.site-cell-name {
  overflow: hidden;
  text-overflow: ellipsis;
  font-weight: 500;
  color: hsl(var(--card-foreground));
  white-space: nowrap;
}

.ratio-text {
  font-weight: 600;
}

:deep(.row-inactive td) {
  opacity: 0.5;
}

.mobile-stat-list {
  display: flex;
  flex-direction: column;
  gap: 0.625rem;
}

.mobile-stat-card {
  padding: 0.75rem;
  background: hsl(var(--muted) / 22%);
  border: 1px solid hsl(var(--border));
  border-radius: 0.625rem;
}

.mobile-stat-head {
  display: flex;
  gap: 0.625rem;
  align-items: center;
}

.site-logo-wrap {
  position: relative;
  flex: none;
}

.msg-badge {
  position: absolute;
  top: -4px;
  right: -6px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 16px;
  height: 16px;
  padding: 0 4px;
  font-size: 10px;
  font-weight: 700;
  line-height: 1;
  color: hsl(var(--primary-foreground));
  background: hsl(var(--destructive));
  border: 2px solid hsl(var(--background));
  border-radius: 999px;
}

.mobile-stat-title {
  flex: 1;
  min-width: 0;
}

.mobile-stat-name {
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: 0.875rem;
  font-weight: 600;
  color: hsl(var(--card-foreground));
  white-space: nowrap;
}

.mobile-stat-user {
  margin-top: 0.125rem;
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: 0.72rem;
  color: hsl(var(--muted-foreground));
  white-space: nowrap;
}

.mobile-stat-actions {
  display: flex;
  flex: none;
  gap: 0.125rem;
}

.mobile-stat-actions :deep(.n-button) {
  width: 2rem;
  height: 2rem;
}

.mobile-stat-meta {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.25rem 0.75rem;
  margin-top: 0.625rem;
  font-size: 0.75rem;
}

.mobile-stat-meta > div {
  display: flex;
  gap: 0.375rem;
  align-items: baseline;
  min-width: 0;
}

.mobile-stat-meta span {
  flex: none;
  color: hsl(var(--muted-foreground));
}

.mobile-stat-meta b {
  overflow: hidden;
  text-overflow: ellipsis;
  font-weight: 600;
  color: hsl(var(--card-foreground));
  white-space: nowrap;
}

.mobile-stat-date {
  margin-top: 0.375rem;
  font-size: 0.7rem;
  color: hsl(var(--muted-foreground));
}

.mobile-stat-pager {
  display: flex;
  justify-content: center;
  margin-top: 0.75rem;
}

@media (max-width: 640px) {
  .site-cell {
    gap: 0.5rem;
  }

  .site-cell-name {
    font-size: 0.8125rem;
  }
}
</style>

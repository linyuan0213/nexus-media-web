<script lang="ts" setup>
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from 'vue';
import { useRoute, useRouter } from 'vue-router';

import { IconifyIcon } from '@vben/icons';

import { NButton, NSpin } from 'naive-ui';

import {
  deleteSubscriptionHistoryApi,
  getSubscriptionHistoryApi,
  redoSubscriptionHistoryApi,
} from '#/api';
import EmptyState from '#/components/empty/EmptyState.vue';
import MediaCard from '#/components/media/MediaCard.vue';
import PageHeader from '#/components/page/PageHeader.vue';
import SubscriptionDeleteModal from '#/components/subscribe/SubscriptionDeleteModal.vue';
import {
  getContentProfileDetailPath,
  getContentProfileLabel,
  getContentProfileMediaType,
  getContentProfileOptions,
} from '#/plugin-framework/loader';
import { useAppNotification } from '#/utils/notify';

const route = useRoute();
const router = useRouter();
const notification = useAppNotification();

const loading = ref(false);
const loadingMore = ref(false);
const allItems = ref<any[]>([]);
const loadMoreEl = ref<HTMLElement | null>(null);
const requestSeq = ref(0);
let loadMoreObserver: IntersectionObserver | null = null;
const deleteModalShow = ref(false);
const deleteTarget = ref<any>(null);
const currentPage = ref(1);
const pageSize = 20;
const total = ref(0);

type HistoryType = 'all' | 'movie' | 'tv';

type HistoryTab = {
  key: string;
  label: string;
  profile: string;
  type: HistoryType;
};

const historyTabs = computed<HistoryTab[]>(() => {
  const tabs: HistoryTab[] = [
    { key: 'all', label: '全部', profile: '', type: 'all' },
    { key: 'movie', label: '电影', profile: 'default', type: 'movie' },
    { key: 'tv', label: '电视剧', profile: 'default', type: 'tv' },
    {
      key: 'anime',
      label: getContentProfileLabel('anime') || '动漫',
      profile: 'anime',
      type: 'tv',
    },
  ];
  for (const option of getContentProfileOptions()) {
    if (['anime', 'default'].includes(option.value)) continue;
    const mediaType = getContentProfileMediaType(option.value);
    tabs.push({
      key: option.value,
      label: option.label,
      profile: option.value,
      type: mediaType === 'tv' ? 'tv' : 'movie',
    });
  }
  return tabs;
});

const requestedTab = String(route.query.t || '').toLowerCase();
const activeKey = ref(
  historyTabs.value.some((tab) => tab.key === requestedTab)
    ? requestedTab
    : 'all',
);
const FALLBACK_TAB: HistoryTab = {
  key: 'all',
  label: '全部',
  profile: '',
  type: 'all',
};
const activeTab = computed<HistoryTab>(
  () =>
    historyTabs.value.find((tab) => tab.key === activeKey.value) ||
    historyTabs.value[0] ||
    FALLBACK_TAB,
);
const filterType = computed(() => activeTab.value.type);
const filterProfile = computed(() => activeTab.value.profile);
const pageTitle = '订阅历史';
const backPath = computed(() => {
  if (activeTab.value.profile !== 'default') {
    // detailPath 形如 /subscription/<profile>/detail，返回列表时去掉 /detail。
    const detailPath = getContentProfileDetailPath(activeTab.value.profile);
    if (detailPath) {
      return detailPath.replace(/\/detail\/?$/, '') || detailPath;
    }
  }
  if (filterType.value === 'all') return '/subscription/movie';
  return filterType.value === 'tv' ? '/subscription/tv' : '/subscription/movie';
});

function handleTypeChange(value: string) {
  if (value === activeKey.value) return;
  activeKey.value = value;
  currentPage.value = 1;
  fetchData(true);
}

const historyList = computed(() => {
  return allItems.value.map((item: any) => ({
    id: (item.ID ?? item.id) as number | string,
    title: (item.NAME ?? item.title ?? item.name ?? '') as string,
    name: (item.NAME ?? item.title ?? item.name ?? '') as string,
    year: (item.YEAR ?? item.year ?? '') as string,
    season: (item.SEASON ?? item.season ?? '') as string,
    tmdbid: (item.TMDBID ?? item.tmdbid ?? '') as string,
    metadata_ref: (item.metadata_ref ?? item.METADATA_REF ?? '') as string,
    anchor_provider: (item.anchor_provider ??
      item.ANCHOR_PROVIDER ??
      '') as string,
    anchor_external_id: (item.anchor_external_id ??
      item.ANCHOR_EXTERNAL_ID ??
      '') as string,
    provider_label: (item.provider_label ??
      item.PROVIDER_LABEL ??
      '') as string,
    source_label: (item.provider_label ?? item.PROVIDER_LABEL ?? '') as string,
    image: (item.IMAGE ?? item.image ?? '') as string,
    content_profile: (item.content_profile ??
      item.CONTENT_PROFILE ??
      item._historyProfile ??
      filterProfile.value) as string,
    total: (item.TOTAL ?? item.total ?? 0) as number,
    start: (item.START ?? item.start ?? 0) as number,
    desc: (item.DESC ?? item.desc ?? '') as string,
    finishTime: (item.FINISH_TIME ?? item.date ?? '') as string,
    type: (item._historyType ??
      item.type ??
      (filterType.value === 'all' ? 'movie' : filterType.value)) as
      | 'movie'
      | 'tv',
    profile: (item._historyProfile ?? filterProfile.value) as string,
  }));
});

const hasMore = computed(() => historyList.value.length < total.value);

async function fetchData(reset = false) {
  if (!reset && (loading.value || loadingMore.value || !hasMore.value)) {
    return;
  }
  const page = reset ? 1 : currentPage.value;
  const seq = requestSeq.value + 1;
  requestSeq.value = seq;
  if (reset) {
    currentPage.value = 1;
    allItems.value = [];
    loading.value = true;
  } else {
    loadingMore.value = true;
  }
  try {
    const res = await getSubscriptionHistoryApi(
      filterType.value,
      filterProfile.value,
      page,
      pageSize,
    );
    if (seq !== requestSeq.value) return;
    const incoming = Array.isArray(res.items) ? res.items : [];
    if (reset) {
      allItems.value = incoming;
    } else {
      const merged = new Map<string, any>();
      for (const item of [...allItems.value, ...incoming]) {
        merged.set(String(item.ID ?? item.id), item);
      }
      allItems.value = [...merged.values()];
    }
    total.value = res.total || 0;
    currentPage.value = page + 1;
  } finally {
    if (seq === requestSeq.value) {
      loading.value = false;
      loadingMore.value = false;
    }
  }
}

function loadMore() {
  if (hasMore.value && !loading.value && !loadingMore.value) {
    fetchData(false);
  }
}

function setupLoadMoreObserver() {
  loadMoreObserver?.disconnect();
  if (!loadMoreEl.value) return;
  loadMoreObserver = new IntersectionObserver(
    (entries) => {
      if (entries.some((entry) => entry.isIntersecting)) loadMore();
    },
    { rootMargin: '320px 0px' },
  );
  loadMoreObserver.observe(loadMoreEl.value);
}

async function handleReRss(item: any) {
  try {
    await redoSubscriptionHistoryApi(
      item.id,
      item.type === 'tv' ? 'tv' : 'movie',
      item.profile || filterProfile.value,
    );
    notification.success('重新订阅成功');
    await fetchData(true);
  } catch (error: any) {
    notification.error('重新订阅失败', { description: error?.message || '' });
  }
}

function handleDelete(item: any) {
  deleteTarget.value = item;
  deleteModalShow.value = true;
}

async function confirmDelete() {
  if (!deleteTarget.value) return;
  try {
    await deleteSubscriptionHistoryApi(deleteTarget.value.id);
    notification.success('已删除');
    await fetchData(true);
  } catch (error: any) {
    notification.error('删除失败', { description: error?.message || '' });
  } finally {
    deleteModalShow.value = false;
    deleteTarget.value = null;
  }
}

onMounted(async () => {
  await fetchData(true);
  await nextTick();
  setupLoadMoreObserver();
});

watch(
  () => historyList.value.length,
  async () => {
    await nextTick();
    setupLoadMoreObserver();
  },
);

onBeforeUnmount(() => {
  loadMoreObserver?.disconnect();
});
</script>

<template>
  <div class="p-4">
    <PageHeader :title="pageTitle">
      <template #actions>
        <NButton @click="router.push(backPath)">返回</NButton>
      </template>
    </PageHeader>

    <div class="subscription-tabs">
      <button
        v-for="tab in historyTabs"
        :key="tab.key"
        type="button"
        class="subscription-tab"
        :class="{ 'is-active': activeKey === tab.key }"
        :aria-selected="activeKey === tab.key"
        @click="handleTypeChange(tab.key)"
      >
        {{ tab.label }}
      </button>
    </div>

    <NSpin :show="loading">
      <div v-if="historyList.length > 0" class="history-layout">
        <div class="history-stats">
          <IconifyIcon icon="lucide:history" class="h-4 w-4" />
          <span>共 {{ total }} 条记录</span>
        </div>
        <div class="subscription-history-grid">
          <MediaCard
            v-for="item in historyList"
            :id="item.id"
            :key="item.id"
            :title="item.title"
            :year="item.year"
            :poster="item.image"
            :type="item.type"
            :content-profile="item.content_profile"
            :profile="item.profile"
            :anchor-provider="item.anchor_provider"
            :anchor-external-id="item.anchor_external_id"
            :source-label="item.provider_label"
            history-mode
            @re-rss="handleReRss"
            @delete="handleDelete"
          />
        </div>
        <div
          v-if="historyList.length > 0"
          ref="loadMoreEl"
          class="history-load-more"
        >
          <span v-if="loadingMore">加载中…</span>
          <span v-else-if="!hasMore">已经到底了</span>
        </div>
      </div>
      <EmptyState
        v-else
        class="mt-8"
        title="没有完成的订阅"
        subtitle="当前没有已完成的订阅记录"
      />
    </NSpin>

    <SubscriptionDeleteModal
      v-model:show="deleteModalShow"
      :item="deleteTarget"
      kind="history"
      @confirm="confirmDelete"
    />
  </div>
</template>

<style scoped>
.subscription-tabs {
  display: inline-flex;
  gap: 0.25rem;
  max-width: 100%;
  padding: 0.25rem;
  margin-top: 0.75rem;
  overflow-x: auto;
  overscroll-behavior-x: contain;
  scrollbar-width: none;
  background: hsl(var(--muted) / 38%);
  border: 1px solid hsl(var(--border) / 60%);
  border-radius: 10px;
}

.subscription-tabs::-webkit-scrollbar {
  display: none;
}

.subscription-tab {
  flex: 0 0 auto;
  padding: 0.32rem 0.8rem;
  font: inherit;
  font-size: 0.75rem;
  color: hsl(var(--muted-foreground));
  white-space: nowrap;
  cursor: pointer;
  background: transparent;
  border: 1px solid transparent;
  border-radius: 7px;
  transition:
    color 0.15s ease,
    background-color 0.15s ease,
    border-color 0.15s ease;
}

.subscription-tab:hover {
  color: hsl(var(--foreground));
  background: hsl(var(--primary) / 6%);
}

.subscription-tab.is-active {
  font-weight: 600;
  color: hsl(var(--primary));
  background: hsl(var(--card) / 72%);
  border-color: hsl(var(--primary) / 24%);
  box-shadow: 0 1px 3px hsl(var(--foreground) / 6%);
}

.history-layout {
  margin-top: 1rem;
}

.history-stats {
  display: flex;
  gap: 0.375rem;
  align-items: center;
  margin-bottom: 0.75rem;
  font-size: 0.875rem;
  color: hsl(var(--muted-foreground));
}

.subscription-history-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 1rem;
}

@media (max-width: 640px) {
  .subscription-history-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.75rem;
  }
}

.history-load-more {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 2.5rem;
  margin-top: 1rem;
  font-size: 0.75rem;
  color: hsl(var(--muted-foreground));
}

@media (max-width: 640px) {
  .subscription-history-grid {
    gap: 0.5rem;
  }
}
</style>

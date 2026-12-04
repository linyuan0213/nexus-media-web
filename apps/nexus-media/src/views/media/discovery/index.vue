<script lang="ts" setup>
import type { DiscoveryApi } from '#/api/modules/media';

import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';

import { IconifyIcon } from '@vben/icons';

import { NButton, NPopover, NSpin } from 'naive-ui';

import {
  getDiscoveryItemsApi,
  getDiscoveryProvidersApi,
  getMetadataProvidersApi,
  searchMetadataApi,
} from '#/api/modules/media';
import {
  getMovieSubscriptionApi,
  getTvSubscriptionApi,
} from '#/api/modules/subscription';
import EmptyState from '#/components/empty/EmptyState.vue';
import MediaCard from '#/components/media/MediaCard.vue';
import PageHeader from '#/components/page/PageHeader.vue';
import {
  getContentProfileDetailPath,
  getContentProfileOptions,
  getContentProfilePresentationType,
  PluginSlot,
} from '#/plugin-framework';

import DiscoverySearchBar from './components/DiscoverySearchBar.vue';
import {
  buildDiscoveryMetadataSearchParams,
  type DiscoveryMetadataProviderInfo,
  discoveryMetadataSearchTimeout,
  mapDiscoveryMetadataHit,
  supportsDiscoveryMetadataSearch,
} from './discoverySearch';

const route = useRoute();
const router = useRouter();

const sources = ref<DiscoveryApi.Source[]>([]);
const metadataProviders = ref<Record<string, DiscoveryMetadataProviderInfo>>(
  {},
);
const metadataProvidersLoaded = ref(false);
const metadataSearchKeyword = ref('');
const metadataSearchActive = ref(false);
const metadataSearchLoading = ref(false);
const metadataSearchResults = ref<DiscoveryApi.Item[]>([]);
const metadataSearchError = ref<null | { message: string; retryable: boolean }>(
  null,
);
let metadataSearchRequestToken = 0;
const activeProvider = ref('');
const activeFeed = ref('');
const items = ref<DiscoveryApi.Item[]>([]);
const page = ref(1);
const hasMore = ref(false);
const loading = ref(false);
const loadingMore = ref(false);
const loadingSources = ref(true);
const loadError = ref<null | { message: string; retryable: boolean }>(null);
const selectedSeasonQuarter = ref(currentSeason().split('-q')[1]);
const selectedYear = ref('');
const selectedSeason = computed(
  () =>
    `${selectedYear.value || new Date().getFullYear()}-q${selectedSeasonQuarter.value}`,
);
const selectedWeekday = ref('');
const selectedGenre = ref('');
const selectedCountry = ref('');
const countryOptions = ref<Array<{ label: string; value: string }>>([]);
const selectedSort = ref('');
const sortPopoverVisible = ref(false);
const sortOptions = ref<Array<{ label: string; value: string }>>([]);
const sortOptionsFeed = ref('');
const genreOptions = ref<Array<{ label: string; value: string }>>([]);
const genreOptionsFeed = ref('');
const weekdayOptions = [
  { label: '全部', value: '' },
  { label: '周一', value: '1' },
  { label: '周二', value: '2' },
  { label: '周三', value: '3' },
  { label: '周四', value: '4' },
  { label: '周五', value: '5' },
  { label: '周六', value: '6' },
  { label: '周日', value: '7' },
];
const sentinelRef = ref<HTMLElement | null>(null);
let loadMoreObserver: IntersectionObserver | null = null;
let scrollCheckFrame = 0;
const PREF_KEY = 'nexus.discovery.preference';

interface DiscoveryFilterPreference {
  year?: string;
  seasonQuarter?: string;
  weekday?: string;
  genre?: string;
  country?: string;
  sort?: string;
}

interface DiscoveryOption {
  label: string;
  value: string;
}

interface DiscoveryFacetPreference {
  genre?: DiscoveryOption[];
  country?: DiscoveryOption[];
  sort?: DiscoveryOption[];
}

interface DiscoverySelectionPreference {
  feed?: string;
  provider?: string;
}

interface DiscoveryPreference {
  provider?: string;
  feed?: string;
  lastRoute?: string;
  routes?: Record<string, DiscoverySelectionPreference>;
  filters?: Record<string, DiscoveryFilterPreference>;
  lastFilters?: DiscoveryFilterPreference;
  facetOptions?: Record<string, DiscoveryFacetPreference>;
}

function readPreference(): DiscoveryPreference {
  try {
    return JSON.parse(localStorage.getItem(PREF_KEY) || '{}');
  } catch {
    return {};
  }
}

function filterPreferenceKey(provider: string, feed: string): string {
  return provider && feed ? `${provider}:${feed}` : '';
}

function cloneOptions(options?: DiscoveryOption[]): DiscoveryOption[] {
  return (options || []).map((item) => ({ ...item }));
}

function ensureSelectedOption(
  options: DiscoveryOption[],
  value: string,
): DiscoveryOption[] {
  if (!value || options.some((item) => item.value === value)) return options;
  return [...options, { label: value, value }];
}

const pageTitleMap: Record<string, string> = {
  DiscoveryAll: '排行榜',
  Ranking: '排行榜',
  Bangumi: 'Bangumi 新番',
  DoubanMovie: '豆瓣电影',
  DoubanTv: '豆瓣电视剧',
  TmdbMovie: 'TMDB 电影',
  TmdbTv: 'TMDB 电视剧',
  DiscoveryRecommend: '更多推荐',
};

const routePreset: Record<string, { feed?: string; provider?: string }> = {
  DiscoveryAll: { feed: 'trending', provider: 'tmdb' },
  Ranking: { feed: 'trending', provider: 'tmdb' },
  Bangumi: { feed: 'calendar', provider: 'bangumi' },
  DoubanMovie: { feed: 'movie_hot_gaia', provider: 'douban' },
  DoubanTv: { feed: 'tv_hot', provider: 'douban' },
  TmdbMovie: { feed: 'popular_movies', provider: 'tmdb' },
  TmdbTv: { feed: 'popular_tvs', provider: 'tmdb' },
};

function currentRouteName(): string {
  return String(route.name || '');
}

function isDiscoveryRoute(name: string): boolean {
  return name in routePreset;
}

const pageTitle = computed(() => pageTitleMap[String(route.name)] || '探索');
const activeSource = computed(() =>
  sources.value.find((item) => item.provider === activeProvider.value),
);
const activeMetadataProvider = computed(
  () => metadataProviders.value[activeProvider.value],
);
const metadataSearchTimeoutMs = computed(() =>
  discoveryMetadataSearchTimeout(activeSource.value?.visibility),
);
const metadataSearchSupported = computed(() =>
  supportsDiscoveryMetadataSearch(activeMetadataProvider.value),
);
const metadataSearchDisabledReason = computed(() => {
  if (!metadataProvidersLoaded.value) return '搜索来源加载中';
  return metadataSearchSupported.value ? '' : '该来源暂不支持关键词搜索';
});

const visibleItems = computed(() =>
  metadataSearchActive.value ? metadataSearchResults.value : items.value,
);
const contentLoading = computed(() =>
  metadataSearchActive.value ? metadataSearchLoading.value : loading.value,
);
const activeContentError = computed(() =>
  metadataSearchActive.value ? metadataSearchError.value : loadError.value,
);

async function performMetadataSearch() {
  const params = buildDiscoveryMetadataSearchParams({
    feed: activeFeed.value,
    keyword: metadataSearchKeyword.value,
    provider: activeProvider.value,
    providerInfo: activeMetadataProvider.value,
  });
  if (!params) return;
  metadataSearchActive.value = true;
  const token = ++metadataSearchRequestToken;
  metadataSearchLoading.value = true;
  metadataSearchError.value = null;
  try {
    const res: any = await Promise.race([
      searchMetadataApi(params),
      new Promise((_, reject) => {
        window.setTimeout(() => {
          const error: any = new Error('元数据搜索超时，请重试');
          error.code = 'METADATA_TIMEOUT';
          reject(error);
        }, metadataSearchTimeoutMs.value);
      }),
    ]);
    if (token !== metadataSearchRequestToken) return;
    const list = Array.isArray(res) ? res : res?.data || [];
    metadataSearchResults.value = list.map((item: any) =>
      mapDiscoveryMetadataHit(item, activeProvider.value),
    );
  } catch (error: any) {
    if (token !== metadataSearchRequestToken) return;
    metadataSearchResults.value = [];
    metadataSearchError.value = {
      message: error?.message || '元数据搜索失败',
      retryable: true,
    };
  } finally {
    if (token === metadataSearchRequestToken)
      metadataSearchLoading.value = false;
  }
}

function handleMetadataSearch() {
  const keyword = metadataSearchKeyword.value.trim();
  if (!keyword || !metadataSearchSupported.value) return;
  metadataSearchActive.value = true;
  void performMetadataSearch();
}

function exitMetadataSearch(loadBrowse = true) {
  metadataSearchRequestToken += 1;
  metadataSearchActive.value = false;
  metadataSearchLoading.value = false;
  metadataSearchResults.value = [];
  metadataSearchError.value = null;
  metadataSearchKeyword.value = '';
  if (loadBrowse && items.value.length === 0) void loadItems(true);
}

function retryCurrentContent() {
  if (metadataSearchActive.value) void performMetadataSearch();
  else void loadItems(true);
}

const SOURCE_PRIORITY = [
  'tmdb',
  'douban',
  'bangumi',
  'javdb',
  'javalibrary',
  'javbus',
  'fc2',
  'miss_av',
  'theporndb',
];

function sourceRank(provider: string) {
  const rank = SOURCE_PRIORITY.indexOf(provider);
  return rank === -1 ? SOURCE_PRIORITY.length : rank;
}

const orderedSources = computed(() =>
  [...sources.value].sort((a, b) => {
    const visibilityDiff =
      Number(a.visibility === 'private') - Number(b.visibility === 'private');
    if (visibilityDiff !== 0) return visibilityDiff;
    return sourceRank(a.provider) - sourceRank(b.provider);
  }),
);
const feeds = computed(() => activeSource.value?.feeds || []);
const feedsExpanded = ref(false);
const COLLAPSED_FEED_COUNT = 6;
const visibleFeeds = computed(() =>
  feedsExpanded.value
    ? feeds.value
    : feeds.value.slice(0, COLLAPSED_FEED_COUNT),
);
const hiddenFeedCount = computed(() =>
  Math.max(0, feeds.value.length - COLLAPSED_FEED_COUNT),
);
const activeFeedConfig = computed(() =>
  feeds.value.find((item) => item.key === activeFeed.value),
);
const supportsSeason = computed(() =>
  (activeFeedConfig.value?.facets || []).includes('season'),
);
const supportsYear = computed(() =>
  (activeFeedConfig.value?.facets || []).includes('year'),
);
const supportsWeekday = computed(() =>
  (activeFeedConfig.value?.facets || []).includes('weekday'),
);
const supportsGenre = computed(() =>
  (activeFeedConfig.value?.facets || []).includes('genre'),
);
const supportsSort = computed(
  () =>
    (activeFeedConfig.value?.facets || []).includes('sort') ||
    Boolean(activeFeedConfig.value?.supported_sorts?.length),
);
const GLOBAL_SORT_LABELS: Record<string, string> = {
  rating_desc: '评分最高',
  rating_asc: '评分最低',
  year_desc: '年份最新',
  year_asc: '年份最早',
  release_date_desc: '最新发布',
  release_date_asc: '最早发布',
};
const availableSortOptions = computed(() => {
  const globalValues = activeFeedConfig.value?.supported_sorts || [];
  const globalOptions = globalValues.map((value) => ({
    label: GLOBAL_SORT_LABELS[value] || value,
    value,
  }));
  const globalSet = new Set(globalValues);
  return [
    { label: '默认排序', value: '' },
    ...globalOptions,
    ...sortOptions.value.filter((item) => !globalSet.has(item.value)),
  ];
});
const sortButtonTitle = computed(() => {
  const selected = availableSortOptions.value.find(
    (item) => item.value === selectedSort.value,
  );
  return selected ? `排序：${selected.label}` : '默认排序';
});
const supportsCountry = computed(() =>
  (activeFeedConfig.value?.facets || []).includes('country'),
);
const hasGenreOptions = computed(
  () =>
    Boolean(selectedGenre.value) ||
    genreOptions.value.some((item) => item.value !== '其他'),
);
const yearOptions = computed(() => {
  const current = new Date().getFullYear();
  const values = [{ label: '全部年份', value: '' }];
  for (let year = current + 1; year >= current - 10; year--) {
    values.push({ label: String(year), value: String(year) });
  }
  return values;
});
const yearsExpanded = ref(false);
const COLLAPSED_YEAR_COUNT = 7;
const visibleYearOptions = computed(() =>
  yearsExpanded.value
    ? yearOptions.value
    : yearOptions.value.slice(0, COLLAPSED_YEAR_COUNT),
);
const hiddenYearCount = computed(() =>
  Math.max(0, yearOptions.value.length - COLLAPSED_YEAR_COUNT),
);

function currentSeason() {
  const now = new Date();
  return `${now.getFullYear()}-q${Math.floor(now.getMonth() / 3) + 1}`;
}

function selectSeasonQuarter(value: string) {
  selectedSeasonQuarter.value = value;
  if (!selectedYear.value) {
    selectedYear.value = String(new Date().getFullYear());
  }
  savePreference();
  loadItems(true);
}

function unwrap<T>(res: any): T {
  return (res?.data ?? res) as T;
}

async function loadMetadataProviders() {
  metadataProvidersLoaded.value = false;
  try {
    const res: any = await getMetadataProvidersApi();
    const list = Array.isArray(res) ? res : res?.data || [];
    metadataProviders.value = Object.fromEntries(
      list.map((item: any) => [
        String(item.provider),
        item as DiscoveryMetadataProviderInfo,
      ]),
    );
  } catch {
    metadataProviders.value = {};
  } finally {
    metadataProvidersLoaded.value = true;
  }
}

async function loadSources() {
  loadingSources.value = true;
  try {
    sources.value = unwrap<DiscoveryApi.Source[]>(
      await getDiscoveryProvidersApi(),
    );
    applyPreset();
  } finally {
    loadingSources.value = false;
  }
}

function applyPreset() {
  if (!sources.value.length) return;
  const routeName = currentRouteName();
  if (!isDiscoveryRoute(routeName)) return;
  const preference = readPreference();
  const preset = routePreset[routeName] || {};
  const remembered = preference.routes?.[routeName];
  // 兼容旧数据：上次停留的就是当前路由时，沿用其 provider/feed。
  const lastRouteSelection =
    !remembered &&
    preference.lastRoute === routeName &&
    preference.provider &&
    preference.feed
      ? { provider: preference.provider, feed: preference.feed }
      : undefined;
  const wantedProvider =
    remembered?.provider ||
    lastRouteSelection?.provider ||
    preset.provider ||
    preference.provider;
  const wantedFeed =
    remembered?.feed ||
    lastRouteSelection?.feed ||
    preset.feed ||
    preference.feed;
  const source =
    sources.value.find((item) => item.provider === wantedProvider) ||
    sources.value[0];
  if (!source) return;
  activeProvider.value = source.provider;
  const feed =
    source.feeds.find((item) => item.key === wantedFeed) || source.feeds[0];
  activeFeed.value = feed?.key || '';
  restoreFeedFilters(source.provider, activeFeed.value);
  savePreference();
}

let loadSeq = 0;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error('discovery request timeout')),
      ms,
    );
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

async function loadItems(reset = false, force = false) {
  if (!activeProvider.value || !activeFeed.value) return;
  if (!reset && !force && (loading.value || loadingMore.value)) return;
  if (!reset && !force && !hasMore.value) return;
  if (force) {
    // 上一次失败时已经 hasMore=false；重试必须重新允许请求，
    // 否则 loadItems 会直接返回，页面停在“加载失败”。
    hasMore.value = true;
  }

  const seq = ++loadSeq;
  const provider = activeProvider.value;
  const feed = activeFeed.value;
  if (reset) {
    page.value = 1;
    items.value = [];
    hasMore.value = true;
    loading.value = true;
    loadError.value = null;
  } else {
    loadingMore.value = true;
  }

  try {
    const result = unwrap<DiscoveryApi.Page>(
      await withTimeout(
        getDiscoveryItemsApi({
          provider,
          feed,
          page: page.value,
          filters: {
            ...(supportsSeason.value ? { season: selectedSeason.value } : {}),
            ...(supportsYear.value && selectedYear.value
              ? { year: selectedYear.value }
              : {}),
            ...(supportsWeekday.value && selectedWeekday.value
              ? { weekday: selectedWeekday.value }
              : {}),
            ...(supportsGenre.value && selectedGenre.value
              ? { genre: selectedGenre.value }
              : {}),
            ...(supportsSort.value && selectedSort.value
              ? { sort: selectedSort.value }
              : {}),
            ...(supportsCountry.value && selectedCountry.value
              ? { country: selectedCountry.value }
              : {}),
          },
        }),
        // 冷缓存时后端可能先等后台预热，再走一次浏览器挑战；与浏览器
        // 导航预算对齐，避免后端已返回数据但前端先报“加载失败”。
        90000,
      ),
    );
    if (seq !== loadSeq) return;
    if (result?.error) {
      loadError.value = {
        message: result.error,
        retryable: result.retryable !== false,
      };
      hasMore.value = false;
      return;
    }
    loadError.value = null;
    let facetsChanged = false;
    if (supportsSort.value) {
      const feedKey = `${provider}:${feed}`;
      if (sortOptionsFeed.value !== feedKey) {
        const facets: any[] = (result as any)?.facets?.sort || [];
        if (facets.length) {
          sortOptions.value = ensureSelectedOption(
            facets.map((item) => ({
              label: String(item.label || item.value),
              value: String(item.value),
            })),
            selectedSort.value,
          );
          sortOptionsFeed.value = feedKey;
          facetsChanged = true;
        }
      }
    }
    if (supportsCountry.value) {
      // 国家选项随无限滚动结果增长：首屏重建，后续页合并新值。
      const facets: any[] = (result as any)?.facets?.country || [];
      const nextOptions = facets.map((item) => ({
        label: String(item.label || item.value),
        value: String(item.value),
      }));
      if (nextOptions.length) {
        if (reset) {
          countryOptions.value = nextOptions;
        } else {
          const known = new Set(countryOptions.value.map((item) => item.value));
          countryOptions.value = [
            ...countryOptions.value,
            ...nextOptions.filter((item) => !known.has(item.value)),
          ];
        }
        countryOptions.value = ensureSelectedOption(
          countryOptions.value,
          selectedCountry.value,
        );
        facetsChanged = true;
      }
    }
    if (supportsGenre.value) {
      // 题材是 feed 级目录：只在首次加载/切换 feed 时刷新，避免翻页或筛选后被当前页结果改写。
      const feedKey = `${provider}:${feed}`;
      if (genreOptionsFeed.value !== feedKey) {
        const facets: any[] = (result as any)?.facets?.genre || [];
        if (facets.length) {
          genreOptions.value = ensureSelectedOption(
            facets.map((item) => ({
              label: String(item.label || item.value),
              value: String(item.value),
            })),
            selectedGenre.value,
          );
          genreOptionsFeed.value = feedKey;
          facetsChanged = true;
        }
      }
    }
    if (facetsChanged) saveFacetOptions(provider, feed);
    const list = result?.items || [];
    const merged = reset ? list : [...items.value, ...list];
    const seen = new Set<string>();
    items.value = merged.filter((item) => {
      // 同一内容的不同版本（如 Blu-ray/通常版）共用一个 anchor content_id，
      // 优先按锚点去重，避免探索页出现重复卡片。
      const anchor = item.anchor_ref;
      const key = anchor?.external_id
        ? `${item.content_profile || 'default'}:${anchor.provider}:${anchor.external_id}`
        : `${item.provider}:${item.ref?.external_id || item.title}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    hasMore.value = Boolean(result?.has_more);
  } catch {
    // 超时/失败时停止无限滚动，避免底部一直显示加载中。
    if (seq === loadSeq) {
      loadError.value = { message: '加载失败，请稍后重试', retryable: true };
      hasMore.value = false;
    }
  } finally {
    if (seq === loadSeq) {
      loading.value = false;
      loadingMore.value = false;
    }
  }
}

function retryLoad() {
  loadError.value = null;
  if (!items.value.length) {
    page.value = 1;
    loadItems(true);
  } else {
    loadItems(false, true);
  }
}

function beginTabSwitch() {
  // 立即清空并让在途请求失效，避免切换后短暂显示旧榜单内容。
  loadSeq += 1;
  page.value = 1;
  items.value = [];
  hasMore.value = true;
  loading.value = true;
  selectedWeekday.value = '';
  selectedGenre.value = '';
  selectedCountry.value = '';
  selectedSort.value = '';
  sortOptions.value = [];
  sortOptionsFeed.value = '';
  genreOptions.value = [];
  genreOptionsFeed.value = '';
  countryOptions.value = [];
  loadError.value = null;
}

async function selectProvider(provider: string) {
  if (provider === activeProvider.value) return;
  if (metadataSearchActive.value) exitMetadataSearch(false);
  metadataSearchKeyword.value = '';
  activeProvider.value = provider;
  activeFeed.value =
    sources.value.find((item) => item.provider === provider)?.feeds[0]?.key ||
    '';
  beginTabSwitch();
  restoreFeedFilters(provider, activeFeed.value);
  savePreference();
  // 等 facets/activeFeedConfig 重新计算后再请求，避免切 tab 仍用旧榜单参数。
  await nextTick();
  loadItems(true);
}

function selectSort(value: string) {
  selectedSort.value = value;
  savePreference();
  loadItems(true);
}

function chooseSort(value: string) {
  selectSort(value);
  sortPopoverVisible.value = false;
}

async function selectFeed(feed: string) {
  if (feed === activeFeed.value) return;
  metadataSearchKeyword.value = '';
  activeFeed.value = feed;
  beginTabSwitch();
  restoreFeedFilters(activeProvider.value, feed);
  savePreference();
  await nextTick();
  loadItems(true);
}

interface SubscriptionStatus {
  fav: string;
  rssid: string;
}

const subscriptionIndex = ref(new Map<string, SubscriptionStatus>());

function addSubscriptionKey(
  map: Map<string, SubscriptionStatus>,
  key: string | undefined,
  status: SubscriptionStatus,
) {
  if (key && !map.has(key)) map.set(key, status);
}

function normalizeMediaTitle(title: string): string {
  // 只保留字母/数字/汉字，抹平空格、冒号、间隔号等来源差异。
  return (
    String(title || '')
      .toLowerCase()
      .match(/[\p{L}\p{N}]+/gu) || []
  ).join('');
}

function addTitleKeys(
  map: Map<string, SubscriptionStatus>,
  title: string,
  year: string,
  status: SubscriptionStatus,
) {
  const normalized = normalizeMediaTitle(title);
  if (!normalized) return;
  addSubscriptionKey(map, `title:${normalized}:${year}`, status);
  // 不同来源标题可能只有空格/冒号差异，年份也可能缺失，保留纯标题兜底。
  addSubscriptionKey(map, `title:${normalized}`, status);
}

function subscriptionKeys(sub: any): string[] {
  const keys: string[] = [];
  const anchorProvider = String(
    sub.anchor_provider || sub.provider || '',
  ).trim();
  const anchorExternal = String(sub.anchor_external_id || '').trim();
  if (anchorProvider && anchorExternal) {
    keys.push(`anchor:${anchorProvider}:${anchorExternal}`);
  }
  if (anchorExternal) keys.push(`external:${anchorExternal}`);
  if (sub.tmdbid) keys.push(`tmdb:${sub.tmdbid}`);
  if (sub.keyword) {
    keys.push(`keyword:${sub.content_profile || 'default'}:${sub.keyword}`);
    keys.push(`keyword:${sub.keyword}`);
  }
  if (sub.name) keys.push(`name:${sub.name}:${sub.year || ''}`);
  return keys;
}

async function loadSubscriptionIndex() {
  try {
    const movieProfiles = [
      'default',
      ...getContentProfileOptions()
        .filter(
          (option) =>
            !['anime', 'tv'].includes(
              getContentProfilePresentationType(option.value) || 'movie',
            ),
        )
        .map((option) => option.value),
    ];
    const [movies, tvs] = await Promise.all([
      Promise.all(
        movieProfiles.map((profile) =>
          getMovieSubscriptionApi(undefined, profile).catch(() => []),
        ),
      ),
      getTvSubscriptionApi().catch(() => []),
    ]);
    const index = new Map<string, SubscriptionStatus>();
    for (const sub of [...movies.flat(), ...(tvs as any[])]) {
      if (!sub?.id) continue;
      const status = { fav: '1', rssid: String(sub.id) };
      for (const key of subscriptionKeys(sub)) {
        addSubscriptionKey(index, key, status);
      }
      addTitleKeys(index, sub.name || '', String(sub.year || ''), status);
    }
    subscriptionIndex.value = index;
  } catch {
    subscriptionIndex.value = new Map();
  }
}

function subscriptionFor(
  item: DiscoveryApi.Item,
): SubscriptionStatus | undefined {
  const index = subscriptionIndex.value;
  const anchorProvider = item.anchor_ref?.provider;
  const anchorExternal = item.anchor_ref?.external_id;
  if (anchorProvider && anchorExternal) {
    const found = index.get(`anchor:${anchorProvider}:${anchorExternal}`);
    if (found) return found;
  }
  if (anchorExternal) {
    const found = index.get(`external:${anchorExternal}`);
    if (found) return found;
  }
  if (item.provider === 'tmdb' && item.ref.external_id) {
    const found = index.get(`tmdb:${item.ref.external_id}`);
    if (found) return found;
  }
  const external = item.ref.external_id || '';
  const keywordKey = index.get(
    `keyword:${item.content_profile || 'default'}:${external}`,
  );
  if (keywordKey) return keywordKey;
  const byName = index.get(`name:${item.title}:${item.year || ''}`);
  if (byName) return byName;
  // 不同元数据源标题可能只差空格/冒号（如“龙珠超：比鲁斯” vs “龙珠超 比鲁斯”）。
  const normalized = normalizeMediaTitle(item.title);
  const byTitle =
    index.get(`title:${normalized}:${item.year || ''}`) ||
    index.get(`title:${normalized}`);
  if (byTitle) return byTitle;
  if (item.extra?.in_library) return { fav: '2', rssid: '' };
  return undefined;
}

function itemId(item: DiscoveryApi.Item) {
  return item.anchor_ref?.external_id || item.ref.external_id;
}

function itemTmdbId(item: DiscoveryApi.Item) {
  return item.provider === 'tmdb' ? item.ref.external_id : undefined;
}

function itemType(item: DiscoveryApi.Item) {
  // 自定义画像可声明自己的 presentation_type（如 av），剧集类才走季/集流程
  const profileType = getContentProfilePresentationType(item.content_profile);
  if (profileType === 'tv' || profileType === 'anime') return 'tv';
  return item.ref.media_type || 'movie';
}

function itemMetadataRef(item: DiscoveryApi.Item) {
  return `${item.ref.provider}:${item.ref.external_id}`;
}

function itemSourceLabel(item: DiscoveryApi.Item) {
  return (
    sources.value.find((source) => source.provider === item.provider)?.name ||
    item.provider
  );
}

function itemDetailLink(item: DiscoveryApi.Item) {
  const path = getContentProfileDetailPath(item.content_profile);
  if (!path) return undefined;
  const params = new URLSearchParams({
    provider: item.ref.provider,
    ref: item.ref.external_id,
    id: item.anchor_ref?.external_id || item.ref.external_id,
    type: 'movie',
    profile: item.content_profile || '',
  });
  return `${path}?${params.toString()}`;
}

function itemVote(item: DiscoveryApi.Item) {
  const values = Object.values(item.rating || {});
  return values.length ? values[0] : undefined;
}

function handleSearchFromCard(item: Record<string, any>) {
  // 榜单真实来源和内部身份锚点是两回事。
  const sourceProvider = String(item.provider || '').trim();
  const anchorProvider = String(item.anchorProvider || sourceProvider).trim();
  const externalId = String(item.anchorExternalId || '').trim();
  // 只有 content_id 这类内容编号源才用编号当关键词；豆瓣/Bangumi/TMDB
  // 使用标题，避免把 37923549 这样的豆瓣 ID 当成搜索词。
  const contentIdProfile =
    anchorProvider === 'content_id' ||
    (item.contentProfile &&
      !['anime', 'default', 'movie', 'tv'].includes(
        String(item.contentProfile),
      ));
  const searchWord = contentIdProfile && externalId ? externalId : item.title;
  router.push({
    path: '/media/search',
    query: {
      s: searchWord,
      from: item.contentProfile ? 'subscription' : 'discovery',
      tmdbid: item.tmdbId || '',
      media_type: item.mediaType || item.type || '',
      metadata_source: sourceProvider || anchorProvider,
      metadata_ref: item.metadataRef || '',
      anchor_provider: anchorProvider,
      anchor_external_id: externalId,
      content_profile: item.contentProfile || '',
      poster: item.poster || '',
      vote: item.vote || '',
      year: item.year || '',
    },
  });
}

function handleCardSearch(item: DiscoveryApi.Item) {
  handleSearchFromCard({
    anchorExternalId: item.anchor_ref?.external_id,
    anchorProvider: item.anchor_ref?.provider || item.ref.provider,
    provider: item.ref.provider,
    metadataRef: itemMetadataRef(item),
    contentProfile: item.content_profile || '',
    id: itemId(item),
    mediaType: itemType(item),
    // 普通元数据源统一用标题；content_id 由 handleSearchFromCard 用编号。
    title: item.title,
    tmdbId: itemTmdbId(item),
    poster: item.poster || '',
    vote: itemVote(item),
    year: item.year || '',
    type: itemType(item),
  });
}

function saveFacetOptions(provider: string, feed: string) {
  const key = filterPreferenceKey(provider, feed);
  if (!key) return;
  const previous = readPreference();
  const saved = previous.facetOptions?.[key];
  localStorage.setItem(
    PREF_KEY,
    JSON.stringify({
      ...previous,
      facetOptions: {
        ...previous.facetOptions,
        [key]: {
          genre: genreOptions.value.length
            ? cloneOptions(genreOptions.value)
            : saved?.genre,
          country: countryOptions.value.length
            ? cloneOptions(countryOptions.value)
            : saved?.country,
          sort: sortOptions.value.length
            ? cloneOptions(sortOptions.value)
            : saved?.sort,
        },
      },
    }),
  );
}

function savePreference() {
  const previous = readPreference();
  const key = filterPreferenceKey(activeProvider.value, activeFeed.value);
  const current: DiscoveryFilterPreference = {
    year: selectedYear.value,
    seasonQuarter: selectedSeasonQuarter.value,
    weekday: selectedWeekday.value,
    genre: selectedGenre.value,
    country: selectedCountry.value,
    sort: selectedSort.value,
  };
  const routeName = currentRouteName();
  const discoveryRoute = isDiscoveryRoute(routeName);
  const filters = { ...previous.filters };
  if (key) filters[key] = current;
  const routes = { ...previous.routes };
  if (discoveryRoute) {
    routes[routeName] = {
      provider: activeProvider.value,
      feed: activeFeed.value,
    };
  }
  const facetOptions = { ...previous.facetOptions };
  if (key) {
    const saved = facetOptions[key];
    facetOptions[key] = {
      genre: genreOptions.value.length
        ? cloneOptions(genreOptions.value)
        : saved?.genre,
      country: countryOptions.value.length
        ? cloneOptions(countryOptions.value)
        : saved?.country,
      sort: sortOptions.value.length
        ? cloneOptions(sortOptions.value)
        : saved?.sort,
    };
  }
  localStorage.setItem(
    PREF_KEY,
    JSON.stringify({
      provider: activeProvider.value,
      feed: activeFeed.value,
      lastRoute: discoveryRoute ? routeName : previous.lastRoute,
      routes,
      filters,
      lastFilters: current,
      facetOptions,
    }),
  );
}

function restoreFeedFilters(provider: string, feed: string) {
  const preference = readPreference();
  const key = filterPreferenceKey(provider, feed);
  const savedState = key ? preference.filters?.[key] : undefined;
  const sameSelection =
    preference.provider === provider && preference.feed === feed;
  const state =
    savedState || (sameSelection ? preference.lastFilters : undefined);
  selectedYear.value = state?.year || '';
  selectedSeasonQuarter.value =
    state?.seasonQuarter || currentSeason().split('-q')[1] || '1';
  selectedWeekday.value = state?.weekday || '';
  selectedGenre.value = state?.genre || '';
  selectedCountry.value = state?.country || '';
  selectedSort.value = state?.sort || '';
  const options = key ? preference.facetOptions?.[key] : undefined;
  genreOptions.value = ensureSelectedOption(
    cloneOptions(options?.genre),
    selectedGenre.value,
  );
  countryOptions.value = ensureSelectedOption(
    cloneOptions(options?.country),
    selectedCountry.value,
  );
  sortOptions.value = ensureSelectedOption(
    cloneOptions(options?.sort),
    selectedSort.value,
  );
  genreOptionsFeed.value = '';
  sortOptionsFeed.value = '';
}

function selectYear(value: string) {
  selectedYear.value = value;
  savePreference();
  loadItems(true);
}

function selectWeekday(value: string) {
  selectedWeekday.value = value;
  savePreference();
  loadItems(true);
}

function selectGenre(value: string) {
  selectedGenre.value = value;
  savePreference();
  loadItems(true);
}

function selectCountry(value: string) {
  selectedCountry.value = value;
  savePreference();
  loadItems(true);
}

function resetDiscoveryFilters() {
  if (metadataSearchActive.value) {
    exitMetadataSearch();
    return;
  }
  selectedYear.value = '';
  selectedSeasonQuarter.value = currentSeason().split('-q')[1] || '1';
  selectedWeekday.value = '';
  selectedGenre.value = '';
  selectedCountry.value = '';
  selectedSort.value = '';
  savePreference();
  loadItems(true);
}

function loadMore() {
  if (!hasMore.value || loading.value || loadingMore.value) return;
  page.value += 1;
  loadItems(false);
}

function isNearPageBottom(target?: EventTarget | null) {
  const viewportHeight = window.innerHeight;
  const documentElement = document.documentElement;
  if (documentElement.scrollHeight - window.scrollY - viewportHeight < 600) {
    return true;
  }
  if (
    target instanceof HTMLElement &&
    target.scrollHeight > target.clientHeight + 100
  ) {
    return target.scrollHeight - target.scrollTop - target.clientHeight < 600;
  }
  return false;
}

function handleScrollForLoadMore(event: Event) {
  if (!hasMore.value || loading.value || loadingMore.value) return;
  if (scrollCheckFrame) return;
  scrollCheckFrame = requestAnimationFrame(() => {
    scrollCheckFrame = 0;
    if (isNearPageBottom(event.target)) loadMore();
  });
}

function setupLoadMoreObserver() {
  if (!('IntersectionObserver' in window)) return;
  loadMoreObserver?.disconnect();
  loadMoreObserver = new IntersectionObserver(
    (entries) => {
      if (entries.some((entry) => entry.isIntersecting)) loadMore();
    },
    { rootMargin: '240px 0px' },
  );
  if (sentinelRef.value) loadMoreObserver.observe(sentinelRef.value);
}

watch(selectedYear, (value) => {
  if (!value) return;
  const index = yearOptions.value.findIndex((item) => item.value === value);
  if (index >= COLLAPSED_YEAR_COUNT) yearsExpanded.value = true;
});

watch(
  [feeds, activeFeed],
  () => {
    const index = feeds.value.findIndex(
      (item) => item.key === activeFeed.value,
    );
    feedsExpanded.value = index >= COLLAPSED_FEED_COUNT;
  },
  { immediate: true },
);

watch(
  () => route.name,
  async (name) => {
    if (!isDiscoveryRoute(String(name || ''))) return;
    if (metadataSearchActive.value) exitMetadataSearch();
    applyPreset();
    await nextTick();
    loadItems(true);
  },
);

watch(
  [hasMore, loading, loadingMore],
  async () => {
    await nextTick();
    if (hasMore.value && sentinelRef.value) {
      if (!loadMoreObserver) setupLoadMoreObserver();
      else {
        loadMoreObserver.unobserve(sentinelRef.value);
        loadMoreObserver.observe(sentinelRef.value);
      }
      // 筛选后结果可能变少，sentinel 一直在视口内，IntersectionObserver
      // 不会产生新的 intersecting 事件；直接用 sentinel 的视口位置补页，
      // 避免 document 不是滚动容器时判断失败。
      if (!loading.value && !loadingMore.value) {
        const rect = sentinelRef.value.getBoundingClientRect();
        if (rect.top <= window.innerHeight + 240) {
          loadMore();
        }
      }
    }
  },
  { immediate: true },
);

onMounted(async () => {
  void loadMetadataProviders();
  // 榜单数据优先：订阅状态只影响卡片角标，等首屏数据渲染后再后台加载。
  await loadSources();
  await loadItems(true);
  await nextTick();
  setupLoadMoreObserver();
  window.addEventListener('scroll', handleScrollForLoadMore, true);
  void loadSubscriptionIndex();
});

onUnmounted(() => {
  loadMoreObserver?.disconnect();
  loadMoreObserver = null;
  window.removeEventListener('scroll', handleScrollForLoadMore, true);
  if (scrollCheckFrame) cancelAnimationFrame(scrollCheckFrame);
});
</script>

<template>
  <div class="p-4">
    <PageHeader :title="pageTitle" subtitle="按来源浏览榜单、季度新番与新剧">
      <template #actions>
        <DiscoverySearchBar
          v-model:keyword="metadataSearchKeyword"
          :source-name="activeSource?.name || '当前来源'"
          :disabled="!metadataSearchSupported"
          :disabled-reason="metadataSearchDisabledReason"
          @search="handleMetadataSearch"
        />
        <NButton
          aria-label="重置"
          title="重置"
          :disabled="contentLoading"
          @click="resetDiscoveryFilters"
        >
          <template #icon>
            <IconifyIcon icon="lucide:rotate-ccw" class="size-4" />
          </template>
          <span>重置</span>
        </NButton>
        <NButton
          aria-label="刷新"
          title="刷新"
          :loading="contentLoading"
          @click="retryCurrentContent"
        >
          <template #icon>
            <IconifyIcon icon="lucide:refresh-cw" class="size-4" />
          </template>
          <span>刷新</span>
        </NButton>
      </template>
    </PageHeader>

    <NSpin :show="loadingSources">
      <section class="discovery-filter" aria-label="内容筛选">
        <div class="filter-row">
          <span class="filter-label">来源</span>
          <div class="filter-scroll source-list" role="tablist">
            <button
              v-for="source in orderedSources"
              :key="source.provider"
              type="button"
              class="source-tab"
              :class="{ active: activeProvider === source.provider }"
              :aria-pressed="activeProvider === source.provider"
              @click="selectProvider(source.provider)"
            >
              {{ source.name }}
            </button>
          </div>
        </div>

        <div v-if="metadataSearchActive" class="filter-row filter-row--wrap">
          <span class="filter-label">搜索</span>
          <div class="metadata-search-context">
            <span>
              {{ activeSource?.name }} · “{{
                metadataSearchKeyword
              }}”的元数据结果
            </span>
            <NButton size="tiny" secondary @click="exitMetadataSearch()">
              返回榜单
            </NButton>
          </div>
        </div>

        <template v-else>
          <div class="filter-divider"></div>

          <div class="filter-row filter-row--wrap">
            <span class="filter-label">榜单</span>
            <div class="filter-scroll feed-list" role="tablist">
              <button
                v-for="feed in visibleFeeds"
                :key="feed.key"
                type="button"
                class="feed-tab"
                :class="{ active: activeFeed === feed.key }"
                :aria-pressed="activeFeed === feed.key"
                @click="selectFeed(feed.key)"
              >
                {{ feed.title }}
              </button>
              <button
                v-if="hiddenFeedCount > 0 || feedsExpanded"
                type="button"
                class="feed-toggle"
                @click="feedsExpanded = !feedsExpanded"
              >
                <IconifyIcon
                  :icon="
                    feedsExpanded ? 'lucide:chevron-up' : 'lucide:chevron-down'
                  "
                  class="feed-toggle-icon"
                />
                {{ feedsExpanded ? '收起' : '更多' }}
              </button>
            </div>
            <div v-if="supportsSort" class="sort-control">
              <NPopover
                v-model:show="sortPopoverVisible"
                trigger="click"
                placement="bottom-end"
              >
                <template #trigger>
                  <NButton
                    circle
                    quaternary
                    size="small"
                    class="sort-trigger"
                    :class="{ active: selectedSort }"
                    :title="sortButtonTitle"
                    aria-label="排序"
                  >
                    <template #icon>
                      <IconifyIcon icon="lucide:list-filter" class="size-4" />
                    </template>
                  </NButton>
                </template>
                <div
                  class="sort-option-list"
                  role="listbox"
                  aria-label="排序选项"
                >
                  <button
                    v-for="option in availableSortOptions"
                    :key="option.value || 'default'"
                    type="button"
                    class="sort-option"
                    :class="{
                      active:
                        selectedSort === option.value ||
                        (!selectedSort && !option.value),
                    }"
                    role="option"
                    :aria-selected="selectedSort === option.value"
                    @click="chooseSort(option.value)"
                  >
                    <span>{{ option.label }}</span>
                    <IconifyIcon
                      v-if="
                        selectedSort === option.value ||
                        (!selectedSort && !option.value)
                      "
                      icon="lucide:check"
                      class="sort-option-check"
                    />
                  </button>
                </div>
              </NPopover>
            </div>
          </div>

          <template v-if="supportsYear">
            <div class="filter-divider"></div>
            <div class="filter-row filter-row--facets">
              <span class="filter-label">年份</span>
              <div class="facet-group">
                <div class="facet facet--years">
                  <div class="year-list">
                    <button
                      v-for="year in visibleYearOptions"
                      :key="year.value || 'all'"
                      type="button"
                      class="year-tab"
                      :class="{ active: selectedYear === year.value }"
                      :aria-pressed="selectedYear === year.value"
                      @click="selectYear(year.value)"
                    >
                      {{ year.label === '全部年份' ? '全部' : year.label }}
                    </button>
                    <button
                      v-if="hiddenYearCount > 0 || yearsExpanded"
                      type="button"
                      class="feed-toggle"
                      @click="yearsExpanded = !yearsExpanded"
                    >
                      <IconifyIcon
                        :icon="
                          yearsExpanded
                            ? 'lucide:chevron-up'
                            : 'lucide:chevron-down'
                        "
                        class="feed-toggle-icon"
                      />
                      {{ yearsExpanded ? '收起' : '更多' }}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </template>

          <template v-if="supportsSeason">
            <div class="filter-divider"></div>
            <div class="filter-row filter-row--facets">
              <span class="filter-label">季度</span>
              <div class="facet-group">
                <div class="year-list">
                  <button
                    v-for="quarter in ['1', '2', '3', '4']"
                    :key="quarter"
                    type="button"
                    class="year-tab"
                    :class="{ active: selectedSeasonQuarter === quarter }"
                    :aria-pressed="selectedSeasonQuarter === quarter"
                    @click="selectSeasonQuarter(quarter)"
                  >
                    Q{{ quarter }}
                  </button>
                </div>
              </div>
            </div>
          </template>

          <div v-if="supportsWeekday" class="filter-row filter-row--wrap">
            <span class="filter-label">放送日</span>
            <div class="year-list">
              <button
                v-for="day in weekdayOptions"
                :key="day.value || 'all'"
                type="button"
                class="year-tab"
                :class="{ active: selectedWeekday === day.value }"
                :aria-pressed="selectedWeekday === day.value"
                @click="selectWeekday(day.value)"
              >
                {{ day.value ? day.label : '全部' }}
              </button>
            </div>
          </div>
          <div
            v-if="supportsGenre && hasGenreOptions"
            class="filter-row filter-row--wrap"
          >
            <span class="filter-label">题材</span>
            <div class="year-list">
              <button
                type="button"
                class="year-tab"
                :class="{ active: selectedGenre === '' }"
                :aria-pressed="selectedGenre === ''"
                @click="selectGenre('')"
              >
                全部
              </button>
              <button
                v-for="genre in genreOptions"
                :key="genre.value"
                type="button"
                class="year-tab"
                :class="{ active: selectedGenre === genre.value }"
                :aria-pressed="selectedGenre === genre.value"
                @click="selectGenre(genre.value)"
              >
                {{ genre.label }}
              </button>
            </div>
          </div>
          <div
            v-if="supportsCountry && countryOptions.length > 0"
            class="filter-row filter-row--wrap"
          >
            <span class="filter-label">国家/地区</span>
            <div class="year-list">
              <button
                type="button"
                class="year-tab"
                :class="{ active: selectedCountry === '' }"
                :aria-pressed="selectedCountry === ''"
                @click="selectCountry('')"
              >
                全部
              </button>
              <button
                v-for="country in countryOptions"
                :key="country.value"
                type="button"
                class="year-tab"
                :class="{ active: selectedCountry === country.value }"
                :aria-pressed="selectedCountry === country.value"
                @click="selectCountry(country.value)"
              >
                {{ country.label }}
              </button>
            </div>
          </div>
        </template>
      </section>

      <NSpin :show="contentLoading">
        <div
          v-if="visibleItems.length > 0"
          class="grid grid-cols-2 items-stretch gap-4 md:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6"
        >
          <MediaCard
            v-for="item in visibleItems"
            :key="`${item.provider}:${item.ref.external_id}`"
            :id="itemId(item)"
            :tmdb-id="itemTmdbId(item)"
            :title="item.title"
            :poster="item.poster"
            :type="itemType(item)"
            :media-type="itemType(item)"
            :vote="itemVote(item)"
            :year="item.year"
            :genres="item.tags?.slice(0, 4)"
            :anchor-provider="item.anchor_ref?.provider"
            :anchor-external-id="item.anchor_ref?.external_id"
            :content-category="item.extra?.['adult.category']"
            :content-profile="item.content_profile"
            :metadata-ref="itemMetadataRef(item)"
            :detail-link="itemDetailLink(item)"
            :source-label="itemSourceLabel(item)"
            :fav="subscriptionFor(item)?.fav || '0'"
            :rssid="subscriptionFor(item)?.rssid || ''"
            @search="() => handleCardSearch(item)"
          />
        </div>
        <EmptyState
          v-else-if="!contentLoading && activeContentError"
          :title="metadataSearchActive ? '搜索失败' : '加载失败'"
          :subtitle="activeContentError.message"
        >
          <template #action>
            <NButton
              v-if="activeContentError.retryable"
              size="small"
              type="primary"
              @click="retryCurrentContent"
            >
              重试
            </NButton>
          </template>
        </EmptyState>
        <EmptyState
          v-else-if="!contentLoading"
          :title="metadataSearchActive ? '未找到相关元数据' : '没有找到内容'"
          :subtitle="
            metadataSearchActive
              ? '请调整关键词或切换元数据来源后重试'
              : '切换来源、榜单或筛选条件后再试'
          "
        />
      </NSpin>

      <template v-if="!metadataSearchActive">
        <div
          v-if="hasMore || loadingMore"
          ref="sentinelRef"
          class="flex flex-col items-center justify-center gap-2 mt-6 min-h-12"
        >
          <template v-if="loadingMore">
            <IconifyIcon
              icon="lucide:loader-circle"
              class="size-6 animate-spin text-primary"
            />
            <span class="text-xs text-muted-foreground">加载中...</span>
          </template>
          <button
            v-else
            type="button"
            class="text-xs text-muted-foreground hover:text-foreground"
            @click="loadMore"
          >
            已加载 {{ items.length }} 条，继续滚动或点击加载更多
          </button>
        </div>
        <div
          v-else-if="loadError && items.length > 0"
          class="flex flex-col items-center justify-center gap-2 mt-6"
        >
          <span class="text-sm text-muted-foreground">{{
            loadError.message
          }}</span>
          <NButton
            v-if="loadError.retryable"
            size="small"
            type="primary"
            @click="retryLoad"
          >
            重试
          </NButton>
        </div>
        <div
          v-else-if="items.length > 0"
          class="text-center text-sm text-muted-foreground mt-6"
        >
          已加载全部
        </div>
      </template>

      <PluginSlot target="discovery.panels" />
    </NSpin>
  </div>
</template>

<style scoped>
/* stylelint-disable no-duplicate-selectors */
.discovery-filter {
  padding: 0 0.9rem;
  margin-bottom: 1rem;
  background: hsl(var(--card));
  border: 1px solid hsl(var(--border));
  border-radius: 0.75rem;
}

html.theme-glass .discovery-filter.discovery-filter.discovery-filter {
  background:
    linear-gradient(135deg, hsl(var(--primary) / 5%), transparent 58%),
    hsl(var(--glass-surface) / calc(var(--glass-card-opacity) * 0.52));
  border-color: hsl(
    var(--glass-card-border) / calc(var(--glass-card-border-opacity) * 0.7)
  );
  box-shadow:
    inset 0 1px 0 hsl(var(--glass-highlight) / 45%),
    0 16px 36px -26px hsl(var(--glass-shadow-color) / 28%);
  backdrop-filter: blur(20px) saturate(145%);
}

.filter-row {
  display: flex;
  gap: 0.9rem;
  align-items: center;
  min-height: 3rem;
}

.filter-row--wrap {
  flex-wrap: nowrap;
  padding: 0.55rem 0;
}

.filter-label {
  flex: none;
  width: 2.25rem;
  font-size: 0.6875rem;
  font-weight: 600;
  color: hsl(var(--muted-foreground));
  text-transform: uppercase;
  letter-spacing: 0.08em;
}

.metadata-search-context {
  display: flex;
  flex: 1;
  gap: 0.75rem;
  align-items: center;
  justify-content: space-between;
  min-width: 0;
  font-size: 0.875rem;
  color: hsl(var(--foreground));
}

.metadata-search-context > span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

@media (max-width: 640px) {
  .metadata-search-context {
    flex-direction: column;
    gap: 0.5rem;
    align-items: flex-start;
  }

  .metadata-search-context > span {
    white-space: normal;
  }
}

.filter-divider {
  height: 1px;
  margin: 0 -0.9rem;
  background: hsl(var(--border));
}

.filter-scroll {
  display: flex;
  flex-wrap: nowrap;
  gap: 0.25rem;
  overflow-x: auto;
  scrollbar-width: none;
}

.filter-scroll::-webkit-scrollbar {
  display: none;
}

.source-list {
  flex: 1;
  align-items: center;
  min-width: 0;
}

.feed-list {
  flex: 1;
  align-items: center;
  min-width: 0;
}

.sort-control {
  display: flex;
  flex: none;
  gap: 0.5rem;
  align-items: center;
  margin-inline-start: auto;
}

.sort-control .filter-label {
  width: auto;
}

.sort-trigger {
  width: 2rem;
  height: 2rem;
  padding: 0;
}

.sort-trigger.active {
  color: hsl(var(--primary));
  background: hsl(var(--primary) / 10%);
}

.sort-option-list {
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
  width: 12rem;
  padding: 0.375rem;
}

.sort-option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  padding: 0.5rem 0.625rem;
  font: inherit;
  color: hsl(var(--foreground));
  text-align: left;
  cursor: pointer;
  background: transparent;
  border: 0;
  border-radius: 0.5rem;
}

.sort-option:hover {
  background: hsl(var(--accent));
}

.sort-option:focus-visible {
  outline: 2px solid hsl(var(--primary));
  outline-offset: 1px;
}

.sort-option.active {
  font-weight: 600;
  color: hsl(var(--primary));
  background: hsl(var(--primary) / 10%);
}

.sort-option-check {
  flex: none;
  width: 1rem;
  height: 1rem;
}

.source-tab {
  flex: none;
  padding: 0.45rem 0.65rem;
  font-size: 0.875rem;
  color: hsl(var(--muted-foreground));
  white-space: nowrap;
  cursor: pointer;
  background: transparent;
  border: none;
  border-radius: 0.4rem;
  transition:
    color 0.15s ease,
    background-color 0.15s ease;
}

.source-tab:hover {
  color: hsl(var(--foreground));
  background: hsl(var(--accent));
}

.source-tab.active {
  font-weight: 600;
  color: hsl(var(--primary));
  background: hsl(var(--primary) / 10%);
}

.feed-list {
  flex: 1;
  flex-wrap: nowrap;
  align-items: center;
  overflow-x: auto;
}

.feed-tab {
  flex: none;
  padding: 0.3rem 0.7rem;
  font-size: 0.8125rem;
  color: hsl(var(--muted-foreground));
  white-space: nowrap;
  cursor: pointer;
  background: transparent;
  border: 1px solid transparent;
  border-radius: 999px;
  transition:
    color 0.15s ease,
    background-color 0.15s ease,
    border-color 0.15s ease;
}

.feed-tab:hover {
  color: hsl(var(--foreground));
  background: hsl(var(--accent));
}

.feed-tab.active {
  font-weight: 500;
  color: hsl(var(--primary-foreground));
  background: hsl(var(--primary));
  border-color: hsl(var(--primary));
}

.year-list {
  display: flex;
  flex: 1;
  flex-wrap: nowrap;
  gap: 0.25rem;
  align-items: center;
  min-width: 0;
  max-width: 100%;
  padding-inline-end: 0.75rem;
  overflow-x: auto;
  scroll-padding-inline-end: 0.75rem;
  scrollbar-width: none;
}

.year-list::-webkit-scrollbar {
  display: none;
}

.year-tab {
  flex: none;
  padding: 0.2rem 0.55rem;
  font-size: 0.75rem;
  color: hsl(var(--muted-foreground));
  white-space: nowrap;
  cursor: pointer;
  background: transparent;
  border: 1px solid hsl(var(--border));
  border-radius: 0.35rem;
  transition:
    color 0.15s ease,
    background-color 0.15s ease,
    border-color 0.15s ease;
}

html.theme-glass .discovery-filter .year-tab.year-tab {
  color: hsl(var(--muted-foreground));
  background: transparent;
  border-color: hsl(var(--border) / 55%);
  box-shadow: none;
  backdrop-filter: none;
}

html.theme-glass .discovery-filter .year-tab.year-tab:hover {
  background: hsl(var(--primary) / 8%);
  border-color: hsl(var(--primary) / 24%);
}

html.theme-glass .discovery-filter .year-tab.year-tab.active {
  color: hsl(var(--primary));
  background: hsl(var(--primary) / 14%);
  border-color: hsl(var(--primary) / 32%);
}

html.theme-glass .discovery-filter .feed-toggle.feed-toggle {
  color: hsl(var(--muted-foreground));
  background: transparent;
  border-color: transparent;
  box-shadow: none;
  backdrop-filter: none;
}

html.theme-glass .discovery-filter .feed-toggle.feed-toggle:hover {
  color: hsl(var(--foreground));
  background: hsl(var(--accent));
}

.year-tab:hover {
  color: hsl(var(--foreground));
  background: hsl(var(--accent));
}

.year-tab.active {
  font-weight: 600;
  color: hsl(var(--primary));
  background: hsl(var(--primary) / 10%);
  border-color: hsl(var(--primary) / 30%);
}

.facet--years {
  flex-wrap: wrap;
}

.feed-toggle {
  display: inline-flex;
  flex: none;
  gap: 0.15rem;
  align-items: center;
  padding: 0.3rem 0.55rem;
  font-size: 0.8125rem;
  color: hsl(var(--muted-foreground));
  white-space: nowrap;
  cursor: pointer;
  background: transparent;
  border: none;
  border-radius: 999px;
  transition:
    color 0.15s ease,
    background-color 0.15s ease;
}

.feed-toggle:hover {
  color: hsl(var(--foreground));
  background: hsl(var(--accent));
}

.feed-toggle-icon {
  width: 0.875rem;
  height: 0.875rem;
}

.filter-row--facets {
  padding: 0.55rem 0;
}

.facet-group {
  display: flex;
  flex: 1;
  flex-wrap: nowrap;
  gap: 0.75rem;
  align-items: center;
  min-width: 0;
  max-width: 100%;
  overflow: visible;
}

.facet {
  display: flex;
  flex: 1;
  gap: 0.4rem;
  align-items: center;
  min-width: 0;
  font-size: 0.75rem;
  color: hsl(var(--muted-foreground));
}

@media (max-width: 640px) {
  .discovery-filter {
    max-width: 100%;
    padding: 0 0.75rem;
    overflow: hidden;
  }

  .filter-row {
    flex-direction: column;
    gap: 0.35rem;
    align-items: flex-start;
    min-width: 0;
    padding: 0.55rem 0;
  }

  .filter-scroll {
    width: 100%;
    min-width: 0;
    max-width: 100%;
  }

  .filter-label {
    width: auto;
  }

  .filter-row--wrap {
    flex-flow: row nowrap;
    align-items: center;
  }

  .feed-list {
    flex: 1;
    width: auto;
    min-width: 0;
  }

  .sort-control {
    width: auto;
    margin-inline-start: auto;
  }

  .sort-option-list {
    width: 10rem;
  }
}
</style>

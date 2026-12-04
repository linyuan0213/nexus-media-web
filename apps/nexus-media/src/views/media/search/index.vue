<script lang="ts" setup>
import type {
  AdvancedIndexerGroup,
  AdvancedSearchSiteOption,
  AdvancedSearchSourceOption,
  FilterState,
  MediaItem,
  SearchResult,
  SearchResultWithFilter,
  TorrentItem,
} from '#/components/search/types';
import type { SubscribeConfirmItem } from '#/components/subscribe/SubscribeConfirmModal.vue';
import type { SubscribeEditItem } from '#/components/subscribe/SubscribeEditModal.vue';

import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';

import { IconifyIcon } from '@vben/icons';

import { NButton, NEmpty, NInput, NModal, NSelect, NSpin } from 'naive-ui';

import {
  getMetadataProvidersApi,
  getSearchResultApi,
  searchMetadataApi,
  webSearchApi,
} from '#/api';
import {
  downloadSearchResultApi,
  getDownloadDirsApi,
  getDownloadSettingsApi,
} from '#/api/modules/download';
import { getMediaDetailByRefApi } from '#/api/modules/media';
import {
  getSiteParseHealthLatestApi,
  getVisibleSitesApi,
} from '#/api/modules/site';
import {
  addSubscriptionApi,
  addSubscriptionMediaApi,
  deleteSubscriptionApi,
  getDefaultSubscriptionSettingApi,
  removeSubscriptionApi,
} from '#/api/modules/subscription';
import EmptyState from '#/components/empty/EmptyState.vue';
import AdvancedSearchPanel from '#/components/search/AdvancedSearchPanel.vue';
import SearchMediaCard from '#/components/search/SearchMediaCard.vue';
import SearchProgressCard from '#/components/search/SearchProgressCard.vue';
import SearchResultInfo from '#/components/search/SearchResultInfo.vue';
import SearchTorrentTable from '#/components/search/SearchTorrentTable.vue';
import SubscribeConfirmModal from '#/components/subscribe/SubscribeConfirmModal.vue';
import SubscribeEditModal from '#/components/subscribe/SubscribeEditModal.vue';
import { useDownloadEventStream } from '#/composables/useDownloadEventStream';
import { useSearchProgress } from '#/composables/useSearchProgress';
import {
  getContentProfileDefaultSearchSource,
  getContentProfileDetailPath,
  getContentProfileForSource,
  getContentProfileLabel,
  getContentProfileOverviewFallback,
  getContentProfileSearchSources,
  getContentProfileSourceOptions,
} from '#/plugin-framework';
import { useAppNotification } from '#/utils/notify';

const route = useRoute();
const router = useRouter();
const notification = useAppNotification();
const { start: startSSE, stop: stopSSE } = useDownloadEventStream();

const subscribeConfirmShow = ref(false);
const subscribeConfirmItem = ref<null | SubscribeConfirmItem>(null);
const subscribeEditShow = ref(false);
const subscribeEditItem = ref<null | SubscribeEditItem>(null);
const subscribeConfirmPending = ref(false);

function normalizeMediaType(type?: string): 'anime' | 'movie' | 'tv' {
  if (!type) return 'tv';
  const t = type.toLowerCase();
  if (t === 'movie' || t === '电影') return 'movie';
  if (t === 'anime' || t === '动漫') return 'anime';
  if (t === 'tv' || t === '剧集' || t === '电视剧') return 'tv';
  return 'tv';
}

function mediaIdentityKey(item: any): string {
  if (item?.identity_id) return `id:${item.identity_id}`;
  const provider = String(item?.anchor_provider || item?.provider || '').trim();
  const external = String(item?.anchor_external_id || '').trim();
  if (provider && external) return `${provider}:${external}`;
  if (item?.metadata_ref) return String(item.metadata_ref);
  if (item?.tmdb_id) return `tmdb:${item.tmdb_id}`;
  return `local:${item?.id || item?.key || item?.title || ''}`;
}

function itemLinks(item: any): Array<{ label: string; url: string }> {
  if (Array.isArray(item?.links) && item.links.length > 0) return item.links;
  const links: Array<{ label: string; url: string }> = [];
  if (item?.douban_id) {
    links.push({
      label: '豆瓣',
      url: `https://movie.douban.com/subject/${item.douban_id}`,
    });
  }
  if (item?.tmdbid && String(item.tmdbid) !== '0') {
    links.push({
      label: 'TMDB',
      url: `https://www.themoviedb.org/${item.type === 'movie' ? 'movie' : 'tv'}/${item.tmdbid}`,
    });
  }
  if (item?.anchor_provider === 'bangumi' && item?.anchor_external_id) {
    links.push({
      label: 'Bangumi',
      url: `https://bgm.tv/subject/${item.anchor_external_id}`,
    });
  }
  return links;
}

function itemLink(item: any): string {
  if (item?.link) return item.link;
  const anchorExternal = item?.anchor_external_id || item?.douban_id;
  if (item?.anchor_provider === 'douban' && anchorExternal) {
    return `https://movie.douban.com/subject/${anchorExternal}`;
  }
  if (item?.anchor_provider === 'bangumi' && anchorExternal) {
    return `https://bgm.tv/subject/${anchorExternal}`;
  }
  if (item?.douban_id) {
    return `https://movie.douban.com/subject/${item.douban_id}`;
  }
  return itemLinks(item)[0]?.url || '';
}

function updateCardSubscribeState(title: string, fav: string, rssid?: string) {
  for (const item of results.value) {
    if (item.title === title) {
      item.fav = fav;
      if (rssid !== undefined) item.rssid = String(rssid);
    }
  }
}

async function handleSubscribe(item: SearchResult, e: Event) {
  e.stopPropagation();
  const mtype = normalizeMediaType(item.type_key || item.type);
  // 电影已订阅 → 取消订阅；电视剧已订阅 → 仍打开季选择框以追加其他季
  if (item.fav === '1' && item.rssid && mtype === 'movie') {
    try {
      await deleteSubscriptionApi(Number(item.rssid));
      updateCardSubscribeState(item.title, '');
      notification.success('已取消订阅', { description: item.title });
    } catch (error: any) {
      notification.error('取消订阅失败', { description: error?.message || '' });
    }
    return;
  }
  const resultProvider = String(
    (item as any).anchor_provider || (item as any).provider || '',
  ).trim();
  const resultExternal = String(
    (item as any).anchor_external_id || item.key || '',
  ).trim();
  subscribeConfirmItem.value = {
    id: resultExternal,
    tmdbid: resultProvider === 'tmdb' ? String(item.tmdbid || '') : '',
    mediaid:
      (item as any).metadata_ref ||
      (resultProvider ? `${resultProvider}:${resultExternal}` : resultExternal),
    title: item.title,
    year: item.year || '',
    type: mtype,
    image: item.poster,
    overview: item.overview,
    content_profile: effectiveContentProfile(item),
    metadata_ref: (item as any).metadata_ref,
    provider: (item as any).provider,
    anchor_provider: (item as any).anchor_provider,
    anchor_external_id: (item as any).anchor_external_id,
  };
  subscribeConfirmShow.value = true;
}

async function handleConfirmSubscribe(payload: {
  add: number[];
  autoMode: boolean;
  remove: number[];
  selected: number[];
}) {
  const it = subscribeConfirmItem.value;
  if (!it) return;
  const { add, remove, selected } = payload;
  subscribeConfirmPending.value = true;
  try {
    const typeParam = it.type === 'movie' ? 'movie' : 'tv';
    if (typeParam === 'tv') {
      let lastRssid = '';
      for (const season of add) {
        const r: any = await addSubscriptionMediaApi({
          name: it.title,
          year: it.year || '',
          type: 'tv',
          mediaid: it.mediaid || String(it.id),
          season: String(season),
          content_profile: it.content_profile,
          metadata_ref: it.metadata_ref,
          provider: it.provider,
          image: it.image,
        });
        lastRssid = r?.rssid ? String(r.rssid) : lastRssid;
      }
      for (const season of remove) {
        await removeSubscriptionApi({
          name: it.title,
          year: it.year || '',
          type: 'tv',
          tmdbid: it.tmdbid || undefined,
          anchor_provider: it.anchor_provider,
          anchor_external_id: it.anchor_external_id,
          metadata_ref: it.metadata_ref,
          season: String(season),
          content_profile: it.content_profile,
        });
      }
      const fav = selected.length > 0 ? '1' : '';
      const parts: string[] = [];
      if (add.length > 0) parts.push(`订阅 ${add.length} 季`);
      if (remove.length > 0) parts.push(`退订 ${remove.length} 季`);
      notification.success('操作成功', {
        description: `${it.title} 已${parts.join('、')}`,
      });
      updateCardSubscribeState(it.title, fav, lastRssid || undefined);
      updateMediaSubscribeState(it.id, fav, lastRssid || undefined);
    } else {
      const res: any = await addSubscriptionMediaApi({
        name: it.title,
        year: it.year || '',
        type: typeParam,
        mediaid: it.mediaid || String(it.id),
        content_profile: it.content_profile,
        metadata_ref: it.metadata_ref,
        provider: it.provider,
        anchor_provider: it.anchor_provider,
        anchor_external_id: it.anchor_external_id,
        image: it.image,
      });
      const success = res?.code === 0 || res?.success || res?.rssid || !res;
      if (success) {
        notification.success('订阅成功', {
          description: res?.msg || `${it.title} 已添加订阅`,
        });
        updateCardSubscribeState(
          it.title,
          '1',
          res?.rssid ? String(res.rssid) : undefined,
        );
        updateMediaSubscribeState(
          it.id,
          '1',
          res?.rssid ? String(res.rssid) : undefined,
        );
      } else {
        notification.error('订阅失败', { description: res?.msg || '未知错误' });
      }
    }
  } catch (error: any) {
    notification.error('操作失败', { description: error?.message || '' });
  } finally {
    subscribeConfirmPending.value = false;
    subscribeConfirmShow.value = false;
  }
}

async function handleEditSubscribe() {
  const it = subscribeConfirmItem.value;
  if (!it) return;
  const mtype = it.type === 'movie' ? 'movie' : 'tv';
  let defaults: any = {};
  try {
    const res: any = await getDefaultSubscriptionSettingApi(
      mtype,
      it.content_profile,
    );
    defaults = res?.data || res || {};
  } catch {
    // ignore
  }
  subscribeEditItem.value = {
    name: it.title,
    year: it.year || '',
    type: mtype,
    tmdbid: it.tmdbid || '',
    image: it.image,
    content_profile: it.content_profile,
    metadata_ref: it.metadata_ref,
    mediaid: it.mediaid,
    season: '',
    fuzzy_match: false,
    over_edition: !!(
      defaults.over_edition && String(defaults.over_edition) === '1'
    ),
    filter_restype: defaults.restype || defaults.filter_restype || '',
    filter_pix: defaults.pix || defaults.filter_pix || '',
    filter_team: defaults.team || defaults.filter_team || '',
    filter_rule: defaults.rule == null ? '' : String(defaults.rule),
    filter_include: defaults.include || defaults.filter_include || '',
    filter_exclude: defaults.exclude || defaults.filter_exclude || '',
    filter_free:
      defaults.free != null && String(defaults.free) === '1'
        ? true
        : (defaults.filter_free ?? false),
    download_setting:
      defaults.download_setting == null
        ? ''
        : String(defaults.download_setting),
    rss_sites: Array.isArray(defaults.rss_sites) ? defaults.rss_sites : [],
    search_sites: Array.isArray(defaults.search_sites)
      ? defaults.search_sites
      : [],
  } as SubscribeEditItem;
  subscribeConfirmShow.value = false;
  subscribeEditShow.value = true;
}

async function handleConfirmEdit(data: Record<string, any>) {
  try {
    const isCustom =
      !!data.content_profile && data.content_profile !== 'default';
    const res: any = isCustom
      ? await addSubscriptionMediaApi(data)
      : await addSubscriptionApi(data);
    const it = subscribeConfirmItem.value;
    if (it) {
      updateCardSubscribeState(
        it.title,
        '1',
        res?.rssid ? String(res.rssid) : undefined,
      );
      updateMediaSubscribeState(
        mediaIdentityKey(it),
        '1',
        res?.rssid ? String(res.rssid) : undefined,
      );
    }
    notification.success('订阅成功', {
      description: `${data.name} 已添加订阅`,
    });
  } catch (error: any) {
    notification.error('订阅失败', { description: error?.message || '' });
  } finally {
    subscribeEditShow.value = false;
  }
}

function updateMediaSubscribeState(
  mediaId: string,
  fav: string,
  rssid?: string,
) {
  for (const m of mediaResults.value) {
    if (mediaIdentityKey(m) === mediaId) {
      m.fav = fav;
      if (rssid !== undefined) m.rssid = String(rssid);
    }
  }
}

const loading = ref(false);
const keyword = ref('');
const searchtype = ref<string>('');
const contentProfileKey = computed(() =>
  String(route.query.content_profile || ''),
);
const profileSources = computed(() =>
  getContentProfileSearchSources(contentProfileKey.value),
);
const initialMetadataSource = String(route.query.metadata_source || '').trim();
const metadataSource = ref(
  initialMetadataSource && initialMetadataSource !== 'content_id'
    ? initialMetadataSource
    : getContentProfileDefaultSearchSource(contentProfileKey.value),
);
// 全局搜索会带 metadata_source 直接进来；初始化时必须同步 searchtype，
// 否则默认来源 watcher 会把它改回 TMDB。
if (initialMetadataSource && initialMetadataSource !== 'content_id') {
  searchtype.value = initialMetadataSource;
}

function applyIncomingSource(source: string) {
  const normalized = source.trim();
  if (normalized && normalized !== 'content_id') {
    metadataSource.value = normalized;
    searchtype.value = normalized;
    return;
  }
  // content_id 只是内部锚点，不能作为来源选项显示。
  metadataSource.value = getContentProfileDefaultSearchSource(
    contentProfileKey.value,
  );
  searchtype.value = '';
}

watch(profileSources, (sources) => {
  if (!sources.length) return;
  if (!sources.some((item) => item.value === metadataSource.value)) {
    metadataSource.value = sources[0]!.value;
  }
});

function setSearchKeyword(k: string) {
  keyword.value = k;
}

// 显示模式：empty | media(普通搜索媒体结果) | torrent(种子结果)
const displayMode = ref<'empty' | 'media' | 'torrent'>('empty');

const mediaResults = ref<MediaItem[]>([]);
const searchTargetMedia = ref<MediaItem | null>(null);
let searchRequestToken = 0;
const autoMatchInfo = ref<null | {
  keyword: string;
  mode: 'fallback' | 'matched';
  title?: string;
  year?: string;
}>(null);
const autoMatchCandidates = ref<MediaItem[]>([]);
const routePosterForCurrentSearch = computed(() => {
  const routeKeyword = String(route.query.s || '').trim();
  const currentKeyword = keyword.value.trim();
  if (
    routeKeyword &&
    routeKeyword.toUpperCase() !== currentKeyword.toUpperCase()
  ) {
    return '';
  }
  return String(route.query.poster || '');
});
const searchProgressTarget = computed(
  () =>
    searchTargetMedia.value ||
    autoMatchCandidates.value[0] ||
    mediaResults.value[0] ||
    null,
);
const searchMatchLabel = computed(() => {
  const info = autoMatchInfo.value;
  if (info && info.keyword && info.keyword !== keyword.value.trim()) {
    return '';
  }
  if (!info) {
    const target = searchProgressTarget.value;
    if (!target) return '';
    const suffix = target.year ? `（${target.year}）` : '';
    return `已匹配：${target.title || keyword.value}${suffix}`;
  }
  if (info.mode === 'fallback') {
    return `未匹配元数据，按关键词「${info.keyword}」搜索`;
  }
  const suffix = info.year ? `（${info.year}）` : '';
  return `已匹配：${info.title || keyword.value}${suffix}`;
});

const emptyResultMedia = computed(
  () =>
    searchTargetMedia.value ||
    autoMatchCandidates.value[0] ||
    mediaResults.value[0] ||
    null,
);
const emptySubscribeItem = computed(() => {
  const media = emptyResultMedia.value;
  if (!media) return null;
  return {
    ...media,
    content_profile: media.content_profile || '',
    fav: String(media.fav || '0'),
    key: String(media.anchor_external_id || media.id || media.title || ''),
    metadata_ref: media.metadata_ref || '',
    poster: media.poster || media.image || '',
    provider: media.provider || media.anchor_provider || '',
    tmdbid: String(media.tmdb_id || ''),
    type_key: media.media_type || media.type || 'movie',
  };
});

function subscribeEmptyResult(event: Event) {
  const item = emptySubscribeItem.value;
  if (!item) return;
  if (item.content_profile && item.content_profile !== 'default') {
    void handleResultSubscribe(item as any);
    return;
  }
  void handleSubscribe(item as any, event);
}

// 搜索页快照：切走再切回时恢复关键词/结果/进度，避免重复发起搜索
interface SearchSnapshot {
  keyword: string;
  sessionId: string;
  displayMode: 'empty' | 'media' | 'torrent';
  searchtype: string;
  metadataSource: string;
  status: 'completed' | 'idle' | 'running';
  from: string;
  mediaResults: MediaItem[];
  autoMatchInfo?: null | {
    keyword: string;
    mode: 'fallback' | 'matched';
    title?: string;
    year?: string;
  };
  autoMatchCandidates?: MediaItem[];
  targetMedia?: MediaItem | null;
  torrentRequest?: null | TorrentSearchPayload;
  version: number;
  updatedAt: number;
}

const SEARCH_SNAPSHOT_KEY = 'nexus:search:snapshot';
const SEARCH_SNAPSHOT_VERSION = 9;
const SEARCH_SNAPSHOT_TTL = 30 * 60 * 1000;

// 最近一次种子搜索参数，供站点筛选变化时按同一目标重跑
type TorrentSearchPayload = Parameters<typeof webSearchApi>[0];
const lastTorrentRequest = ref<null | TorrentSearchPayload>(null);

function requestTorrentSearch(payload: TorrentSearchPayload) {
  lastTorrentRequest.value = payload;
  saveSearchSnapshot({ torrentRequest: payload });
  return webSearchApi(payload);
}

function readSearchSnapshot(): null | SearchSnapshot {
  try {
    const raw = sessionStorage.getItem(SEARCH_SNAPSHOT_KEY);
    if (!raw) return null;
    const snapshot = JSON.parse(raw) as SearchSnapshot;
    if (!snapshot || typeof snapshot !== 'object') return null;
    if (Number(snapshot.version || 0) !== SEARCH_SNAPSHOT_VERSION) {
      // 过滤规则/快照结构变更后不再恢复旧结果，避免旧的错误资源再次出现。
      sessionStorage.removeItem(SEARCH_SNAPSHOT_KEY);
      return null;
    }
    if (Date.now() - Number(snapshot.updatedAt || 0) > SEARCH_SNAPSHOT_TTL) {
      sessionStorage.removeItem(SEARCH_SNAPSHOT_KEY);
      return null;
    }
    return snapshot;
  } catch {
    return null;
  }
}

function saveSearchSnapshot(patch: Partial<SearchSnapshot> = {}) {
  try {
    const previous = readSearchSnapshot();
    const snapshot: SearchSnapshot = {
      ...previous,
      keyword: keyword.value,
      sessionId: searchSessionId.value,
      displayMode: displayMode.value,
      searchtype: searchtype.value,
      metadataSource: metadataSource.value,
      status: previous?.status || 'idle',
      from: String(route.query.from || previous?.from || ''),
      mediaResults: previous?.mediaResults || [],
      autoMatchInfo: previous?.autoMatchInfo ?? null,
      autoMatchCandidates: previous?.autoMatchCandidates || [],
      targetMedia: searchTargetMedia.value ?? previous?.targetMedia ?? null,
      torrentRequest: previous?.torrentRequest || null,
      ...patch,
      version: SEARCH_SNAPSHOT_VERSION,
      updatedAt: Date.now(),
    };
    if (snapshot.mediaResults.length > 40) {
      snapshot.mediaResults = snapshot.mediaResults.slice(0, 40);
    }
    sessionStorage.setItem(SEARCH_SNAPSHOT_KEY, JSON.stringify(snapshot));
  } catch {}
}

function clearSearchSnapshot() {
  try {
    sessionStorage.removeItem(SEARCH_SNAPSHOT_KEY);
  } catch {}
}

/** 仅恢复确实有结果的快照，避免空结果/已完成会话把页面锁在旧状态 */
function canRestoreSearchSnapshot(
  snapshot: null | SearchSnapshot,
  keywordText: string,
  sessionId: string,
): boolean {
  return Boolean(
    snapshot &&
    snapshot.keyword === keywordText &&
    (!sessionId || snapshot.sessionId === sessionId) &&
    (snapshot.mediaResults?.length ?? 0) > 0,
  );
}

/** 恢复上次搜索；运行中的任务只续接进度，不重新发起搜索 */
function restoreSearchSnapshot(snapshot: SearchSnapshot) {
  resultPollToken += 1;
  stopSearchProgress();
  keyword.value = snapshot.keyword || '';
  searchtype.value = snapshot.searchtype || '';
  metadataSource.value = snapshot.metadataSource || '';
  displayMode.value = snapshot.displayMode || 'empty';
  searchSessionId.value = snapshot.sessionId || '';
  lastTorrentRequest.value = snapshot.torrentRequest || null;
  autoMatchInfo.value = snapshot.autoMatchInfo ?? null;
  autoMatchCandidates.value = Array.isArray(snapshot.autoMatchCandidates)
    ? snapshot.autoMatchCandidates
    : snapshot.displayMode === 'torrent'
      ? snapshot.mediaResults || []
      : [];
  searchTargetMedia.value =
    snapshot.targetMedia ||
    (snapshot.displayMode === 'torrent'
      ? snapshot.autoMatchCandidates?.[0] || snapshot.mediaResults?.[0] || null
      : null);
  if (snapshot.displayMode === 'media') {
    mediaResults.value = Array.isArray(snapshot.mediaResults)
      ? snapshot.mediaResults
      : [];
    loading.value = false;
    return;
  }
  if (!snapshot.sessionId) {
    loading.value = false;
    return;
  }
  loading.value = true;
  if (snapshot.status === 'running') {
    startSearchProgress(snapshot.sessionId, () => {
      saveSearchSnapshot({ status: 'completed' });
      void loadResultsWhenReady();
    });
  }
  void loadResultsWhenReady();
}

/** 统一的进度跟踪：开始时写快照，结束后标记完成 */
function trackSearchProgress(sessionId: string, onCompleted: () => void) {
  saveSearchSnapshot({
    sessionId,
    status: 'running',
    displayMode: displayMode.value,
    keyword: keyword.value,
  });
  startSearchProgress(sessionId, () => {
    saveSearchSnapshot({
      status: 'completed',
      mediaResults: mediaResults.value,
    });
    onCompleted();
  });
}

// 种子搜索结果
const results = ref<SearchResultWithFilter[]>([]);
const resultCount = ref(0);
let preserveResultsOnEmpty = false;
let lastSearchedKeyword = '';
const {
  pct: searchProgressPct,
  text: searchProgressText,
  sites: searchProgressSites,
  target: searchProgressBackendTarget,
  start: startSearchProgress,
  stop: stopSearchProgress,
} = useSearchProgress();
watch(searchProgressBackendTarget, (target) => {
  if (!target) return;
  const item = target as MediaItem;
  searchTargetMedia.value = {
    ...item,
    id: String(item.id || item.anchor_external_id || item.title || ''),
    media_type: item.media_type || item.type || 'tv',
  } as MediaItem;
  autoMatchInfo.value = {
    keyword: keyword.value.trim(),
    mode: 'matched',
    title: String(item.title || ''),
    year: String(item.year || ''),
  };
});

const searchSessionId = ref('');
let resultPollToken = 0;
const SEARCH_SESSION_KEY = 'nexus:search:session';

const seasonCollapsed = ref<Record<string, boolean>>({});

function toggleSeasonCollapse(key: string) {
  seasonCollapsed.value = {
    ...seasonCollapsed.value,
    [key]: !seasonCollapsed.value[key],
  };
}

// 高级搜索面板
const advancedPanelVisible = ref(false);
// 可选索引器（站点）：空 = 全部当前用户可见站点
const siteCatalog = ref<AdvancedSearchSiteOption[]>([]);
const siteCatalogLoading = ref(true);
const siteOptions = computed(() =>
  siteCatalog.value
    .filter((site) => !site.disabled)
    .map((site) => ({ label: site.label, value: site.value })),
);
const siteDisplayNames = ref<Record<string, string>>({});
const SITE_FILTER_KEY = 'media_search_sites';
const ALL_SITES_VALUE = '__all__';
const SYNCED_DEFAULTS_KEY = 'nexus:search:synced_defaults';

const INDEXER_SOURCE_LABELS: Record<string, string> = {
  builtin: '内置',
  jackett: 'Jackett',
  prowlarr: 'Prowlarr',
  http: 'HTTP',
};

function resolveIndexerSourceLabel(source?: string, fallback?: string) {
  const key = String(source || 'builtin').toLowerCase();
  if (INDEXER_SOURCE_LABELS[key]) return INDEXER_SOURCE_LABELS[key]!;
  if (key.startsWith('http')) return 'HTTP';
  return String(fallback || source || '插件');
}

function isPluginIndexerSource(source?: string) {
  const key = String(source || 'builtin').toLowerCase();
  return (
    key !== 'builtin' &&
    key !== 'jackett' &&
    key !== 'prowlarr' &&
    !key.startsWith('http')
  );
}

function siteHealthWarning(status?: string) {
  if (!status) return undefined;
  return ['error', 'failed', 'warn', 'warning'].includes(
    String(status).toLowerCase(),
  )
    ? '站点解析异常'
    : undefined;
}

const advancedIndexerGroups = computed<AdvancedIndexerGroup[]>(() => {
  const groups = new Map<string, AdvancedIndexerGroup>();
  for (const site of siteCatalog.value) {
    const current = groups.get(site.source);
    if (current) {
      if (!site.disabled) current.count += 1;
      if (site.warning) current.warningCount += 1;
      continue;
    }
    groups.set(site.source, {
      count: site.disabled ? 0 : 1,
      label: site.sourceLabel,
      plugin: site.plugin,
      value: site.source,
      warning: site.warning,
      warningCount: site.warning ? 1 : 0,
    });
  }
  const sourceOrder: Record<string, number> = {
    builtin: 0,
    jackett: 1,
    prowlarr: 2,
    http: 3,
  };
  return [...groups.values()]
    .filter((group) => group.count > 0)
    .toSorted((a, b) => {
      const rankA = sourceOrder[a.value] ?? 4;
      const rankB = sourceOrder[b.value] ?? 4;
      if (rankA !== rankB) return rankA - rankB;
      return a.label.localeCompare(b.label, 'zh-CN');
    });
});

function readSavedSites(): string[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(SITE_FILTER_KEY) || '[]');
    const list = Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string')
      : [];
    return list.includes(ALL_SITES_VALUE) ? [ALL_SITES_VALUE] : list;
  } catch {
    return [];
  }
}

function readSyncedDefaults(): string[] {
  try {
    const parsed = JSON.parse(
      localStorage.getItem(SYNCED_DEFAULTS_KEY) || '[]',
    );
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string')
      : [];
  } catch {
    return [];
  }
}

function writeSyncedDefaults(sites: string[]) {
  try {
    localStorage.setItem(SYNCED_DEFAULTS_KEY, JSON.stringify(sites));
  } catch {}
}

// 同步初始化，避免可见站点异步返回后覆盖用户刚做的选择
const selectedSites = ref<string[]>(readSavedSites());
// 当前页面手动改过站点后，类型默认站点不能覆盖用户选择。
const siteSelectionTouched = ref(false);
const siteSelectionDirty = ref(false);

function buildSiteFilter(defaultFirst = false): Record<string, any> {
  // 显式选择「全部已授权站点」：传空数组，后端归一为全站
  if (selectedSites.value.includes(ALL_SITES_VALUE)) return { site: [] };
  const selected = selectedSites.value.filter(
    (item) => item !== ALL_SITES_VALUE,
  );
  if (selected.length === 0) {
    return defaultFirst ? { site_default_first: true } : {};
  }
  // 探索/订阅来源：默认站点优先，页面选择作为 fallback；
  // 手动搜索：页面选择直接生效。
  return defaultFirst
    ? { site_default_first: true, site_fallback: selected }
    : { site: selected };
}

/**
 * 探索/订阅跳转：用订阅默认站点更新“搜索站点”。
 * - 内置类型（TV/电影/动漫）：默认站点直接替换搜索站点；
 * - 插件画像：默认站点 + 已手动选择的站点合并，避免丢掉插件专属站点；
 * - 默认未配置时保留当前选择。
 */
async function syncSitesFromSubscriptionDefault(
  mediaType?: string,
  profile?: string,
  replace = false,
) {
  // 从订阅进入时默认订阅站点优先，先清掉上次搜索残留的“全部站点”。
  if (selectedSites.value.includes(ALL_SITES_VALUE)) {
    selectedSites.value = [];
  }
  try {
    const mtype = (mediaType || (profile ? 'movie' : 'tv')).trim();
    const res: any = await getDefaultSubscriptionSettingApi(
      mtype,
      profile || undefined,
    );
    const setting = res?.data || res || {};
    const sites = Array.isArray(setting.search_sites)
      ? setting.search_sites.filter(
          (item: any) => typeof item === 'string' && item,
        )
      : [];
    if (sites.length === 0) {
      if (replace) selectedSites.value = [];
      return;
    }
    const isPluginProfile = Boolean(profile) && profile !== 'default';
    let next = [...sites];
    if (isPluginProfile && !replace) {
      const previous = readSyncedDefaults();
      const explicit = selectedSites.value.filter(
        (item) => item !== ALL_SITES_VALUE && !previous.includes(item),
      );
      for (const item of explicit) {
        if (!next.includes(item)) next.push(item);
      }
    }
    selectedSites.value = next;
    writeSyncedDefaults(sites);
    await nextTick();
  } catch {
    // 默认设置读取失败时保留页面当前选择
  }
}

/**
 * 普通媒体搜索：按媒体类型/插件画像读取订阅默认 search_sites。
 * 有默认站点时只使用默认站点；没有配置时才回退到搜索页当前站点。
 */
async function applyTypeDefaultSites(mediaType?: string, profile?: string) {
  if (siteSelectionTouched.value) return;
  try {
    const mtype = (mediaType || (profile ? 'movie' : 'tv')).trim();
    const res: any = await getDefaultSubscriptionSettingApi(
      mtype,
      profile || undefined,
    );
    const setting = res?.data || res || {};
    const sites = Array.isArray(setting.search_sites)
      ? setting.search_sites.filter(
          (item: any) => typeof item === 'string' && item,
        )
      : [];
    if (sites.length === 0) return;
    selectedSites.value = sites;
    writeSyncedDefaults(sites);
    await nextTick();
  } catch {
    // 读取失败时保留搜索页站点设置
  }
}

async function loadVisibleSites() {
  siteCatalogLoading.value = true;
  try {
    const [sitesResult, healthResult] = await Promise.allSettled([
      getVisibleSitesApi(),
      getSiteParseHealthLatestApi(),
    ]);
    const list =
      sitesResult.status === 'fulfilled'
        ? Array.isArray(sitesResult.value)
          ? sitesResult.value
          : (sitesResult.value as any)?.data || []
        : [];
    const healthMap = new Map<string, string>();
    if (healthResult.status === 'fulfilled') {
      const healthList = Array.isArray(healthResult.value)
        ? healthResult.value
        : (healthResult.value as any)?.data || [];
      for (const item of healthList) {
        if (item?.site_name && item?.status) {
          healthMap.set(String(item.site_name), String(item.status));
        }
      }
    }
    siteCatalog.value = list.map((i: any) => {
      const source = String(i.source || 'builtin');
      const permissions = Array.isArray(i.permissions) ? i.permissions : [];
      const warning =
        siteHealthWarning(healthMap.get(String(i.name))) ||
        siteHealthWarning(i.health);
      return {
        builtin: Boolean(i.builtin ?? source === 'builtin'),
        disabled: !permissions.includes('search'),
        label: String(i.display_name || i.name || ''),
        permissions,
        plugin: isPluginIndexerSource(source),
        source,
        sourceLabel: resolveIndexerSourceLabel(source, i.source_label),
        value: String(i.name || ''),
        warning,
      };
    });
    siteDisplayNames.value = Object.fromEntries(
      list.map((i: any) => [i.name, i.display_name || i.name]),
    );
  } catch {
    siteCatalog.value = [];
  } finally {
    siteCatalogLoading.value = false;
  }
}

// 站点筛选变化：持久化，并在种子结果页自动按新站点重跑搜索
watch(selectedSites, (val, old) => {
  if (val.includes(ALL_SITES_VALUE) && val.length > 1) {
    const addedAll = !old.includes(ALL_SITES_VALUE);
    selectedSites.value = addedAll
      ? [ALL_SITES_VALUE]
      : val.filter((item) => item !== ALL_SITES_VALUE);
    return;
  }
  localStorage.setItem(SITE_FILTER_KEY, JSON.stringify(val));
});

interface AdvancedSearchState {
  indexers: string[];
  manualSites: boolean;
  metadataSource: string;
  name: string;
  sites: string[];
  type: string;
  updatedAt: number;
  year: string;
}

const ADVANCED_STATE_PREFIX = 'nexus:search:advanced:v1';
const ADVANCED_LAST_TYPE_PREFIX = `${ADVANCED_STATE_PREFIX}:last:`;

const advancedForm = ref({
  metadataSource: '',
  name: '',
  type: '',
  year: '',
});
const advancedActiveIndexers = ref<string[]>([]);
const advancedManualSites = ref(false);
const advancedRestoringState = ref(false);

function advancedStateKeyFor(profile: string, type: string) {
  return `${ADVANCED_STATE_PREFIX}:${profile || 'default'}:${type || 'auto'}`;
}

function readAdvancedState(key: string): AdvancedSearchState | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AdvancedSearchState>;
    return {
      indexers: Array.isArray(parsed.indexers)
        ? parsed.indexers.filter(
            (item): item is string => typeof item === 'string',
          )
        : [],
      manualSites: Boolean(parsed.manualSites),
      metadataSource:
        typeof parsed.metadataSource === 'string' ? parsed.metadataSource : '',
      name: typeof parsed.name === 'string' ? parsed.name : '',
      sites: Array.isArray(parsed.sites)
        ? parsed.sites.filter(
            (item): item is string => typeof item === 'string',
          )
        : [],
      type: typeof parsed.type === 'string' ? parsed.type : '',
      updatedAt: Number(parsed.updatedAt || 0),
      year: typeof parsed.year === 'string' ? parsed.year : '',
    };
  } catch {
    return null;
  }
}

function writeAdvancedState(key: string, state: AdvancedSearchState) {
  try {
    localStorage.setItem(key, JSON.stringify(state));
  } catch {}
}

function readLastAdvancedType(profile: string) {
  try {
    return localStorage.getItem(`${ADVANCED_LAST_TYPE_PREFIX}${profile}`) || '';
  } catch {
    return '';
  }
}

function writeLastAdvancedType(profile: string, type: string) {
  try {
    localStorage.setItem(`${ADVANCED_LAST_TYPE_PREFIX}${profile}`, type);
  } catch {}
}

const advancedProfileKey = computed(() => contentProfileKey.value || 'default');
const advancedStateKey = computed(() =>
  advancedStateKeyFor(advancedProfileKey.value, advancedForm.value.type),
);

function buildAdvancedState(
  type = advancedForm.value.type,
): AdvancedSearchState {
  return {
    indexers: [...advancedActiveIndexers.value],
    manualSites: advancedManualSites.value,
    metadataSource: advancedForm.value.metadataSource,
    name: advancedForm.value.name,
    sites: [...selectedSites.value],
    type,
    updatedAt: Date.now(),
    year: advancedForm.value.year,
  };
}

function saveAdvancedState() {
  if (!advancedPanelVisible.value || advancedRestoringState.value) return;
  writeAdvancedState(advancedStateKey.value, buildAdvancedState());
  writeLastAdvancedType(advancedProfileKey.value, advancedForm.value.type);
}

function applyAdvancedState(state: AdvancedSearchState) {
  advancedRestoringState.value = true;
  advancedForm.value = {
    metadataSource: state.metadataSource,
    name: state.name,
    type: state.type || advancedForm.value.type,
    year: state.year,
  };
  advancedActiveIndexers.value = [...state.indexers];
  advancedManualSites.value = state.manualSites;
  if (state.manualSites) siteSelectionTouched.value = true;
  if (state.sites.length > 0) {
    selectedSites.value = [...state.sites];
  }
  advancedRestoringState.value = false;
}

function loadAdvancedStateFor(key: string) {
  const state = readAdvancedState(key);
  if (!state) return false;
  applyAdvancedState(state);
  return true;
}

watch(
  () => advancedForm.value.type,
  (type, oldType) => {
    if (!advancedPanelVisible.value || advancedRestoringState.value) return;
    writeAdvancedState(
      advancedStateKeyFor(advancedProfileKey.value, oldType),
      buildAdvancedState(oldType),
    );
    writeLastAdvancedType(advancedProfileKey.value, type);
    if (
      !loadAdvancedStateFor(advancedStateKeyFor(advancedProfileKey.value, type))
    ) {
      advancedActiveIndexers.value = [];
      advancedManualSites.value = false;
    }
  },
);

watch(
  [advancedForm, advancedActiveIndexers, selectedSites],
  () => {
    saveAdvancedState();
  },
  { deep: true },
);

function openAdvancedPanel() {
  const profile = advancedProfileKey.value;
  const lastType = readLastAdvancedType(profile);
  if (lastType) {
    advancedRestoringState.value = true;
    advancedForm.value.type = lastType;
    advancedRestoringState.value = false;
  }
  advancedPanelVisible.value = true;
  const restored = loadAdvancedStateFor(advancedStateKey.value);
  if (!restored) {
    if (!advancedForm.value.name) advancedForm.value.name = keyword.value;
    advancedForm.value.metadataSource = '';
  }
}

function closeAdvancedPanel() {
  saveAdvancedState();
  advancedPanelVisible.value = false;
}

function toggleAdvancedPanel() {
  if (advancedPanelVisible.value) closeAdvancedPanel();
  else openAdvancedPanel();
}

// 下载模态框
const downloadModalVisible = ref(false);
const downloadModalLoading = ref(false);
const downloadTorrentId = ref('');
const downloadSettings = ref<Array<{ label: string; value: string }>>([]);
const downloadDirs = ref<Array<{ label: string; value: string }>>([
  { label: '自动', value: '' },
]);
const selectedDownloadSetting = ref('');
const selectedDownloadDir = ref('');

/** 清空搜索页状态；从菜单进入时不恢复上次搜索 */
function resetSearchLanding() {
  resultPollToken += 1;
  stopSearchProgress();
  searchSessionId.value = '';
  keyword.value = '';
  mediaResults.value = [];
  results.value = [];
  resultCount.value = 0;
  displayMode.value = 'empty';
  loading.value = false;
  lastTorrentRequest.value = null;
  clearSearchSnapshot();
  try {
    sessionStorage.removeItem(SEARCH_SESSION_KEY);
  } catch {}
}

const allSitesSelected = computed(
  () =>
    selectedSites.value.length === 0 ||
    selectedSites.value.includes(ALL_SITES_VALUE),
);

function isSiteSelected(value: string): boolean {
  return selectedSites.value.includes(value);
}

function selectAllSites() {
  siteSelectionTouched.value = true;
  siteSelectionDirty.value = true;
  if (!allSitesSelected.value) selectedSites.value = [ALL_SITES_VALUE];
}

function toggleSiteSelection(value: string) {
  siteSelectionTouched.value = true;
  siteSelectionDirty.value = true;
  const current = selectedSites.value.filter(
    (item) => item !== ALL_SITES_VALUE,
  );
  const next = current.includes(value)
    ? current.filter((item) => item !== value)
    : [...current, value];
  selectedSites.value = next.length > 0 ? next : [ALL_SITES_VALUE];
}

function applySiteSelection() {
  void handleSearch();
}

function handleSiteWheel(event: WheelEvent) {
  const el = event.currentTarget as HTMLElement;
  if (el.scrollWidth <= el.clientWidth) return;
  if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
    el.scrollLeft += event.deltaY;
    event.preventDefault();
  }
}

const metadataProviders = ref<
  Array<{
    capabilities: string[];
    label: string;
    plugin: boolean;
    profile: string;
    refPrefixes: string[];
    searchPatterns: string[];
    searchPriority: number;
    value: string;
  }>
>([]);
const metadataProvidersLoaded = ref(false);
const CORE_SOURCE_KEYS = new Set(['bangumi', 'douban', 'tmdb']);
const searchSiteTotal = computed(() => {
  const selected = selectedSites.value.filter(
    (item) => item !== ALL_SITES_VALUE,
  );
  return selected.length || siteOptions.value.length;
});
const baseTypeOptions = computed(() => [
  { label: '全部来源', plugin: false, profile: '', value: '' },
  ...metadataProviders.value,
]);
const pluginSourceOptions = computed(() =>
  getContentProfileSourceOptions().map((item) => ({ ...item, plugin: true })),
);

function normalizeProviderOptionKey(value: string): string {
  const key = String(value || '')
    .trim()
    .toLowerCase();
  if (['content-id', 'content_id', '内容编号'].includes(key))
    return 'content_id';
  return key;
}

const typeOptions = computed(() => {
  // 同一 provider 可能同时来自后端列表和插件画像，且存在大小写/content_id 别名；
  // 统一归一化后合并，避免下拉里出现多个 TMDB、内容编号。
  const merged = new Map<
    string,
    { label: string; plugin: boolean; profile: string; value: string }
  >();
  for (const item of [...baseTypeOptions.value, ...pluginSourceOptions.value]) {
    const key = normalizeProviderOptionKey(item.value);
    if (!key || key === 'content_id') continue;
    // provider 与画像同名的是聚合入口，不是实际元数据来源，不放进来源下拉。
    if (item.profile && normalizeProviderOptionKey(item.profile) === key)
      continue;
    const previous = merged.get(key);
    const plugin = Boolean(item.plugin);
    if (!previous || (!previous.profile && item.profile)) {
      merged.set(key, {
        ...item,
        plugin: previous ? previous.plugin && plugin : plugin,
        value: previous?.value ?? item.value,
      });
    }
  }
  return [...merged.values()];
});
const advancedSourceOptions = computed<AdvancedSearchSourceOption[]>(() =>
  typeOptions.value.map((item) => ({
    label: item.label,
    plugin: item.plugin,
    profile: item.profile,
    value: item.value,
  })),
);
const sourceProfileMap = computed(() =>
  Object.fromEntries(
    typeOptions.value
      .filter((item) => item.profile)
      .map((item) => [item.value, item.profile]),
  ),
);

watch(
  [typeOptions, metadataProvidersLoaded],
  ([options]) => {
    if (
      searchtype.value ||
      !metadataProvidersLoaded.value ||
      options.length === 0
    )
      return;
    // 默认优先核心元数据源；插件来源按安装顺序排在后面，不能抢占默认值。
    const preferred = options.find((item) =>
      CORE_SOURCE_KEYS.has(normalizeProviderOptionKey(item.value)),
    );
    if (preferred) searchtype.value = preferred.value;
  },
  { immediate: true },
);

async function loadMetadataProviders() {
  try {
    const res: any = await getMetadataProvidersApi();
    const list = Array.isArray(res) ? res : res?.data || [];
    metadataProviders.value = list
      .filter(
        (item: any) =>
          Array.isArray(item?.capabilities) &&
          item.capabilities.includes('search'),
      )
      .map((item: any) => {
        const providerKey = String(item.provider);
        const builtin =
          typeof item.builtin === 'boolean'
            ? item.builtin
            : CORE_SOURCE_KEYS.has(normalizeProviderOptionKey(providerKey));
        return {
          capabilities: Array.isArray(item.capabilities)
            ? item.capabilities.map(String)
            : [],
          label: String(item.name || item.provider),
          plugin: !builtin,
          // 插件 provider 也必须在选择后使用自己的 content_profile，
          // 不能因为 visibility=private 被丢弃而回退到 TMDB 搜索。
          profile: String(item.content_profiles?.[0] || ''),
          refPrefixes: Array.isArray(item.ref_prefixes)
            ? item.ref_prefixes.map((prefix: any) =>
                String(prefix).toUpperCase(),
              )
            : [],
          searchPatterns: Array.isArray(item.search_patterns)
            ? item.search_patterns.map(String)
            : [],
          searchPriority: Number(item.search_priority || 100),
          value: providerKey,
        };
      });
  } catch {
    metadataProviders.value = [];
  } finally {
    metadataProvidersLoaded.value = true;
  }
}

function metadataContentId(item: any): string {
  const extra = item?.extra || {};
  return String(
    Object.entries(extra).find(([key]) => key.endsWith('.content_id'))?.[1] ||
      '',
  );
}

function filterMetadataHits(list: any[], query: string): any[] {
  const keywordUp = query.trim().toUpperCase();
  if (!keywordUp) return list;
  const exact = list.filter(
    (item) =>
      metadataContentId(item).toUpperCase() === keywordUp ||
      String(item.title || '').toUpperCase() === keywordUp,
  );
  return exact.length > 0 ? exact : list;
}

function mapMetadataResults(list: any[]): MediaItem[] {
  const routePoster = routePosterForCurrentSearch.value;
  const routeVote = String(route.query.vote || '');
  const routeYear = String(route.query.year || '');
  return list.map((item) => {
    const extra = item.extra || {};
    // 新框架的 content_profile 也用于内建分类（如 anime），只有插件注册的画像才走专属路由。
    const rawProfile = String(item.content_profile || '');
    // 保留后端返回的画像；详情路由是否已注册只影响点击跳转，不能把标签降级成电影。
    const contentProfile =
      rawProfile && rawProfile !== 'default' ? rawProfile : 'default';
    const profile = contentProfile;
    const contentId = metadataContentId(item);
    const searchQuery = String(
      extra.search_query || contentId || item.title || '',
    );
    const anchorProvider = String(
      extra.anchor_provider || item.ref?.provider || 'content_id',
    );
    const anchorExternalId = String(
      extra.anchor_external_id || item.ref?.external_id || contentId || '',
    );
    const studio = String(extra.studio || extra[`${profile}.studio`] || '');
    const isKeywordHit =
      String(item.title || '').toUpperCase() ===
        keyword.value.trim().toUpperCase() ||
      String(contentId || '').toUpperCase() ===
        keyword.value.trim().toUpperCase();
    return {
      content_profile: contentProfile,
      id: String(anchorExternalId || contentId || item.title || ''),
      image: item.poster || (isKeywordHit ? routePoster : ''),
      media_type: item.media_type || 'movie',
      fav: String(item.fav || '0'),
      rssid: String(item.rssid || ''),
      metadata_ref: item.ref
        ? `${item.ref.provider}:${item.ref.external_id}`
        : '',
      overview: item.overview || '',
      poster: item.poster || (isKeywordHit ? routePoster : ''),
      provider: item.ref?.provider || '',
      anchor_provider: anchorProvider,
      anchor_external_id: anchorExternalId,
      search_query: searchQuery,
      studio,
      title: item.title || String(contentId || ''),
      tmdb_id: anchorProvider === 'tmdb' ? anchorExternalId : '',
      type: item.media_type || 'movie',
      vote:
        normalizeRating(item.extra?.rating) ||
        (isKeywordHit ? normalizeRating(routeVote) : ''),
      year: item.year || (isKeywordHit ? routeYear : ''),
      sources: [
        metadataProviderLabel(
          String(item.ref?.provider || item.provider || ''),
        ),
      ].filter(Boolean),
      score: Number(item.score || 0),
    };
  });
}

/** 普通搜索：搜索媒体词条 */
function handleSourceTypeChange(value: string) {
  searchtype.value = value;
  if (keyword.value.trim()) handleSearch();
}

/** 解析当前来源对应的内容画像；不能用 provider 名回退成媒体搜索。 */
function resolveSearchTarget() {
  const profilePinned = Boolean(
    contentProfileKey.value && profileSources.value.length > 0,
  );
  const activeProvider = String(
    (profilePinned ? metadataSource.value : searchtype.value) || '',
  );
  const selectedOption = typeOptions.value.find(
    (item) => item.value === activeProvider,
  );
  const sourceProfile =
    (profilePinned ? contentProfileKey.value : '') ||
    selectedOption?.profile ||
    sourceProfileMap.value[activeProvider] ||
    '';
  return { activeProvider, sourceProfile };
}

function normalizeMatchText(value: unknown) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replaceAll(/[\s\-_·:：()（）[\]【】]/g, '')
    .replaceAll(/[\p{P}\p{S}]/gu, '');
}

const AUTO_CORE_SOURCES: Record<string, string[]> = {
  anime: ['bangumi', 'tmdb'],
  movie: ['douban', 'tmdb'],
  tv: ['douban', 'tmdb'],
};

function contentCodeProvider(query: string) {
  const raw = query.trim();
  const normalized = raw.toUpperCase().replaceAll(/[-_ ]/g, '');
  if (!raw) return undefined;
  const patternMatch = metadataProviders.value
    .filter(
      (provider) =>
        provider.capabilities.includes('search') &&
        provider.searchPatterns.some((pattern) => {
          try {
            return new RegExp(pattern, 'i').test(raw);
          } catch {
            return false;
          }
        }),
    )
    .toSorted((a, b) => b.searchPriority - a.searchPriority)[0];
  if (patternMatch) return patternMatch;
  return metadataProviders.value.find(
    (provider) =>
      provider.capabilities.includes('content_id') &&
      provider.capabilities.includes('search') &&
      provider.refPrefixes.some((prefix) => normalized.startsWith(prefix)),
  );
}

function resolveAutoMetadataProvider(
  query: string,
  mediaType?: string,
  profile?: string,
) {
  const profileSource =
    profile && profile !== 'default'
      ? getContentProfileDefaultSearchSource(profile)
      : '';
  if (profileSource) {
    return { provider: profileSource, allowed: [profileSource] };
  }
  const codeProvider = contentCodeProvider(query);
  if (codeProvider) {
    return { provider: codeProvider.value, allowed: [codeProvider.value] };
  }
  const key = String(mediaType || '').toLowerCase();
  return {
    provider: '',
    allowed: AUTO_CORE_SOURCES[key] || ['bangumi', 'douban', 'tmdb'],
  };
}

function filterMetadataByType(items: MediaItem[], mediaType?: string) {
  const type = String(mediaType || '').toLowerCase();
  if (!type) return items;
  return items.filter((item) => {
    const itemType = String(item.type || item.media_type || '').toUpperCase();
    if (!itemType) return true;
    if (type === 'movie') return itemType === 'MOVIE';
    if (type === 'tv') return ['ANIME', 'SERIES', 'TV'].includes(itemType);
    return true;
  });
}

function resolveExactMatch(
  items: MediaItem[],
  query: string,
  preferredProvider = '',
  options: { mediaType?: string; year?: string } = {},
) {
  const q = normalizeMatchText(query);
  if (!q) return null;
  let exact = items.filter((item) => {
    const candidates = [
      item.search_query,
      item.id,
      item.tmdb_id,
      item.anchor_external_id,
      item.title,
    ];
    return candidates.some((value) => normalizeMatchText(value) === q);
  });
  const year = String(options.year || '').trim();
  if (year) {
    exact = exact.filter(
      (item) => !item.year || String(item.year).includes(year),
    );
  }
  const type = String(options.mediaType || '').toLowerCase();
  if (type === 'movie') {
    exact = exact.filter(
      (item) => !item.type || String(item.type).toUpperCase() === 'MOVIE',
    );
  } else if (type === 'tv') {
    exact = exact.filter(
      (item) =>
        !item.type ||
        ['ANIME', 'SERIES', 'TV'].includes(String(item.type).toUpperCase()),
    );
  }
  if (exact.length === 0) return null;
  const distinct = new Set(
    exact.map((item) =>
      [
        normalizeMatchText(item.title),
        String(item.type || item.media_type || '').toUpperCase(),
        String(item.year || ''),
      ].join('|'),
    ),
  );
  // 同名但年份/类型不同的多个作品，必须让用户选择，不能静默挑一个。
  if (distinct.size > 1) return null;
  const yearScore = (item: MediaItem) =>
    year && String(item.year || '').includes(year) ? 0 : 1;
  const typeScore = (item: MediaItem) => {
    if (!type) return 0;
    const itemType = String(item.type || item.media_type || '').toLowerCase();
    return itemType === type ? 0 : 1;
  };
  return exact.toSorted((a, b) => {
    const aPreferred =
      preferredProvider && String(a.provider || '') === preferredProvider
        ? 0
        : 1;
    const bPreferred =
      preferredProvider && String(b.provider || '') === preferredProvider
        ? 0
        : 1;
    return (
      typeScore(a) - typeScore(b) ||
      yearScore(a) - yearScore(b) ||
      aPreferred - bPreferred ||
      Number(b.score || 0) - Number(a.score || 0)
    );
  })[0]!;
}

interface SearchOverrides {
  mediaType?: string;
  metadataSource?: string;
  year?: string;
}

function filterMetadataByYear(items: MediaItem[], year?: string) {
  const target = String(year || '').trim();
  if (!target) return items;
  return items.filter((item) => String(item.year || '').includes(target));
}

async function startRawKeywordSearch(overrides: SearchOverrides = {}) {
  searchTargetMedia.value = null;
  displayMode.value = 'torrent';
  mediaResults.value = [];
  results.value = [];
  loading.value = true;
  autoMatchInfo.value = {
    keyword: keyword.value.trim(),
    mode: 'fallback',
  };
  autoMatchCandidates.value = [];
  saveSearchSnapshot({
    autoMatchInfo: autoMatchInfo.value,
    autoMatchCandidates: [],
  });
  try {
    const filters = {
      ...buildSiteFilter(),
      ...(overrides.year ? { year: overrides.year } : {}),
      ...(overrides.metadataSource
        ? { metadata_source: overrides.metadataSource }
        : {}),
    };
    const resp: any = await requestTorrentSearch({
      filters,
      search_word: keyword.value.trim(),
      ...(overrides.mediaType ? { media_type: overrides.mediaType } : {}),
    });
    searchSessionId.value = resp?.session_id || '';
    if (searchSessionId.value) {
      sessionStorage.setItem(SEARCH_SESSION_KEY, searchSessionId.value);
    }
    trackSearchProgress(searchSessionId.value, () => {
      sessionStorage.removeItem(SEARCH_SESSION_KEY);
      void loadResultsWhenReady();
    });
  } catch (error: any) {
    loading.value = false;
    notification.error('搜索失败', {
      description: error?.message || '未知错误',
    });
  }
}

function backToCandidates() {
  resultPollToken += 1;
  stopSearchProgress();
  autoMatchInfo.value = null;
  displayMode.value = 'media';
  loading.value = false;
  mediaResults.value = autoMatchCandidates.value;
  saveSearchSnapshot({
    displayMode: 'media',
    mediaResults: mediaResults.value,
    autoMatchInfo: null,
    status: 'completed',
  });
}

function searchMetadataWithDeadline(params: any, timeoutMs = 8000) {
  return Promise.race([
    searchMetadataApi(params),
    new Promise((_, reject) => {
      window.setTimeout(() => {
        const error: any = new Error('metadata timeout');
        error.code = 'METADATA_TIMEOUT';
        reject(error);
      }, timeoutMs);
    }),
  ]);
}

async function syncSearchRoute(searchKeyword: string) {
  const query = { ...route.query, s: searchKeyword };
  for (const key of [
    'anchor_external_id',
    'anchor_provider',
    'from',
    'metadata_ref',
    'poster',
    'session_id',
    'tmdbid',
    'vote',
    'year',
  ]) {
    delete (query as Record<string, any>)[key];
  }
  lastHandledQueryKey = routeQueryKey(query);
  await router.replace({ query });
}

async function handleSearch(overrides: SearchOverrides = {}) {
  if (!keyword.value.trim()) return;
  if (overrides.metadataSource !== undefined) {
    metadataSource.value = overrides.metadataSource;
    searchtype.value = overrides.metadataSource;
  }
  const requestToken = ++searchRequestToken;
  siteSelectionDirty.value = false;
  // 取消上一个搜索的结果轮询，避免旧资源结果覆盖当前影视搜索。
  resultPollToken += 1;
  stopSearchProgress();
  const searchKeyword = keyword.value.trim();
  void syncSearchRoute(searchKeyword);
  const sameKeyword =
    searchKeyword !== '' &&
    searchKeyword === lastSearchedKeyword &&
    results.value.length > 0;
  preserveResultsOnEmpty = sameKeyword;
  lastSearchedKeyword = searchKeyword;
  displayMode.value = 'media';
  if (!sameKeyword) {
    mediaResults.value = [];
    results.value = [];
    resultCount.value = 0;
    searchTargetMedia.value = null;
    autoMatchInfo.value = null;
    autoMatchCandidates.value = [];
  }
  loading.value = true;
  saveSearchSnapshot({
    keyword: keyword.value,
    mediaResults: sameKeyword ? mediaResults.value : [],
    autoMatchInfo: null,
    autoMatchCandidates: sameKeyword ? autoMatchCandidates.value : [],
    targetMedia: sameKeyword ? searchTargetMedia.value : null,
    metadataSource: metadataSource.value,
    searchtype: searchtype.value,
    sessionId: '',
    status: 'running',
  });
  let handedOff = false;
  try {
    const { activeProvider, sourceProfile } = resolveSearchTarget();
    const autoTarget = activeProvider
      ? null
      : resolveAutoMetadataProvider(
          keyword.value,
          overrides.mediaType,
          sourceProfile,
        );
    const effectiveProvider = activeProvider || autoTarget?.provider || '';
    const allowedProviders = activeProvider
      ? null
      : new Set(autoTarget?.allowed || []);
    const baseParams = {
      content_profile: sourceProfile || undefined,
      limit: 24,
      ...(overrides.mediaType ? { media_type: overrides.mediaType } : {}),
      query: keyword.value,
    };
    let list: any[] = [];
    if (effectiveProvider) {
      const res: any = await searchMetadataWithDeadline({
        ...baseParams,
        provider: effectiveProvider,
      });
      list = Array.isArray(res) ? res : res?.data || [];
    } else if (allowedProviders && allowedProviders.size > 0) {
      // 自动匹配只查询当前媒体类型对应的核心来源，不把插件 provider 混进来。
      const results = await Promise.allSettled(
        [...allowedProviders].map((provider) =>
          searchMetadataWithDeadline({ ...baseParams, provider }),
        ),
      );
      list = results.flatMap((result) => {
        if (result.status !== 'fulfilled') return [];
        const res: any = result.value;
        return Array.isArray(res) ? res : res?.data || [];
      });
    } else {
      const res: any = await searchMetadataWithDeadline(baseParams);
      list = Array.isArray(res) ? res : res?.data || [];
    }
    if (requestToken !== searchRequestToken) return;
    const mapped = filterMetadataByYear(
      filterMetadataByType(
        mapMetadataResults(filterMetadataHits(list, keyword.value)),
        overrides.mediaType,
      ),
      overrides.year,
    );
    const merged = effectiveProvider ? mapped : mergeMetadataResults(mapped);
    autoMatchCandidates.value = merged;
    mediaResults.value = merged;
    const from = String(route.query.from || '');
    if (merged.length === 0) {
      saveSearchSnapshot({ status: 'idle', mediaResults: [] });
      handedOff = true;
      await startRawKeywordSearch(overrides);
      return;
    }
    const exact = resolveExactMatch(merged, keyword.value, effectiveProvider, {
      mediaType: overrides.mediaType,
      year: overrides.year,
    });
    // 全局搜索只返回一个候选时，用户意图就是直接搜资源，不再展示单卡选择。
    const target =
      exact ||
      (from === 'global-search' && merged.length === 1 ? merged[0]! : null);
    if (target) {
      autoMatchInfo.value = {
        keyword: keyword.value.trim(),
        mode: 'matched',
        title: target.title,
        year: target.year,
      };
      saveSearchSnapshot({
        status: 'running',
        mediaResults: merged,
        autoMatchInfo: autoMatchInfo.value,
        autoMatchCandidates: merged,
      });
      handedOff = true;
      await handleMediaSearch(target, requestToken);
      return;
    }
    autoMatchInfo.value = null;
    displayMode.value = 'media';
    saveSearchSnapshot({
      status: 'completed',
      mediaResults: mediaResults.value,
    });
  } catch (error: any) {
    if (requestToken !== searchRequestToken) return;
    if (error?.code === 'METADATA_TIMEOUT' && !handedOff) {
      await startRawKeywordSearch(overrides);
      return;
    }
    saveSearchSnapshot({ status: 'idle', mediaResults: [] });
    notification.error('搜索失败', {
      description: error?.message || '未知错误',
    });
  } finally {
    if (!handedOff && requestToken === searchRequestToken)
      loading.value = false;
  }
}

/** 点击媒体卡片 → 进入媒体详情 */
function effectiveContentProfile(item: any): string {
  const profile = String(item?.content_profile || '').trim();
  if (profile && profile !== 'default') return profile;
  const source = String(
    item?.provider ||
      item?.anchor_provider ||
      String(item?.metadata_ref || '').split(':')[0] ||
      '',
  );
  return getContentProfileForSource(source);
}

function mediaDetailLink(media: MediaItem) {
  const profile = effectiveContentProfile(media);
  if (!profile) return undefined;
  const detailPath = getContentProfileDetailPath(profile);
  if (!detailPath) return undefined;
  const anchorProvider = String(media.anchor_provider || media.provider || '');
  const anchorExternal = String(
    media.anchor_external_id ||
      media.douban_id ||
      String(media.metadata_ref || '').split(':')[1] ||
      '',
  );
  const params = new URLSearchParams({
    id: String(media.id),
    profile,
    ...(anchorProvider ? { provider: anchorProvider } : {}),
    ...(anchorExternal ? { ref: anchorExternal } : {}),
    ...(media.metadata_ref ? { metadata_ref: media.metadata_ref } : {}),
  });
  return `${detailPath}?${params.toString()}`;
}

/** 点击「搜索资源」→ 触发种子搜索 */
async function handleMediaSearch(
  media: MediaItem,
  requestToken = ++searchRequestToken,
) {
  if (requestToken !== searchRequestToken) return;
  await applyTypeDefaultSites(media.type, media.content_profile);
  if (requestToken !== searchRequestToken) return;
  siteSelectionDirty.value = false;
  searchTargetMedia.value = media;
  resultPollToken += 1;
  stopSearchProgress();
  if (media.content_profile && media.content_profile !== 'default') {
    const code = String(media.search_query || media.id || media.title || '');
    const query: Record<string, string> = {
      s: code,
      from: 'subscription',
      media_type: 'movie',
      content_profile: media.content_profile,
      metadata_source: media.provider || metadataSource.value,
      anchor_provider: media.anchor_provider || media.provider || 'content_id',
      anchor_external_id: media.anchor_external_id || code,
    };
    if (media.poster) query.poster = media.poster;
    if (media.vote) query.vote = String(media.vote);
    if (media.year) query.year = String(media.year);
    // 已经在搜索页时，router.push 相同 query 不会触发 watch；
    // 这里直接发起资源搜索，保证按钮一定有反馈。
    const mediaKeyword = String(media.title || '').trim();
    const sameKeyword =
      mediaKeyword !== '' &&
      mediaKeyword === keyword.value.trim() &&
      results.value.length > 0;
    preserveResultsOnEmpty = sameKeyword;
    displayMode.value = 'torrent';
    if (!sameKeyword) {
      mediaResults.value = [];
      results.value = [];
    }
    loading.value = true;
    requestTorrentSearch({
      filters: {
        ...buildSiteFilter(),
        content_profile: media.content_profile,
        ...(query.metadata_source
          ? { metadata_source: query.metadata_source }
          : {}),
      },
      search_word: code,
      media_type: 'movie',
      anchor_provider: query.anchor_provider,
      anchor_external_id: query.anchor_external_id,
    })
      .then((resp: any) => {
        searchSessionId.value = resp?.session_id || '';
        if (searchSessionId.value)
          sessionStorage.setItem(SEARCH_SESSION_KEY, searchSessionId.value);
        trackSearchProgress(searchSessionId.value, () => {
          sessionStorage.removeItem(SEARCH_SESSION_KEY);
          void loadResultsWhenReady();
        });
      })
      .catch(() => {
        loading.value = false;
        sessionStorage.removeItem(SEARCH_SESSION_KEY);
      });
    return;
  }
  displayMode.value = 'torrent';
  loading.value = true;
  setSearchKeyword(media.title);
  try {
    const raw: any = media as any;
    const metadataRef = String(raw.metadata_ref || '').trim();
    let anchorProvider = String(
      raw.anchor_provider || raw.provider || '',
    ).trim();
    let anchorExternalId = String(raw.anchor_external_id || '').trim();
    if (!anchorProvider && metadataRef.includes(':')) {
      const [provider, ...rest] = metadataRef.split(':');
      anchorProvider = String(provider || '');
      anchorExternalId = anchorExternalId || rest.join(':');
    }
    // 没有显式 provider 时不猜测 TMDB；让后端按标题/类型识别。
    const resp: any = await requestTorrentSearch({
      filters: buildSiteFilter(),
      search_word: media.title,
      metadata_ref: metadataRef || undefined,
      anchor_provider: anchorProvider || undefined,
      anchor_external_id: anchorExternalId || undefined,
      content_profile: raw.content_profile,
      media_type: media.type || media.media_type || '',
    });
    searchSessionId.value = resp?.session_id || '';
    if (searchSessionId.value)
      sessionStorage.setItem(SEARCH_SESSION_KEY, searchSessionId.value);
    trackSearchProgress(resp?.session_id || '', () => {
      sessionStorage.removeItem(SEARCH_SESSION_KEY);
      loadSearchResults();
    });
  } catch (error: any) {
    loading.value = false;
    sessionStorage.removeItem(SEARCH_SESSION_KEY);
    notification.error('搜索失败', {
      description: error?.message || '未知错误',
    });
  }
}

function openResultDetail(item: SearchResult) {
  if (item.content_profile && item.content_profile !== 'default') {
    const detailPath = getContentProfileDetailPath(item.content_profile);
    if (!detailPath) return;
    const contentProvider = String(
      item.anchor_provider || item.provider || '',
    ).trim();
    const contentExternal = String(item.anchor_external_id || '').trim();
    const params = new URLSearchParams({
      id: item.title,
      profile: item.content_profile,
      ...(contentProvider ? { provider: contentProvider } : {}),
      ...(contentExternal ? { ref: contentExternal } : {}),
      ...(item.metadata_ref ? { metadata_ref: item.metadata_ref } : {}),
    });
    router.push(`${detailPath}?${params.toString()}`);
    return;
  }
  const provider = String(item.anchor_provider || item.provider || '').trim();
  const external = String(item.anchor_external_id || '').trim();
  if (provider && external) {
    router.push({
      name: 'MediaDetail',
      query: {
        provider,
        ref: external,
        type: item.type_key || (item.type === 'movie' ? 'movie' : 'tv'),
        ...(item.content_profile ? { profile: item.content_profile } : {}),
      },
    });
    return;
  }
  if (item.tmdbid && item.tmdbid !== '0') {
    router.push({
      name: 'MediaDetail',
      query: {
        id: item.tmdbid,
        type: item.type_key || (item.type === 'movie' ? 'movie' : 'tv'),
      },
    });
  }
}

async function handleResultSubscribe(item: SearchResult) {
  if (!item.content_profile || item.content_profile === 'default') {
    return;
  }
  const code = String(
    (item as any).anchor_external_id || (item as any).id || item.title || '',
  ).trim();
  const preferredProvider =
    item.provider ||
    getContentProfileDefaultSearchSource(item.content_profile) ||
    metadataSource.value ||
    '';
  let metadataRef = item.metadata_ref;
  let metadataTitle = item.title;
  try {
    if (!metadataRef || metadataRef.startsWith('tmdb:')) {
      const res: any = await searchMetadataApi({
        content_profile: item.content_profile,
        limit: 1,
        provider: preferredProvider || undefined,
        query: code,
      });
      const list = Array.isArray(res) ? res : res?.data || [];
      const hit = list.find(
        (entry: any) => entry?.ref?.external_id || entry?.external_id,
      );
      if (hit) {
        const provider = hit.ref?.provider || hit.provider || preferredProvider;
        const externalId = String(
          hit.ref?.external_id || hit.external_id || '',
        );
        metadataRef = `${provider}:${externalId}`;
        metadataTitle = hit.title || metadataTitle;
      }
    }
    subscribeConfirmItem.value = {
      id: code,
      mediaid: `content_id:${code}`,
      title: metadataTitle,
      year: item.year || '',
      type: 'movie',
      image: item.poster,
      overview: item.overview,
      content_profile: item.content_profile,
      metadata_ref: metadataRef,
      provider: preferredProvider,
      anchor_provider: 'content_id',
      anchor_external_id: code,
    };
    subscribeConfirmShow.value = true;
  } catch (error: any) {
    notification.error('订阅失败', {
      description: error?.message || '未知错误',
    });
  }
}

function advancedSourceProfile() {
  if (contentProfileKey.value) return contentProfileKey.value;
  const source = advancedForm.value.metadataSource;
  const option = advancedSourceOptions.value.find(
    (item) => item.value === source,
  );
  return option?.profile || sourceProfileMap.value[source] || '';
}

function reusableAdvancedAnchor(
  name: string,
  source: string,
  mediaType: string,
): MediaItem | null {
  const query = normalizeMatchText(name);
  if (!query) return null;
  const candidates = [
    searchTargetMedia.value,
    ...autoMatchCandidates.value,
    ...mediaResults.value,
  ].filter(Boolean) as MediaItem[];
  return (
    candidates.find((media) => {
      if (normalizeMatchText(media.title) !== query) return false;
      if (
        mediaType &&
        normalizeMediaType(media.media_type || media.type) !== mediaType
      )
        return false;
      const provider = String(media.provider || media.anchor_provider || '');
      return !source || !provider || provider === source;
    }) || null
  );
}

function handleAdvancedSitesTouched() {
  advancedManualSites.value = true;
  siteSelectionTouched.value = true;
  saveAdvancedState();
}

async function handleAdvancedUseDefaultSites(
  scope?: 'movie' | 'profile' | 'tv',
) {
  const profile = advancedSourceProfile();
  if (scope === 'profile' && !profile) return;
  const mediaType =
    scope === 'movie'
      ? 'movie'
      : scope === 'tv'
        ? 'tv'
        : scope
          ? profile
            ? 'movie'
            : undefined
          : advancedForm.value.type || undefined;
  siteSelectionTouched.value = false;
  advancedManualSites.value = false;
  advancedActiveIndexers.value = [];
  await syncSitesFromSubscriptionDefault(
    mediaType,
    scope === 'profile' ? profile : undefined,
    true,
  );
  saveAdvancedState();
}

function handleAdvancedClearScope() {
  advancedActiveIndexers.value = [];
  advancedManualSites.value = true;
  siteSelectionTouched.value = true;
  selectedSites.value = [ALL_SITES_VALUE];
  saveAdvancedState();
}

async function handleAdvancedSearch() {
  const name = advancedForm.value.name.trim();
  if (!name) {
    notification.warning('请输入关键词');
    return;
  }
  const mediaType = advancedForm.value.type;
  const source = advancedForm.value.metadataSource;
  const sourceProfile = advancedSourceProfile();
  setSearchKeyword(name);
  metadataSource.value = source;
  searchtype.value = source;
  saveAdvancedState();
  advancedPanelVisible.value = false;
  siteSelectionDirty.value = false;

  // 手动站点优先（面板或站点行）；否则按媒体类型/插件画像的订阅默认站点收敛，
  // 未配置默认站点时才沿用搜索页当前选择。
  const manualScope = advancedManualSites.value || siteSelectionTouched.value;
  if (manualScope) {
    siteSelectionTouched.value = true;
  } else if (mediaType || sourceProfile) {
    siteSelectionTouched.value = false;
    await applyTypeDefaultSites(
      mediaType || undefined,
      sourceProfile || undefined,
    );
  }

  const anchor = reusableAdvancedAnchor(name, source, mediaType);
  if (anchor) {
    await handleMediaSearch(anchor);
    return;
  }
  await handleSearch({
    mediaType: mediaType || undefined,
    metadataSource: source,
    year: advancedForm.value.year,
  });
}

function activeSearchProfile(item?: any): string {
  return String(
    item?.content_profile ||
      route.query.content_profile ||
      contentProfileKey.value ||
      sourceProfileMap.value[searchtype.value] ||
      '',
  ).trim();
}

function withRoutePoster(item: any) {
  const profile = activeSearchProfile(item);
  const raw = String(route.query.poster || '').trim();
  if (!raw) return { ...item, content_profile: profile };
  const poster = raw.startsWith('/img')
    ? raw
    : `/img?url=${encodeURIComponent(raw)}`;
  const vote = String(route.query.vote || '').trim();
  const year = String(route.query.year || '').trim();
  const base = {
    ...item,
    backdrop: item.backdrop || poster,
    image: item.image || poster,
    poster: item.poster || poster,
    vote: normalizeRating(item.vote) || normalizeRating(vote),
    year: item.year || year,
    content_profile: profile,
    metadata_ref: String(route.query.metadata_ref || ''),
    provider: String(route.query.metadata_source || ''),
  };
  // 核心媒体画像（动漫/剧集/电影）必须保留数字季集分组；
  // 只有插件自定义画像才按单片展示，避免出现无意义的 S01 季分组。
  const CORE_PROFILES = new Set([
    '',
    'anime',
    'default',
    'movie',
    'series',
    'tv',
  ]);
  if (!profile || CORE_PROFILES.has(profile)) return base;
  return {
    ...base,
    facets: { ...base.facets, seasons: [], episodes: [] },
    torrents: (base.torrents || []).map((torrent: TorrentItem) => ({
      ...torrent,
      season_number: null,
      episode_number: null,
      episode_end: null,
      season_label: '',
      episode_label: '',
    })),
    type: 'movie',
    type_key: 'movie',
  };
}

const overviewTitleCache = new Map<string, string>();

/** 插件来源结果没有 POSTER 时，用当前画像 provider 补一张元数据海报 */
async function enrichResultPoster(items: any[]) {
  if (items.length === 0 || items.some((item) => item.poster)) return;
  const profile = activeSearchProfile(items[0]);
  if (!profile || profile === 'default') return;
  const provider = String(
    route.query.metadata_source || metadataSource.value || '',
  ).trim();
  try {
    const res: any = await searchMetadataApi({
      content_profile: profile,
      limit: 1,
      provider: provider || undefined,
      query: keyword.value,
    });
    const hit = (Array.isArray(res) ? res : res?.data || [])[0];
    const poster = String(hit?.poster || '').trim();
    if (!poster) return;
    for (const item of items) {
      item.poster = item.poster || poster;
      item.image = item.image || poster;
      item.backdrop = item.backdrop || poster;
    }
  } catch {
    // 海报补充失败不影响资源列表
  }
}

async function fillResultOverviews(items: any[]) {
  const groups = new Map<
    string,
    { code: string; items: any[]; profile: string }
  >();
  for (const item of items) {
    if (String(item.overview || '').trim()) continue;
    const profile = String(
      item.content_profile || contentProfileKey.value || '',
    );
    if (getContentProfileOverviewFallback(profile) !== 'title') continue;
    const code = String(item.title || '').trim();
    if (!code) continue;
    const key = `${profile}:${code}`;
    const group = groups.get(key) || { code, items: [], profile };
    group.items.push(item);
    groups.set(key, group);
  }
  await Promise.all(
    [...groups.entries()].map(async ([key, group]) => {
      let title = overviewTitleCache.get(key) || '';
      if (!title) {
        try {
          const res: any = await searchMetadataApi({
            content_profile: group.profile,
            limit: 10,
            provider:
              group.items[0]?.provider ||
              getContentProfileDefaultSearchSource(group.profile) ||
              undefined,
            query: group.code,
          });
          const hits = Array.isArray(res) ? res : res?.data || [];
          const code = group.code.toUpperCase();
          const hit =
            hits.find((entry: any) =>
              String(entry?.title || '')
                .trim()
                .toUpperCase()
                .startsWith(code),
            ) ||
            hits.find((entry: any) =>
              String(entry?.title || '')
                .toUpperCase()
                .includes(code),
            );
          title = String(hit?.title || '').trim();
          if (title) overviewTitleCache.set(key, title);
        } catch {
          title = '';
        }
      }
      if (title) {
        for (const item of group.items) item.overview = title;
      }
    }),
  );
}

function resultOverview(item: any): string {
  return String(item.overview || '').trim() || '暂无简介';
}

async function enrichMissingResultYears(items: any[], source: string) {
  if (!source || source === 'content_id') return;
  await Promise.all(
    items
      .filter(
        (item) => !String(item.year || '').trim() && item.anchor_external_id,
      )
      .map(async (item) => {
        try {
          const res: any = await getMediaDetailByRefApi(
            source,
            String(item.anchor_external_id),
            item.type_key || item.type,
            item.content_profile,
            String(item.anchor_external_id),
            item.title,
            item.year,
          );
          const detail = res?.data || res;
          const year = String(detail?.year || '').trim();
          if (year) item.year = year;
        } catch {
          // 详情失败时保留未知年份
        }
      }),
  );
}

async function loadSearchResults(keepLoading = false, token?: number) {
  if (token !== undefined && token !== resultPollToken) return;
  loading.value = true;
  try {
    const res: any = await getSearchResultApi(
      searchSessionId.value || undefined,
    );
    if (token !== undefined && token !== resultPollToken) return;
    const items = Array.isArray(res?.items) ? res.items : [];
    const querySeason = normalizeSeasonKey(String(route.query.season || ''));
    const defaultSeason =
      querySeason ||
      guessSeasonFromKeyword(
        String(keyword.value || route.query.s || '') ||
          String(route.query.s || ''),
      );
    const defaultSeasonNumber = defaultSeason
      ? Number.parseInt(defaultSeason.replace(/\D/g, ''), 10) || 0
      : 0;
    const mappedItems = items
      .map((item: any) => {
        const facets = item.facets || {};
        const selectedSource = metadataSource.value || searchtype.value || '';
        const resolvedProvider =
          item.provider === 'content_id' &&
          selectedSource &&
          selectedSource !== 'content_id'
            ? selectedSource
            : item.provider;
        return {
          title: item.title,
          key: item.key,
          tmdbid: item.tmdbid,
          type: item.type,
          type_key: item.type_key,
          media_type_name: item.media_type_name,
          media_kind: item.media_kind,
          content_profile: item.content_profile,
          metadata_ref: item.metadata_ref,
          provider: resolvedProvider,
          anchor_provider: item.anchor_provider,
          anchor_external_id: item.anchor_external_id,
          identity_id: item.identity_id,
          year: item.year,
          vote: normalizeRating(item.vote),
          poster: item.poster,
          backdrop: item.backdrop,
          image: item.image,
          overview: item.overview,
          fav: item.fav,
          rssid: item.rssid,
          seeds_season: item.seeds_season,
          seeds_episode: item.seeds_episode,
          seeds_end_episode: item.seeds_end_episode,
          facets: {
            sites: facets.sites || [],
            promos: facets.promos || [],
            release_groups: cleanReleaseGroupOptions(
              facets.release_groups || [],
            ),
            resolutions: cleanFilterOptions(facets.resolutions || []),
            videos: facets.videos || [],
            seasons: facets.seasons || [],
            episodes: facets.episodes || [],
          },
          torrents: Array.isArray(item.torrents) ? item.torrents : [],
          activeFilters: {
            // 从“第二季/S02”等搜索词推断默认季，避免第二季页面混入第一季资源。
            season: defaultSeasonNumber ? [defaultSeasonNumber] : [],
            episode: [],
            site: [],
            releasegroup: [],
            free: [],
            video: [],
            resolution: [],
          },
        };
      })
      .map(withRoutePoster);
    if (mappedItems.length > 0) {
      results.value = mappedItems;
      preserveResultsOnEmpty = false;
    } else if (!preserveResultsOnEmpty) {
      results.value = [];
    }
    if (results.value.length > 0) {
      await enrichResultPoster(results.value);
    }
    void enrichMissingResultYears(
      results.value,
      metadataSource.value || searchtype.value || '',
    );
    void fillResultOverviews(results.value);
    // 卡片搜索是按条目搜索：只保留卡片对应年份，避免 studio 搜索带出其他年份
    const targetYear = String(route.query.year || '').trim();
    if (route.query.from === 'subscription' && targetYear) {
      results.value = results.value.filter(
        (item: any) => !item.year || String(item.year) === targetYear,
      );
    }
    if (mappedItems.length > 0 || !preserveResultsOnEmpty) {
      resultCount.value =
        res?.total ||
        results.value.reduce((sum, item) => sum + item.torrents.length, 0);
    }
    if (results.value.length > 0) {
      displayMode.value = 'torrent';
    }
  } finally {
    if (!keepLoading) loading.value = false;
  }
}

const CN_SEASON_NUMBERS: Record<string, string> = {
  一: '1',
  二: '2',
  两: '2',
  三: '3',
  四: '4',
  五: '5',
  六: '6',
  七: '7',
  八: '8',
  九: '9',
  十: '10',
};

function normalizeSeasonKey(value: string): string {
  const raw = String(value || '').trim();
  const num = raw.match(/(\d{1,2})/);
  if (!num) return '';
  return `S${String(Number.parseInt(num[1]!, 10)).padStart(2, '0')}`;
}

function guessSeasonFromKeyword(value: string): string {
  const text = String(value || '');
  const cn = text.match(/第\s*([一二两三四五六七八九十]|\d{1,2})\s*季/);
  if (cn) {
    const raw = cn[1]!;
    const number = CN_SEASON_NUMBERS[raw] || raw;
    return `S${String(Number.parseInt(number, 10)).padStart(2, '0')}`;
  }
  const en = text.match(/(?:\bS|Season\s*)(\d{1,2})\b/i);
  return en ? `S${String(Number.parseInt(en[1]!, 10)).padStart(2, '0')}` : '';
}

async function loadResultsWhenReady() {
  // 搜索尚未写库时保持加载态，不能每轮轮询都闪一次“未找到”。
  const token = ++resultPollToken;
  loading.value = true;
  try {
    for (let i = 0; i < 60; i += 1) {
      if (token !== resultPollToken) return;
      await loadSearchResults(true, token);
      if (token !== resultPollToken) return;
      if (results.value.length > 0 || !keyword.value) return;
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }
  } finally {
    if (token === resultPollToken) loading.value = false;
  }
}

function handleKeydown(e: KeyboardEvent) {
  if (e.key === 'Enter' && !e.isComposing) {
    e.preventDefault();
    handleSearch();
  }
}

// 防止 onMounted 与 watch 对同一次路由跳转重复触发搜索
let lastHandledQueryKey = '';

function routeQueryKey(q: Record<string, any>): string {
  return [
    q.s,
    q.from,
    q.session_id,
    q.tmdbid,
    q.content_profile,
    q.metadata_source,
    q.anchor_provider,
    q.anchor_external_id,
    q.metadata_ref,
  ].join('|');
}

onMounted(() => {
  void loadMetadataProviders();
  loadVisibleSites();
  startSSE();
  const snapshot = readSearchSnapshot();
  const initialS = String(route.query.s || '');
  lastHandledQueryKey = routeQueryKey(route.query);
  // 切页回来：优先恢复上次搜索（结果/进度），不重新发起
  if (!initialS) {
    if (snapshot?.keyword) {
      restoreSearchSnapshot(snapshot);
      return;
    }
    resetSearchLanding();
    return;
  }

  const s = initialS;
  const from = route.query.from as string;
  const sid = route.query.session_id as string;
  if (canRestoreSearchSnapshot(snapshot, s, sid)) {
    restoreSearchSnapshot(snapshot!);
    return;
  }

  resultPollToken += 1;
  stopSearchProgress();

  applyIncomingSource(String(route.query.metadata_source || ''));
  if (sid) searchSessionId.value = sid;

  if (s) {
    setSearchKeyword(s);
    // 探索/详情/订阅已带 session_id → 只连 SSE 等结果，不重复搜索
    if (
      sid &&
      (from === 'discovery' || from === 'detail' || from === 'subscription')
    ) {
      const queryProfile = String(route.query.content_profile || '');
      const defaultFirst = from === 'discovery' || from === 'subscription';
      lastTorrentRequest.value = {
        search_word: s,
        tmdbid: String(route.query.tmdbid || '') || undefined,
        media_type: String(route.query.media_type || '') || undefined,
        anchor_provider: String(route.query.anchor_provider || '') || undefined,
        anchor_external_id:
          String(route.query.anchor_external_id || '') || undefined,
        metadata_ref: String(route.query.metadata_ref || '') || undefined,
        filters: {
          ...buildSiteFilter(defaultFirst),
          ...(queryProfile ? { content_profile: queryProfile } : {}),
        },
      };
      saveSearchSnapshot({ torrentRequest: lastTorrentRequest.value });
      displayMode.value = 'torrent';
      loading.value = true;
      if (sid) sessionStorage.setItem(SEARCH_SESSION_KEY, sid);
      trackSearchProgress(sid, () => {
        sessionStorage.removeItem(SEARCH_SESSION_KEY);
        void loadResultsWhenReady();
      });
    } else if (
      from === 'discovery' ||
      from === 'detail' ||
      from === 'subscription'
    ) {
      const tmdbId = (route.query.tmdbid as string) || '';
      const mediaType = (route.query.media_type as string) || '';
      const defaultFirst = from === 'discovery' || from === 'subscription';
      const startSearch = async () => {
        if (defaultFirst) {
          await syncSitesFromSubscriptionDefault(
            mediaType,
            contentProfileKey.value,
            from === 'subscription',
          );
        }
        return requestTorrentSearch({
          filters: {
            ...buildSiteFilter(defaultFirst),
            ...(contentProfileKey.value
              ? { content_profile: contentProfileKey.value }
              : {}),
            ...(String(route.query.metadata_source || '')
              ? { metadata_source: String(route.query.metadata_source) }
              : {}),
          },
          search_word: s,
          tmdbid: tmdbId,
          media_type: mediaType,
          anchor_provider:
            String(route.query.anchor_provider || '') || undefined,
          anchor_external_id:
            String(route.query.anchor_external_id || '') || undefined,
          metadata_ref: String(route.query.metadata_ref || '') || undefined,
        });
      };
      displayMode.value = 'torrent';
      loading.value = true;
      void startSearch()
        .then((resp: any) => {
          searchSessionId.value = resp?.session_id || '';
          if (searchSessionId.value)
            sessionStorage.setItem(SEARCH_SESSION_KEY, searchSessionId.value);
          trackSearchProgress(resp?.session_id || '', () => {
            sessionStorage.removeItem(SEARCH_SESSION_KEY);
            void loadResultsWhenReady();
          });
        })
        .catch(() => {
          loading.value = false;
          sessionStorage.removeItem(SEARCH_SESSION_KEY);
        });
    } else if (from === 'profile-search') {
      displayMode.value = 'media';
      handleSearch();
    } else if (from === 'global-search' || !from) {
      handleSearch();
    } else {
      displayMode.value = 'torrent';
      results.value = [];
      loading.value = true;
      requestTorrentSearch({ filters: buildSiteFilter(), search_word: s })
        .then((resp: any) => {
          searchSessionId.value = resp?.session_id || '';
          if (searchSessionId.value)
            sessionStorage.setItem(SEARCH_SESSION_KEY, searchSessionId.value);
          trackSearchProgress(resp?.session_id || '', () => {
            sessionStorage.removeItem(SEARCH_SESSION_KEY);
            void loadResultsWhenReady();
          });
        })
        .catch((error: any) => {
          loading.value = false;
          sessionStorage.removeItem(SEARCH_SESSION_KEY);
          notification.error('搜索失败', {
            description: error?.message || '未知错误',
          });
        });
    }
  }
});
// 探索/详情页跳转时组件复用，onMounted 不重跑 → watch 补救
watch(
  () => route.query,
  (q) => {
    const queryKey = routeQueryKey(q);
    if (queryKey === lastHandledQueryKey) return;
    lastHandledQueryKey = queryKey;
    resultPollToken += 1;
    stopSearchProgress();
    const incomingSource = String(q.metadata_source || '').trim();
    if (incomingSource) {
      applyIncomingSource(incomingSource);
    } else if (q.content_profile) {
      metadataSource.value = getContentProfileDefaultSearchSource(
        String(q.content_profile),
      );
    }
    const s = q.s as string;
    const from = q.from as string;
    const sid = String(q.session_id || '');
    const tmdbId = (q.tmdbid as string) || '';
    const mediaType = (q.media_type as string) || '';
    const snapshot = readSearchSnapshot();
    if (!s) {
      if (snapshot?.keyword) {
        restoreSearchSnapshot(snapshot);
        return;
      }
      resetSearchLanding();
      return;
    }
    if (canRestoreSearchSnapshot(snapshot, s, sid)) {
      restoreSearchSnapshot(snapshot!);
      return;
    }
    setSearchKeyword(s);
    if (from === 'discovery' || from === 'detail' || from === 'subscription') {
      displayMode.value = 'torrent';
      loading.value = true;
      const profile = String(q.content_profile || '').trim();
      const defaultFirst = from === 'discovery' || from === 'subscription';
      const startSearch = async () => {
        if (defaultFirst) {
          await syncSitesFromSubscriptionDefault(
            mediaType,
            profile,
            from === 'subscription',
          );
        }
        return requestTorrentSearch({
          filters: {
            ...buildSiteFilter(defaultFirst),
            ...(profile ? { content_profile: profile } : {}),
            ...(String(q.metadata_source || '')
              ? { metadata_source: String(q.metadata_source) }
              : {}),
          },
          search_word: s,
          tmdbid: tmdbId,
          media_type: mediaType,
          anchor_provider: String(q.anchor_provider || '') || undefined,
          anchor_external_id: String(q.anchor_external_id || '') || undefined,
          metadata_ref: String(q.metadata_ref || '') || undefined,
        });
      };
      void startSearch()
        .then((resp: any) => {
          searchSessionId.value = resp?.session_id || '';
          if (searchSessionId.value)
            sessionStorage.setItem(SEARCH_SESSION_KEY, searchSessionId.value);
          trackSearchProgress(resp?.session_id || '', () => {
            sessionStorage.removeItem(SEARCH_SESSION_KEY);
            void loadResultsWhenReady();
          });
        })
        .catch(() => {
          loading.value = false;
          sessionStorage.removeItem(SEARCH_SESSION_KEY);
        });
    }
  },
);
onUnmounted(() => {
  // 只断开 SSE 连接，保留快照用于页面切回时恢复（结果 + 运行中进度）
  if (displayMode.value === 'media') {
    saveSearchSnapshot({ mediaResults: mediaResults.value });
  } else {
    saveSearchSnapshot();
  }
  stopSearchProgress();
  stopSSE();
});

function getMediaTypeLabel(type?: string, profile?: string) {
  if (profile && profile !== 'default') {
    const profileLabel = getContentProfileLabel(profile);
    if (profileLabel && profileLabel !== '未知') return profileLabel;
    if (profile === 'anime') return '动漫';
  }
  const map: Record<string, string> = {
    movie: '电影',
    tv: '电视剧',
    anime: '动漫',
  };
  return (type && map[type]) || '';
}

function getResultTypeKey(item: any) {
  return String(item.type_key || item.type || item.media_type || '');
}

function getResultTypeLabel(item: any) {
  const direct = String(item.media_type_name || '').trim();
  if (direct && direct !== '未知') return direct;
  return getMediaTypeLabel(getResultTypeKey(item), item.content_profile);
}

const IGNORED_FILTER_VALUES = new Set(['', '-', 'N/A', 'UNKNOWN', '未知']);

function cleanFilterOptions(values: unknown): string[] {
  if (!Array.isArray(values)) return [];
  return values
    .map((value) => String(value).trim())
    .filter((value) => !IGNORED_FILTER_VALUES.has(value.toUpperCase()));
}

function cleanReleaseGroupOptions(values: unknown): string[] {
  const groups = cleanFilterOptions(values);
  if (groups.length === 0) return [];
  const valuesList = Array.isArray(values) ? values : [];
  const hasUnknown = valuesList.some(
    (value) => String(value).trim().toUpperCase() === '未知',
  );
  return hasUnknown ? [...groups, '未知'] : groups;
}

function isSeriesResult(item: SearchResultWithFilter) {
  const type = getResultTypeKey(item).toUpperCase();
  return (
    ['ANIME', 'SERIES', 'TV'].includes(type) ||
    item.facets.seasons.length > 0 ||
    item.facets.episodes.length > 0
  );
}

const METADATA_PROVIDER_LABELS: Record<string, string> = {
  bangumi: 'Bangumi',
  douban: '豆瓣',
  tmdb: 'TMDB',
};

function metadataProviderLabel(provider?: string) {
  const key = String(provider || '').trim();
  if (!key) return '';
  if (key === 'content_id') return '插件';
  const registered = metadataProviders.value.find(
    (item) => normalizeProviderOptionKey(item.value) === key.toLowerCase(),
  );
  if (registered?.label) return registered.label;
  return METADATA_PROVIDER_LABELS[key] || key.toUpperCase();
}

function normalizeRating(value: unknown): string {
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric <= 0 || numeric > 10) return '';
  return String(value);
}

function resultSourceLabel(item: SearchResult) {
  const provider =
    item.provider && item.provider !== 'content_id'
      ? item.provider
      : item.anchor_provider;
  return (
    metadataProviderLabel(provider) ||
    itemLinks(item)
      .map((source) => source.label)
      .join(' / ')
  );
}

function mediaSourceLabel(media: MediaItem) {
  if (media.sources && media.sources.length > 0) {
    return media.sources.join(' / ');
  }
  return mediaProviderSource(media);
}

function mediaProviderSource(media: MediaItem) {
  return metadataProviderLabel(media.provider || media.anchor_provider);
}

function mediaTypeFamily(type?: string) {
  if (type === 'movie') return 'movie';
  if (type === 'anime' || type === 'tv') return 'series';
  return 'unknown';
}

function mediaTypeRank(type?: string) {
  if (type === 'anime') return 0;
  if (type === 'tv') return 1;
  if (type === 'movie') return 2;
  return 3;
}

/** 全部来源下同一作品可能命中多个 provider：按标题+年份+类型族合并，优先动漫。 */
function mergeMetadataResults(items: MediaItem[]): MediaItem[] {
  const order: string[] = [];
  const buckets = new Map<string, MediaItem[]>();
  for (const item of items) {
    const titleKey = String(item.title || '')
      .trim()
      .toLowerCase();
    const family = mediaTypeFamily(item.media_type || item.type);
    const key = titleKey ? `${titleKey}|${family}` : `__${order.length}`;
    let list = buckets.get(key);
    if (!list) {
      list = [];
      buckets.set(key, list);
      order.push(key);
    }
    const itemYear = String(item.year || '');
    // 同标题同类型族合并；年份都已知且不同才视为不同作品
    const target = list.find((entry) => {
      const entryYear = String(entry.year || '');
      return !entryYear || !itemYear || entryYear === itemYear;
    });
    if (!target) {
      list.push({ ...item, sources: [...(item.sources || [])] });
      continue;
    }
    const index = list.indexOf(target);
    const currentRank = mediaTypeRank(target.media_type || target.type);
    const itemRank = mediaTypeRank(item.media_type || item.type);
    let keep = target;
    let other = item;
    if (
      itemRank < currentRank ||
      (itemRank === currentRank && (item.score || 0) > (target.score || 0))
    ) {
      keep = item;
      other = target;
    }
    list[index] = {
      ...keep,
      image: keep.image || other.image,
      overview: keep.overview || other.overview,
      poster: keep.poster || other.poster,
      sources: Array.from(
        new Set([
          ...(target.sources || []),
          ...(item.sources || []),
          mediaProviderSource(item),
          mediaProviderSource(target),
        ]),
      ).filter(Boolean),
      year: String(keep.year || other.year || ''),
    };
  }
  return order.flatMap((key) => buckets.get(key) || []);
}

function hasFilters(item: SearchResultWithFilter) {
  const f = item.facets;
  return (
    f.seasons.length > 0 ||
    f.episodes.length > 0 ||
    f.sites.length > 0 ||
    f.release_groups.length > 0 ||
    f.promos.length > 0 ||
    f.videos.length > 0 ||
    f.resolutions.length > 0
  );
}

function handleTorrentDropdown(torrent: TorrentItem, key: string) {
  if (key === 'enclosure') {
    window.open(torrent.enclosure, '_blank');
  } else if (key === 'pageurl') {
    window.open(torrent.pageurl, '_blank');
  }
}

async function copyTorrentLink(torrent: TorrentItem) {
  const link = torrent.enclosure || torrent.pageurl;
  if (!link) {
    notification.warning('暂无可复制的链接');
    return;
  }
  try {
    await navigator.clipboard.writeText(link);
    notification.success('下载链接已复制');
  } catch (error: any) {
    notification.error('复制失败', { description: error?.message || '' });
  }
}

// ---- 过滤逻辑 ----
function toggleFilter(
  item: SearchResultWithFilter,
  category: keyof FilterState,
  value: number | string,
) {
  const idx = results.value.findIndex((r) => r.key === item.key);
  if (idx === -1) return;
  const target = results.value[idx]!;
  const arr = [...target.activeFilters[category]] as Array<number | string>;
  const aIdx = arr.indexOf(value);
  if (aIdx === -1) {
    arr.push(value);
  } else {
    arr.splice(aIdx, 1);
  }
  results.value[idx] = {
    ...target,
    activeFilters: { ...target.activeFilters, [category]: arr },
  } as SearchResultWithFilter;
}

function setSingleFilter(
  item: SearchResultWithFilter,
  category: keyof FilterState,
  event: Event,
) {
  const raw = (event.target as HTMLSelectElement).value;
  const value =
    category === 'season' || category === 'episode'
      ? raw
        ? Number(raw)
        : ''
      : raw;
  const idx = results.value.findIndex((r) => r.key === item.key);
  if (idx === -1) return;
  const target = results.value[idx]!;
  results.value[idx] = {
    ...target,
    activeFilters: {
      ...target.activeFilters,
      [category]: value === '' ? [] : [value],
    },
  } as SearchResultWithFilter;
}

function clearFilterCategory(
  item: SearchResultWithFilter,
  category: keyof FilterState,
) {
  const idx = results.value.findIndex((r) => r.key === item.key);
  if (idx === -1) return;
  const target = results.value[idx]!;
  results.value[idx] = {
    ...target,
    activeFilters: { ...target.activeFilters, [category]: [] },
  };
}

function isFilterActive(
  item: SearchResultWithFilter,
  category: keyof FilterState,
  value: number | string,
) {
  return (item.activeFilters[category] as Array<number | string>).includes(
    value,
  );
}

function torrentMatchesFreeFilter(torrent: TorrentItem, filterValue: string) {
  const parts = filterValue.split(' ');
  if (parts.length !== 2) return false;
  const expectedUp = Number.parseFloat(parts[0]!);
  const expectedDown = Number.parseFloat(parts[1]!);
  return (
    Math.abs(torrent.uploadvalue - expectedUp) < 0.001 &&
    Math.abs(torrent.downloadvalue - expectedDown) < 0.001
  );
}

function torrentMatchesEpisode(torrent: TorrentItem, episode: number): boolean {
  if (torrent.episode_number === null || torrent.episode_number === undefined) {
    return false;
  }
  const end = torrent.episode_end ?? torrent.episode_number;
  return episode >= torrent.episode_number && episode <= end;
}

function filteredTorrents(item: SearchResultWithFilter): TorrentItem[] {
  const af = item.activeFilters;
  return item.torrents.filter((torrent) => {
    if (
      af.season.length > 0 &&
      (torrent.season_number === null ||
        torrent.season_number === undefined ||
        !af.season.includes(torrent.season_number))
    ) {
      return false;
    }
    if (
      af.episode.length > 0 &&
      !af.episode.some((episode) => torrentMatchesEpisode(torrent, episode))
    ) {
      return false;
    }
    if (af.site.length > 0 && !af.site.includes(torrent.site)) return false;
    if (
      af.releasegroup.length > 0 &&
      !af.releasegroup.includes(torrent.releasegroup || '未知')
    ) {
      return false;
    }
    if (
      af.free.length > 0 &&
      !af.free.some((value) => torrentMatchesFreeFilter(torrent, value))
    ) {
      return false;
    }
    if (af.video.length > 0 && !af.video.includes(torrent.video_encode || '')) {
      return false;
    }
    if (
      af.resolution.length > 0 &&
      !af.resolution.includes(torrent.respix || '')
    ) {
      return false;
    }
    return true;
  });
}

function totalTorrentCount(item: SearchResultWithFilter): number {
  return item.torrents.length;
}

function getMediaStatSites(item: SearchResultWithFilter): number {
  return new Set(item.torrents.map((torrent) => torrent.site)).size;
}

function getMediaStatSeasonCount(item: SearchResultWithFilter): number {
  return item.facets.seasons.length;
}

function getMediaStatFree(item: SearchResultWithFilter): number {
  return item.torrents.filter((torrent) => torrent.downloadvalue === 0).length;
}

// 下载模态框
async function openDownloadModal(torrentId: string) {
  downloadTorrentId.value = torrentId;
  downloadModalVisible.value = true;
  downloadModalLoading.value = true;
  selectedDownloadSetting.value = '';
  selectedDownloadDir.value = '';
  downloadDirs.value = [{ label: '自动', value: '' }];
  downloadSettings.value = [];
  try {
    const settingsRes: any = await getDownloadSettingsApi();
    if (settingsRes && Array.isArray(settingsRes)) {
      downloadSettings.value = settingsRes.map((s: any) => ({
        label: s.name || String(s.id),
        value: String(s.id),
      }));
    } else if (settingsRes && typeof settingsRes === 'object') {
      downloadSettings.value = Object.entries(settingsRes).map(
        ([sid, s]: [string, any]) => ({
          label: s.name || sid,
          value: String(s.id || sid),
        }),
      );
    }
    // 默认选中第一项并加载对应目录
    if (downloadSettings.value.length > 0) {
      const first = downloadSettings.value[0]!.value;
      selectedDownloadSetting.value = first;
      await loadDownloadDirs(first);
    }
  } catch {
    downloadSettings.value = [];
  } finally {
    downloadModalLoading.value = false;
  }
}

async function loadDownloadDirs(val: string) {
  downloadDirs.value = [{ label: '自动', value: '' }];
  if (!val) return;
  try {
    const dirsRes: any = await getDownloadDirsApi(val);
    if (dirsRes && Array.isArray(dirsRes) && dirsRes.length > 0) {
      downloadDirs.value = [
        { label: '自动', value: '' },
        ...dirsRes.map((d: string) => ({ label: d, value: d })),
      ];
    }
  } catch {}
}

async function onDownloadSettingChange(val: null | string) {
  selectedDownloadSetting.value = val || '';
  selectedDownloadDir.value = '';
  await loadDownloadDirs(val || '');
}

async function confirmDownload() {
  if (!downloadTorrentId.value) return;
  downloadModalLoading.value = true;
  try {
    await downloadSearchResultApi(
      downloadTorrentId.value,
      selectedDownloadDir.value || undefined,
      selectedDownloadSetting.value || undefined,
    );
    notification.success('下载任务已提交');
    downloadModalVisible.value = false;
  } catch (error: any) {
    notification.error('下载失败', {
      description: error?.message || '未知错误',
    });
  } finally {
    downloadModalLoading.value = false;
  }
}
</script>

<template>
  <div class="resource-search-page" :class="`is-${displayMode}`">
    <header class="search-hero">
      <div class="search-heading">
        <p class="search-kicker">RESOURCE SEARCH</p>
        <h1>资源搜索</h1>
        <p class="search-subtitle">先匹配媒体，再跨索引站聚合检索</p>
      </div>
      <form
        class="search-capsule"
        role="search"
        @submit.prevent="handleSearch()"
      >
        <div class="search-input-wrap">
          <IconifyIcon icon="lucide:search" class="search-input-icon" />
          <NInput
            v-model:value="keyword"
            placeholder="输入电影 / 剧集名称…"
            clearable
            class="search-input"
            aria-label="资源名称"
            @keydown="handleKeydown"
          />
        </div>
        <span class="search-divider" aria-hidden="true"></span>
        <div class="search-select-center">
          <NSelect
            v-if="contentProfileKey && profileSources.length > 0"
            v-model:value="metadataSource"
            :options="profileSources"
            placeholder="数据来源"
            class="search-select source-select"
            aria-label="元数据来源"
          />
          <NSelect
            v-else
            v-model:value="searchtype"
            :options="typeOptions"
            placeholder="数据来源"
            class="search-select source-select"
            aria-label="元数据来源"
            @update:value="handleSourceTypeChange"
          />
        </div>
        <NButton
          attr-type="submit"
          type="primary"
          :loading="loading && displayMode === 'media'"
          class="search-btn"
        >
          <template #icon>
            <IconifyIcon icon="lucide:search" class="size-4" />
          </template>
          搜索
        </NButton>
      </form>
      <div class="site-row" role="group" aria-label="索引站点">
        <span class="site-label">站点</span>
        <button
          type="button"
          class="site-pill"
          :class="{ on: allSitesSelected }"
          @click="selectAllSites"
        >
          全部
        </button>
        <div class="site-scroll" @wheel="handleSiteWheel">
          <button
            v-for="site in siteOptions"
            :key="site.value"
            type="button"
            class="site-pill"
            :class="{ on: isSiteSelected(site.value) }"
            @click="toggleSiteSelection(site.value)"
          >
            {{ site.label }}
          </button>
          <span v-if="siteOptions.length === 0" class="site-empty">
            暂无可用站点
          </span>
        </div>
        <span class="site-spacer"></span>
        <button
          v-if="siteSelectionDirty && displayMode === 'torrent'"
          type="button"
          class="site-apply"
          @click="applySiteSelection"
        >
          应用站点
        </button>
        <button
          type="button"
          class="advanced-trigger"
          :class="{ 'is-open': advancedPanelVisible }"
          :aria-expanded="advancedPanelVisible"
          aria-controls="advanced-search-panel"
          aria-haspopup="true"
          @click="toggleAdvancedPanel"
        >
          <IconifyIcon icon="lucide:sliders-horizontal" class="size-4" />
          高级搜索
          <IconifyIcon
            :icon="
              advancedPanelVisible ? 'lucide:chevron-up' : 'lucide:chevron-down'
            "
            class="size-3"
          />
        </button>
      </div>
    </header>

    <Transition name="advanced-reveal">
      <div v-if="advancedPanelVisible" class="advanced-panel-shell">
        <AdvancedSearchPanel
          v-model:active-indexers="advancedActiveIndexers"
          v-model:keyword="advancedForm.name"
          v-model:media-type="advancedForm.type"
          v-model:metadata-source="advancedForm.metadataSource"
          v-model:selected-sites="selectedSites"
          v-model:year="advancedForm.year"
          :has-default-profile="Boolean(advancedSourceProfile())"
          :indexer-groups="advancedIndexerGroups"
          :search-loading="loading"
          :sites="siteCatalog"
          :sites-loading="siteCatalogLoading"
          :sources="advancedSourceOptions"
          @cancel="closeAdvancedPanel"
          @clear-scope="handleAdvancedClearScope"
          @search="handleAdvancedSearch"
          @sites-touched="handleAdvancedSitesTouched"
          @use-default-sites="handleAdvancedUseDefaultSites"
        />
      </div>
    </Transition>

    <main class="search-stage">
      <!-- 普通搜索：媒体词条结果 -->
      <NSpin v-if="displayMode === 'media'" :show="loading">
        <section v-if="mediaResults.length > 0" class="media-candidates">
          <div class="media-section-heading">
            <h2>选择要搜索的媒体</h2>
            <span>
              「{{ keyword }}」共匹配 {{ mediaResults.length }} 个结果
              <template v-if="mediaResults[0]">
                · 数据来源 {{ mediaSourceLabel(mediaResults[0]) || '多来源' }}
              </template>
            </span>
          </div>
          <div class="media-candidate-grid">
            <SearchMediaCard
              v-for="media in mediaResults"
              :key="mediaIdentityKey(media)"
              :media="media"
              :detail-link="mediaDetailLink(media)"
              :source-label="mediaSourceLabel(media)"
              @search="handleMediaSearch"
            />
          </div>
        </section>
        <NEmpty
          v-if="!loading && mediaResults.length === 0 && keyword"
          description="未找到相关媒体"
        />
      </NSpin>

      <!-- 初始加载中 -->
      <div
        v-else-if="loading && displayMode === 'empty'"
        class="flex items-center justify-center py-24"
      >
        <NSpin :show="true"><span></span></NSpin>
      </div>

      <!-- 种子搜索：进度 + 结果 -->
      <template v-else-if="displayMode === 'torrent'">
        <SearchProgressCard
          v-if="loading && searchProgressPct < 100"
          :target="searchProgressTarget"
          :keyword="keyword"
          :percentage="searchProgressPct"
          :status-text="searchProgressText"
          :sites="searchProgressSites"
          :total-sites="searchSiteTotal"
          :fallback-poster="routePosterForCurrentSearch"
          :content-profile="contentProfileKey"
          :match-label="searchMatchLabel"
          :match-mode="autoMatchInfo?.mode || 'matched'"
        />

        <!-- 搜索结果 -->
        <div>
          <div v-if="results.length > 0" class="result-list">
            <article
              v-for="item in results"
              :key="item.key"
              class="result-card"
            >
              <SearchResultInfo
                :item="item"
                :primary-link="itemLink(item)"
                :links="itemLinks(item)"
                :type-label="getResultTypeLabel(item)"
                :source-label="resultSourceLabel(item)"
                :overview="resultOverview(item)"
                :torrent-count="totalTorrentCount(item)"
                :site-count="getMediaStatSites(item)"
                :free-count="getMediaStatFree(item)"
                :season-count="getMediaStatSeasonCount(item)"
                :can-subscribe="
                  Boolean(
                    (item.tmdbid && item.tmdbid !== '0') ||
                    (item.content_profile &&
                      item.content_profile !== 'default'),
                  )
                "
                @detail="openResultDetail(item)"
                @subscribe="
                  item.content_profile && item.content_profile !== 'default'
                    ? handleResultSubscribe(item)
                    : handleSubscribe(item, $event)
                "
              />

              <!-- 右栏：筛选 + 资源表 -->
              <section class="result-right">
                <div class="result-list-head">
                  <button
                    v-if="
                      autoMatchInfo?.mode === 'matched' ||
                      autoMatchCandidates.length > 0
                    "
                    type="button"
                    class="back-to-candidates"
                    @click="backToCandidates"
                  >
                    <IconifyIcon icon="lucide:arrow-left" class="size-3.5" />
                    重新选择媒体
                  </button>
                  <span class="result-list-count">
                    共 <strong>{{ totalTorrentCount(item) }}</strong> 条记录
                  </span>
                </div>
                <div
                  v-if="hasFilters(item)"
                  class="result-filter-bar design-filter-bar"
                >
                  <div v-if="item.facets.sites.length > 0" class="filter-row">
                    <span class="filter-label">站点</span>
                    <button
                      type="button"
                      class="filter-pill"
                      :class="{ on: item.activeFilters.site.length === 0 }"
                      @click="clearFilterCategory(item, 'site')"
                    >
                      全部
                    </button>
                    <button
                      v-for="site in item.facets.sites"
                      :key="site"
                      type="button"
                      class="filter-pill"
                      :class="{ on: isFilterActive(item, 'site', site) }"
                      @click="toggleFilter(item, 'site', site)"
                    >
                      {{ site }}
                    </button>
                  </div>
                  <div v-if="item.facets.promos.length > 0" class="filter-row">
                    <span class="filter-label">促销</span>
                    <button
                      type="button"
                      class="filter-pill"
                      :class="{ on: item.activeFilters.free.length === 0 }"
                      @click="clearFilterCategory(item, 'free')"
                    >
                      全部
                    </button>
                    <button
                      v-for="promo in item.facets.promos"
                      :key="promo.value"
                      type="button"
                      class="filter-pill"
                      :class="{
                        on: isFilterActive(item, 'free', promo.value),
                      }"
                      @click="toggleFilter(item, 'free', promo.value)"
                    >
                      {{ promo.name }}
                    </button>
                  </div>
                  <div
                    v-if="item.facets.resolutions.length > 0"
                    class="filter-row"
                  >
                    <span class="filter-label">分辨率</span>
                    <button
                      type="button"
                      class="filter-pill"
                      :class="{
                        on: item.activeFilters.resolution.length === 0,
                      }"
                      @click="clearFilterCategory(item, 'resolution')"
                    >
                      全部
                    </button>
                    <button
                      v-for="resolution in item.facets.resolutions"
                      :key="resolution"
                      type="button"
                      class="filter-pill"
                      :class="{
                        on: isFilterActive(item, 'resolution', resolution),
                      }"
                      @click="toggleFilter(item, 'resolution', resolution)"
                    >
                      {{ resolution }}
                    </button>
                  </div>
                  <div
                    v-if="item.facets.release_groups.length > 0"
                    class="filter-row"
                  >
                    <span class="filter-label">压制组</span>
                    <button
                      type="button"
                      class="filter-pill"
                      :class="{
                        on: item.activeFilters.releasegroup.length === 0,
                      }"
                      @click="clearFilterCategory(item, 'releasegroup')"
                    >
                      全部
                    </button>
                    <button
                      v-for="group in item.facets.release_groups"
                      :key="group"
                      type="button"
                      class="filter-pill"
                      :class="{
                        on: isFilterActive(item, 'releasegroup', group),
                      }"
                      @click="toggleFilter(item, 'releasegroup', group)"
                    >
                      {{ group === '未知' ? '无压制组' : group }}
                    </button>
                  </div>
                  <template v-if="isSeriesResult(item)">
                    <div
                      v-if="item.facets.seasons.length > 0"
                      class="filter-row"
                    >
                      <span class="filter-label">季</span>
                      <template v-if="item.facets.seasons.length > 12">
                        <select
                          class="filter-select"
                          :value="item.activeFilters.season[0] ?? ''"
                          aria-label="季"
                          @change="setSingleFilter(item, 'season', $event)"
                        >
                          <option value="">全部</option>
                          <option
                            v-for="season in item.facets.seasons"
                            :key="season.number"
                            :value="season.number"
                          >
                            {{ season.label }}
                          </option>
                        </select>
                      </template>
                      <template v-else>
                        <button
                          type="button"
                          class="filter-pill"
                          :class="{
                            on: item.activeFilters.season.length === 0,
                          }"
                          @click="clearFilterCategory(item, 'season')"
                        >
                          全部
                        </button>
                        <button
                          v-for="season in item.facets.seasons"
                          :key="season.number"
                          type="button"
                          class="filter-pill"
                          :class="{
                            on: isFilterActive(item, 'season', season.number),
                          }"
                          @click="toggleFilter(item, 'season', season.number)"
                        >
                          {{ season.label }}
                        </button>
                      </template>
                    </div>
                    <div
                      v-if="item.facets.episodes.length > 0"
                      class="filter-row"
                    >
                      <span class="filter-label">集</span>
                      <template v-if="item.facets.episodes.length > 24">
                        <select
                          class="filter-select"
                          :value="item.activeFilters.episode[0] ?? ''"
                          aria-label="集"
                          @change="setSingleFilter(item, 'episode', $event)"
                        >
                          <option value="">全部</option>
                          <option
                            v-for="episode in item.facets.episodes"
                            :key="episode.number"
                            :value="episode.number"
                          >
                            {{ episode.label }}
                          </option>
                        </select>
                      </template>
                      <template v-else>
                        <button
                          type="button"
                          class="filter-pill"
                          :class="{
                            on: item.activeFilters.episode.length === 0,
                          }"
                          @click="clearFilterCategory(item, 'episode')"
                        >
                          全部
                        </button>
                        <button
                          v-for="episode in item.facets.episodes"
                          :key="episode.number"
                          type="button"
                          class="filter-pill"
                          :class="{
                            on: isFilterActive(item, 'episode', episode.number),
                          }"
                          @click="toggleFilter(item, 'episode', episode.number)"
                        >
                          {{ episode.label }}
                        </button>
                      </template>
                    </div>
                  </template>
                </div>
                <SearchTorrentTable
                  :item="item"
                  :torrents="filteredTorrents(item)"
                  :site-display-names="siteDisplayNames"
                  :season-collapsed="seasonCollapsed"
                  @toggle-season="toggleSeasonCollapse"
                  @download="openDownloadModal"
                  @open="handleTorrentDropdown"
                  @copy="copyTorrentLink"
                />
              </section>
            </article>
          </div>

          <div
            v-else-if="loading === false && keyword && emptyResultMedia"
            class="empty-result"
          >
            <div class="empty-result-icon">
              <IconifyIcon icon="lucide:search-x" class="size-5" />
            </div>
            <div class="empty-result-copy">
              <strong>暂时没有搜索到资源</strong>
              <p>可以先订阅该媒体，后续有资源时自动匹配下载。</p>
            </div>
            <div class="empty-result-actions">
              <button
                v-if="emptySubscribeItem"
                type="button"
                class="empty-subscribe-button"
                @click="subscribeEmptyResult"
              >
                <IconifyIcon icon="lucide:heart" class="size-4" />
                {{ emptySubscribeItem.fav === '1' ? '已订阅' : '订阅该媒体' }}
              </button>
              <button
                v-if="
                  autoMatchInfo?.mode === 'matched' ||
                  autoMatchCandidates.length > 0
                "
                type="button"
                class="empty-back-button"
                @click="backToCandidates"
              >
                <IconifyIcon icon="lucide:arrow-left" class="size-4" />
                重新选择媒体
              </button>
            </div>
          </div>
          <NEmpty
            v-else-if="loading === false && keyword"
            description="未找到相关媒体"
          />
          <EmptyState
            v-else-if="!loading"
            title="开始搜索"
            subtitle="请输入关键词开始搜索电影或剧集"
          />
        </div>
      </template>
    </main>

    <!-- 下载模态框 -->
    <NModal
      v-model:show="downloadModalVisible"
      title="添加下载"
      preset="card"
      style="width: 420px"
      :bordered="false"
      size="huge"
    >
      <NSpin :show="downloadModalLoading">
        <div class="space-y-4">
          <div>
            <div
              style="
                margin-bottom: 0.25rem;
                font-size: 0.875rem;
                color: hsl(var(--muted-foreground));
              "
            >
              下载设置
            </div>
            <NSelect
              v-model:value="selectedDownloadSetting"
              :options="downloadSettings"
              placeholder="站点设置"
              @update:value="onDownloadSettingChange"
            />
          </div>
          <div>
            <div
              style="
                margin-bottom: 0.25rem;
                font-size: 0.875rem;
                color: hsl(var(--muted-foreground));
              "
            >
              保存目录
            </div>
            <NSelect
              v-model:value="selectedDownloadDir"
              :options="downloadDirs"
              placeholder="自动"
            />
          </div>
        </div>
      </NSpin>
      <template #footer>
        <div class="flex justify-end gap-3">
          <NButton @click="downloadModalVisible = false">取消</NButton>
          <NButton
            type="primary"
            :loading="downloadModalLoading"
            @click="confirmDownload"
          >
            下载
          </NButton>
        </div>
      </template>
    </NModal>

    <SubscribeConfirmModal
      v-model:show="subscribeConfirmShow"
      :item="subscribeConfirmItem"
      @confirm="handleConfirmSubscribe"
      @edit="handleEditSubscribe"
    />
    <SubscribeEditModal
      v-model:show="subscribeEditShow"
      :item="subscribeEditItem"
      @confirm="handleConfirmEdit"
    />
  </div>
</template>

<style scoped>
.result-list {
  display: flex;
  flex-direction: column;
  gap: 28px;
}

.result-card {
  display: grid;
  grid-template-columns: 280px minmax(0, 1fr);
  gap: 22px;
  align-items: start;
}

html.theme-glass .result-card.result-card {
  background: transparent;
  border: 0;
  border-radius: 0;
  box-shadow: none;
  backdrop-filter: none;
}

.result-right {
  min-width: 0;
}

.result-list-head {
  display: flex;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
  min-height: 30px;
  margin-bottom: 12px;
}

.back-to-candidates {
  display: inline-flex;
  gap: 5px;
  align-items: center;
  padding: 5px 0;
  font-size: 13px;
  color: hsl(var(--muted-foreground));
  cursor: pointer;
  background: none;
  border: 0;
}

.back-to-candidates:hover {
  color: hsl(var(--primary));
}

.back-to-candidates:focus-visible {
  outline: 2px solid hsl(var(--primary));
  outline-offset: 2px;
}

.result-list-count {
  margin-left: auto;
  font-size: 13px;
  color: hsl(var(--muted-foreground));
}

.result-list-count strong {
  font-variant-numeric: tabular-nums;
  color: hsl(var(--primary));
}

.result-filter-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  margin-bottom: 14px;
}

.design-filter-bar {
  flex-direction: column;
  gap: 10px;
  align-items: stretch;
}

.filter-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

.filter-label {
  flex: none;
  width: 3.5rem;
  font-size: 13px;
  color: hsl(var(--muted-foreground));
  white-space: nowrap;
}

.filter-pill {
  min-height: 32px;
  padding: 5px 16px;
  font-family: inherit;
  font-size: 13px;
  color: hsl(var(--muted-foreground));
  white-space: nowrap;
  cursor: pointer;
  background: transparent;
  border: 1px solid hsl(var(--border));
  border-radius: 999px;
  transition:
    color 0.18s ease,
    border-color 0.18s ease,
    background-color 0.18s ease;
}

.filter-pill:hover {
  color: hsl(var(--foreground));
  border-color: hsl(var(--muted-foreground) / 45%);
}

.filter-pill.on {
  font-weight: 600;
  color: hsl(var(--primary));
  background: hsl(var(--primary) / 12%);
  border-color: hsl(var(--primary) / 48%);
}

.filter-pill:focus-visible {
  outline: 2px solid hsl(var(--primary));
  outline-offset: 2px;
}

.filter-select {
  min-width: 110px;
  height: 32px;
  padding: 0 32px 0 12px;
  font-family: inherit;
  font-size: 13px;
  color: hsl(var(--foreground));
  cursor: pointer;
  background-color: transparent;
  border: 1px solid hsl(var(--border));
  border-radius: 999px;
}

.filter-select:focus-visible {
  outline: 2px solid hsl(var(--primary));
  outline-offset: 2px;
}

.filter-fd {
  position: relative;
}

.filter-fd-btn,
.filter-toggle {
  display: inline-flex;
  gap: 6px;
  align-items: center;
  min-height: 30px;
  padding: 5px 12px;
  font-family: inherit;
  font-size: 12px;
  font-weight: 500;
  color: hsl(var(--muted-foreground));
  cursor: pointer;
  background: hsl(var(--card) / 45%);
  border: 1px solid hsl(var(--border));
  border-radius: 999px;
  transition:
    color 0.18s ease,
    border-color 0.18s ease,
    background-color 0.18s ease;
}

.filter-fd-btn:hover,
.filter-toggle:hover {
  color: hsl(var(--foreground));
  border-color: hsl(var(--muted-foreground) / 40%);
}

.filter-fd-btn.has,
.filter-toggle.on {
  font-weight: 600;
  color: hsl(var(--primary));
  background: hsl(var(--primary) / 12%);
  border-color: hsl(var(--primary) / 50%);
}

.filter-fd-btn:focus-visible,
.filter-toggle:focus-visible,
.filter-reset:focus-visible {
  outline: 2px solid hsl(var(--primary));
  outline-offset: 2px;
}

.ffd-label {
  color: hsl(var(--muted-foreground));
}

.ffd-val {
  max-width: 160px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ffd-arr {
  width: 12px;
  height: 12px;
  transition: transform 0.2s ease;
}

.filter-fd.open .ffd-arr {
  transform: rotate(180deg);
}

.ffd-drop {
  position: absolute;
  top: calc(100% + 8px);
  left: 0;
  z-index: 20;
  display: none;
  min-width: 136px;
  max-height: 280px;
  padding: 6px;
  overflow-y: auto;
  background: hsl(var(--card));
  border: 1px solid hsl(var(--border));
  border-radius: 12px;
  box-shadow: 0 16px 36px hsl(var(--background-deep) / 35%);
}

html.theme-glass .ffd-drop {
  background: hsl(var(--glass-surface) / var(--glass-popup-opacity));
  backdrop-filter: blur(24px);
}

.filter-fd.open .ffd-drop {
  display: grid;
  gap: 2px;
}

.ffd-drop button {
  width: 100%;
  padding: 8px 10px;
  font-family: inherit;
  font-size: 12px;
  color: hsl(var(--muted-foreground));
  text-align: left;
  cursor: pointer;
  background: none;
  border: 0;
  border-radius: 7px;
}

.ffd-drop button:hover {
  color: hsl(var(--foreground));
  background: hsl(var(--accent));
}

.ffd-drop button.sel {
  font-weight: 600;
  color: hsl(var(--primary));
  background: hsl(var(--primary) / 10%);
}

.filter-reset {
  padding: 5px 4px;
  margin-left: auto;
  font-family: inherit;
  font-size: 12px;
  color: hsl(var(--muted-foreground));
  cursor: pointer;
  background: none;
  border: 0;
}

.filter-reset:hover {
  color: hsl(var(--destructive));
}

@media (max-width: 900px) {
  .result-card {
    grid-template-columns: minmax(0, 1fr);
  }
}

.resource-search-page {
  width: 100%;
  max-width: 1280px;
  padding: 32px 24px 64px;
  margin: 0 auto;
}

.search-hero {
  width: 100%;
  max-width: 860px;
  margin: 0 auto;
}

.search-heading {
  text-align: center;
}

.search-kicker {
  margin-bottom: 14px;
  font-size: 12px;
  font-weight: 600;
  color: hsl(var(--primary));
  letter-spacing: 0.28em;
}

.search-heading h1 {
  font-size: clamp(30px, 4.4vw, 48px);
  font-weight: 700;
  line-height: 1.15;
  color: hsl(var(--foreground));
  letter-spacing: -0.03em;
}

.search-subtitle {
  margin-top: 10px;
  margin-bottom: 30px;
  font-size: 15px;
  color: hsl(var(--muted-foreground));
}

.resource-search-page:not(.is-empty) .search-kicker {
  display: none;
}

.resource-search-page:not(.is-empty) .search-heading h1 {
  font-size: 24px;
  letter-spacing: -0.01em;
}

.resource-search-page:not(.is-empty) .search-subtitle {
  margin-top: 6px;
  margin-bottom: 20px;
  font-size: 13px;
}

.search-capsule {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto auto;
  align-items: stretch;
  width: 100%;
  background: hsl(var(--card));
  border: 1px solid hsl(var(--border) / 75%);
  border-radius: 999px;
  box-shadow: 0 10px 28px -24px hsl(var(--background-deep) / 32%);
  transition:
    border-color 0.25s ease,
    box-shadow 0.25s ease;
}

html.theme-glass .search-capsule {
  background:
    linear-gradient(hsl(var(--primary) / 6%), transparent 72%),
    hsl(var(--glass-surface) / var(--glass-card-opacity));
  border-color: hsl(
    var(--glass-card-border) / var(--glass-card-border-opacity)
  );
  box-shadow: 0 24px 64px hsl(var(--background-deep) / 30%);
  backdrop-filter: blur(28px) saturate(130%);
}

.search-capsule:focus-within {
  border-color: hsl(var(--primary) / 55%);
  box-shadow:
    0 24px 64px hsl(var(--background-deep) / 30%),
    0 0 0 4px hsl(var(--primary) / 12%);
}

.search-input-wrap {
  display: flex;
  grid-column: 1;
  gap: 10px;
  align-items: center;
  min-width: 0;
  padding-left: 20px;
}

.search-input-icon {
  flex: none;
  width: 18px;
  height: 18px;
  color: hsl(var(--muted-foreground));
  transition: color 0.2s ease;
}

.search-capsule:focus-within .search-input-icon {
  color: hsl(var(--primary));
}

.search-input {
  flex: 1;
  min-width: 0;
}

.search-input.n-input {
  --n-color: transparent !important;
  --n-color-focus: transparent !important;
  --n-border: 0 !important;
  --n-border-hover: 0 !important;
  --n-border-focus: 0 !important;
  --n-box-shadow-focus: none !important;

  background: transparent !important;
  border: 0 !important;
  border-radius: 0 !important;
  box-shadow: none !important;
  backdrop-filter: none !important;
}

.search-input :deep(.n-input__border),
.search-input :deep(.n-input__state-border) {
  display: none !important;
}

.search-input :deep(.n-input-wrapper) {
  padding-right: 8px;
  padding-left: 0;
  background: transparent !important;
  border: 0 !important;
  box-shadow: none !important;
  backdrop-filter: none !important;
}

.search-input :deep(.n-input__input-el) {
  height: 56px;
  font-size: 15px;
  background: transparent !important;
  box-shadow: none !important;
}

.search-divider {
  display: none;
}

.search-select-center {
  position: relative;
  display: flex;
  grid-column: 2;
  align-items: stretch;
  justify-content: center;
  min-width: 0;
  background: transparent !important;
  border: 0 !important;
  box-shadow: none !important;
  backdrop-filter: none !important;
}

.search-select-center::before {
  position: absolute;
  top: 50%;
  left: 0;
  width: 1px;
  height: 30px;
  pointer-events: none;
  content: '';
  background: hsl(var(--muted-foreground) / 28%);
  border-radius: 1px;
  transform: translateY(-50%);
}

.search-select {
  flex: none;
  width: 132px;
}

.search-select.n-select {
  --n-color: transparent !important;

  display: flex;
  align-items: center;
  background: transparent !important;
  border: 0 !important;
  border-radius: 0 !important;
  box-shadow: none !important;
  backdrop-filter: none !important;
}

.source-select {
  height: 100%;
}

.search-select :deep(.n-base-selection-label) {
  display: flex !important;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  text-align: center;
}

.search-select :deep(.n-base-selection-input),
.search-select :deep(.n-base-selection-placeholder) {
  display: flex;
  flex: 0 1 auto;
  align-items: center;
  justify-content: center;
  width: auto;
  min-width: 0;
  padding: 0;
  text-align: center;
}

.search-select :deep(.n-base-selection-input__content),
.search-select :deep(.n-base-selection-placeholder__inner) {
  flex: none;
  text-align: center;
  white-space: nowrap;
}

.search-select :deep(.n-base-suffix) {
  position: static;
  display: flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  margin-left: 7px;
  transform: none;
}

.search-select :deep(.n-base-selection) {
  --n-height: 56px !important;
  --n-color: transparent !important;
  --n-color-active: transparent !important;
  --n-color-hover: transparent !important;
  --n-border: none;
  --n-border-hover: none;
  --n-border-active: none;
  --n-border-focus: none;
  --n-box-shadow-active: none;
  --n-box-shadow-focus: none;

  height: 100%;
  min-height: 56px !important;
  background: transparent !important;
  border: 0 !important;
  border-radius: 0 !important;
  box-shadow: none !important;
  backdrop-filter: none !important;
}

html.theme-glass .search-capsule .search-input.n-input,
html.theme-glass .search-capsule .search-select :deep(.n-base-selection),
html.theme-glass .search-capsule .search-select :deep(.n-tag) {
  background: transparent !important;
  border-color: transparent !important;
  box-shadow: none !important;
  backdrop-filter: none !important;
}

.search-select :deep(.n-base-selection__border),
.search-select :deep(.n-base-selection__state-border) {
  display: none !important;
}

.search-select :deep(.n-tag) {
  --n-color: transparent !important;
  --n-color-hover: transparent !important;
  --n-text-color: hsl(var(--primary)) !important;
  --n-text-color-hover: hsl(var(--primary)) !important;
  --n-border: 0 !important;
  --n-border-hover: 0 !important;

  color: hsl(var(--primary));
  background: transparent !important;
  border: 0 !important;
  box-shadow: none !important;
  backdrop-filter: none !important;
}

.search-select :deep(.n-tag .n-tag__border),
.search-select :deep(.n-tag .n-tag__content) {
  background: transparent !important;
  border: 0 !important;
}

.search-select :deep(.n-base-selection-label),
.search-select :deep(.n-base-selection-tags) {
  background: transparent !important;
  border: 0 !important;
  box-shadow: none !important;
  backdrop-filter: none !important;
}

.search-select :deep(.n-base-selection-tags) {
  padding-right: 0;
  padding-left: 0;
}

.search-btn {
  grid-column: 3;
  gap: 6px;
  justify-self: end;
  height: 46px;
  padding: 0 26px;
  margin: 6px;
  font-weight: 600;
  border-radius: 999px;
}

.site-row {
  display: flex;
  flex-wrap: nowrap;
  gap: 8px;
  align-items: center;
  width: 100%;
  min-height: 35px;
  margin-top: 16px;
}

.site-label {
  flex: none;
  margin-right: 2px;
  font-size: 12px;
  color: hsl(var(--muted-foreground));
  white-space: nowrap;
}

.site-pill {
  flex: none;
  padding: 5px 13px;
  font-family: inherit;
  font-size: 12.5px;
  color: hsl(var(--muted-foreground));
  white-space: nowrap;
  cursor: pointer;
  background: transparent;
  border: 1px solid hsl(var(--border) / 70%);
  border-radius: 999px;
  transition:
    color 0.16s ease,
    border-color 0.16s ease,
    background-color 0.16s ease;
}

.site-pill:hover {
  color: hsl(var(--foreground));
  border-color: hsl(var(--muted-foreground) / 45%);
}

.site-pill.on {
  font-weight: 600;
  color: hsl(var(--primary));
  background: hsl(var(--primary) / 14%);
  border-color: hsl(var(--primary) / 50%);
}

.site-pill:focus-visible,
.advanced-trigger:focus-visible {
  outline: 2px solid hsl(var(--primary));
  outline-offset: 2px;
}

.site-scroll {
  display: flex;
  flex: 0 1 auto;
  gap: 8px;
  align-items: center;
  min-width: 0;
  padding: 2px;
  overflow-x: auto;
  scrollbar-width: none;
}

.site-scroll::-webkit-scrollbar {
  display: none;
}

.site-empty {
  font-size: 12px;
  color: hsl(var(--muted-foreground));
  white-space: nowrap;
}

.site-spacer {
  flex: 1;
}

.site-apply {
  flex: none;
  padding: 5px 12px;
  font-family: inherit;
  font-size: 12px;
  color: hsl(var(--primary));
  white-space: nowrap;
  cursor: pointer;
  background: hsl(var(--primary) / 12%);
  border: 1px solid hsl(var(--primary) / 35%);
  border-radius: 999px;
}

.site-apply:hover {
  background: hsl(var(--primary) / 18%);
}

.advanced-trigger {
  display: inline-flex;
  flex: none;
  gap: 7px;
  align-items: center;
  padding: 7px 4px;
  font-size: 13px;
  color: hsl(var(--muted-foreground));
  white-space: nowrap;
  cursor: pointer;
  background: none;
  border: 0;
  border-radius: 8px;
}

.advanced-trigger:hover,
.advanced-trigger.is-open {
  color: hsl(var(--primary));
}

.advanced-trigger.is-open {
  background: hsl(var(--primary) / 9%);
}

.advanced-panel-shell {
  width: 100%;
  max-width: 980px;
  margin: 14px auto 0;
}

.advanced-reveal-enter-active,
.advanced-reveal-leave-active {
  overflow: hidden;
  transition:
    opacity 0.22s ease,
    transform 0.22s cubic-bezier(0.16, 1, 0.3, 1);
}

.advanced-reveal-enter-from,
.advanced-reveal-leave-to {
  opacity: 0;
  transform: translateY(-8px);
}

.empty-result {
  display: flex;
  flex-direction: column;
  gap: 12px;
  align-items: center;
  max-width: 520px;
  padding: 30px 24px;
  margin: 28px auto;
  text-align: center;
  background: hsl(var(--card) / 65%);
  border: 1px dashed hsl(var(--border));
  border-radius: 16px;
}

.empty-result-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 48px;
  height: 48px;
  color: hsl(var(--primary));
  background: hsl(var(--primary) / 10%);
  border: 1px solid hsl(var(--primary) / 20%);
  border-radius: 50%;
}

.empty-result-copy strong {
  display: block;
  font-size: 16px;
  font-weight: 600;
  color: hsl(var(--foreground));
}

.empty-result-copy p {
  max-width: 360px;
  margin: 6px auto 0;
  font-size: 13px;
  line-height: 1.7;
  color: hsl(var(--muted-foreground));
}

.empty-result-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  justify-content: center;
  margin-top: 4px;
}

.empty-subscribe-button {
  display: inline-flex;
  gap: 7px;
  align-items: center;
  padding: 8px 18px;
  font-family: inherit;
  font-size: 13px;
  font-weight: 600;
  color: hsl(var(--primary-foreground));
  cursor: pointer;
  background: hsl(var(--primary));
  border: 1px solid hsl(var(--primary));
  border-radius: 999px;
  transition:
    background-color 0.16s ease,
    border-color 0.16s ease;
}

.empty-subscribe-button:hover {
  background: hsl(var(--primary) / 88%);
  border-color: hsl(var(--primary) / 88%);
}

.empty-back-button {
  display: inline-flex;
  gap: 6px;
  align-items: center;
  padding: 8px 14px;
  font-family: inherit;
  font-size: 13px;
  color: hsl(var(--muted-foreground));
  cursor: pointer;
  background: transparent;
  border: 1px solid hsl(var(--border) / 75%);
  border-radius: 999px;
  transition:
    color 0.16s ease,
    background-color 0.16s ease;
}

.empty-back-button:hover {
  color: hsl(var(--foreground));
  background: hsl(var(--accent));
}

.empty-subscribe-button:focus-visible,
.empty-back-button:focus-visible {
  outline: 2px solid hsl(var(--primary));
  outline-offset: 2px;
}

.search-stage {
  width: 100%;
  margin-top: 30px;
  animation: search-stage-in 0.4s cubic-bezier(0.16, 1, 0.3, 1);
}

@keyframes search-stage-in {
  from {
    opacity: 0;
    transform: translateY(12px);
  }

  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.media-section-heading {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 12px;
  align-items: baseline;
  margin-bottom: 18px;
}

.media-section-heading h2 {
  font-size: 17px;
  font-weight: 600;
  color: hsl(var(--foreground));
  white-space: nowrap;
}

.media-section-heading span {
  font-size: 13px;
  color: hsl(var(--muted-foreground));
}

.media-candidate-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, 216px);
  gap: 18px;
  justify-content: start;
}

@media (max-width: 900px) {
  .resource-search-page {
    padding-top: 24px;
  }

  .search-capsule {
    max-width: 760px;
    margin: 0 auto;
  }
}

@media (max-width: 640px) {
  .resource-search-page {
    padding: 20px 14px 48px;
  }

  .search-heading h1 {
    font-size: 30px;
  }

  .search-subtitle {
    margin-bottom: 22px;
    font-size: 13px;
  }

  .resource-search-page:not(.is-empty) .search-heading h1 {
    font-size: 22px;
  }

  .search-capsule {
    grid-template-columns: minmax(0, 1fr);
    gap: 0;
    padding: 6px;
    border-radius: 26px;
  }

  .search-input-wrap {
    grid-row: 1;
    grid-column: 1;
    width: 100%;
    min-width: 0;
    padding-left: 12px;
  }

  .search-input :deep(.n-input__input-el) {
    height: 48px;
  }

  .search-divider {
    display: none;
  }

  .search-select-center {
    grid-row: 2;
    grid-column: 1;
    width: 100%;
    height: 46px;
    border-left: 0 !important;
  }

  .search-select-center::before {
    content: none;
  }

  .search-select {
    flex: 1 1 100%;
    width: 100%;
    min-width: 0;
    height: 46px;
  }

  .search-select :deep(.n-base-selection) {
    --n-height: 46px !important;

    min-height: 46px !important;
  }

  .search-btn {
    grid-row: 3;
    grid-column: 1;
    justify-content: center;
    justify-self: stretch;
    width: 100%;
    height: 44px;
    margin: 4px 0 0;
  }

  .site-row {
    gap: 6px;
    margin-top: 14px;
  }

  .site-scroll {
    flex: 1 1 auto;
  }

  .site-pill {
    padding: 4px 11px;
    font-size: 12px;
  }

  .site-spacer {
    display: none;
  }

  .advanced-trigger {
    padding: 7px 2px;
    font-size: 12px;
  }

  .advanced-panel-shell {
    margin-top: 12px;
  }

  .search-stage {
    margin-top: 22px;
  }

  .media-section-heading {
    flex-direction: column;
    align-items: flex-start;
  }

  .media-candidate-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }

  .result-list-head {
    flex-wrap: wrap;
  }

  .ffd-val {
    max-width: 112px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .search-stage {
    animation: none;
  }

  .search-capsule,
  .search-input-icon,
  .filter-fd-btn,
  .filter-toggle,
  .ffd-arr,
  .advanced-reveal-enter-active,
  .advanced-reveal-leave-active {
    transition: none;
  }
}
</style>

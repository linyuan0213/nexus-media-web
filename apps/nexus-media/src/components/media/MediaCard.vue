<script setup lang="ts">
import type { SubscribeConfirmItem } from '#/components/subscribe/SubscribeConfirmModal.vue';
import type { SubscribeEditItem } from '#/components/subscribe/SubscribeEditModal.vue';

import { computed, ref, watch } from 'vue';
import { useRouter } from 'vue-router';

import { IconifyIcon } from '@vben/icons';

import { useMediaQuery } from '@vueuse/core';
import { NModal } from 'naive-ui';

import {
  addSubscriptionApi,
  addSubscriptionMediaApi,
  deleteSubscriptionApi,
  getDefaultSubscriptionSettingApi,
  removeSubscriptionApi,
} from '#/api/modules/subscription';
import MediaCardActions from '#/components/media/MediaCardActions.vue';
import MediaPoster from '#/components/media/MediaPoster.vue';
import SubscribeConfirmModal from '#/components/subscribe/SubscribeConfirmModal.vue';
import SubscribeEditModal from '#/components/subscribe/SubscribeEditModal.vue';
import {
  getContentProfileForSource,
  getContentProfileLabel,
} from '#/plugin-framework';
import { useAppNotification } from '#/utils/notify';

interface Props {
  id: number | string;
  tmdbId?: number | string;
  title: string;
  year?: string;
  poster?: string;
  type?: string;
  mediaType?: string;
  vote?: number | string;
  overview?: string;
  fav?: string;
  rssid?: string;
  genres?: string[];
  countries?: string[];
  languages?: string[];
  anchorProvider?: string;
  anchorExternalId?: string;
  contentCategory?: string;
  contentProfile?: string;
  metadataRef?: string;
  detailLink?: string;
  sourceLabel?: string;
  profile?: string;
  historyMode?: boolean;
  variant?: 'default' | 'search';
}

const props = withDefaults(defineProps<Props>(), {
  tmdbId: '',
  year: '',
  poster: '',
  type: '',
  mediaType: '',
  vote: '',
  overview: '',
  fav: '0',
  rssid: '',
  genres: () => [],
  countries: () => [],
  languages: () => [],
  anchorProvider: '',
  anchorExternalId: '',
  contentCategory: '',
  contentProfile: '',
  metadataRef: '',
  detailLink: '',
  sourceLabel: '',
  profile: '',
  historyMode: false,
  variant: 'default',
});
const emit = defineEmits<{
  (e: 'search', item: Props): void;
  (e: 'reRss', item: Props): void;
  (e: 'delete', item: Props): void;
}>();

const router = useRouter();
const notification = useAppNotification();

const hovered = ref(false);
const isTouch = useMediaQuery('(hover: none), (max-width: 1023px)');
const subscribeShow = ref(false);
const subscribeItem = ref<null | SubscribeConfirmItem>(null);
const subscribeEditShow = ref(false);
const subscribeEditItem = ref<null | SubscribeEditItem>(null);
const unsubscribing = ref(false);
const _fav = ref(props.fav || '0');
const _rssid = ref(props.rssid || '');

// 探索页订阅状态是异步加载的，props 更新后必须同步到卡片内部状态。
watch(
  () => props.fav,
  (value) => {
    _fav.value = value || '0';
  },
);
watch(
  () => props.rssid,
  (value) => {
    _rssid.value = value || '';
  },
);

const effectiveProfile = computed(() => {
  const profile = String(props.contentProfile || '').trim();
  if (profile && profile !== 'default') return profile;
  const source = String(
    props.anchorProvider || String(props.metadataRef || '').split(':')[0] || '',
  );
  return getContentProfileForSource(source);
});

const typeLabel = computed(() => {
  const profile = effectiveProfile.value;
  if (profile) {
    const label = getContentProfileLabel(profile);
    if (label && label !== '未知') return label;
    if (profile === 'anime') return '动漫';
    if (profile === 'default') {
      // 默认画像继续按媒体类型展示
    } else {
      return '';
    }
  }
  const t = props.mediaType || props.type || '';
  if (t === 'movie' || t === '电影') return '电影';
  if (t === 'anime' || t === '动漫') return '动漫';
  if (t === 'tv' || t === '剧集' || t === '电视剧') return '剧集';
  return '';
});

const voteText = computed(() => {
  const value = Number(props.vote);
  return Number.isFinite(value) && value > 0 ? value.toFixed(1) : '';
});
const subscribed = computed(() => _fav.value === '1');
const inLibrary = computed(() => _fav.value === '2');
const isTvType = computed(() => {
  const t = (props.mediaType || props.type || '').toLowerCase();
  return t !== 'movie';
});

const mediaId = computed(() => String(props.tmdbId || props.id));
const tmdbIdentity = computed(() => {
  const provider = String(props.anchorProvider || '').trim();
  return !provider || provider === 'tmdb' ? String(props.tmdbId || '') : '';
});
const subscribeMediaId = computed(() => {
  const provider = props.anchorProvider;
  const externalId = props.anchorExternalId || String(props.id);
  if (!provider) return String(props.tmdbId || props.id);
  if (provider === 'douban') return `DB:${externalId}`;
  if (provider === 'bangumi') return `BG:${externalId}`;
  if (provider === 'content_id') {
    // 内容编号是身份锚点；订阅来源仍取实际 provider。
    const sourceProvider = String(props.metadataRef || '').split(':')[0];
    return `${sourceProvider || 'content_id'}:${externalId}`;
  }
  return `${provider}:${externalId}`;
});

const metaTags = computed(() => {
  const tags = [
    ...(props.genres || []),
    ...(props.countries || []),
    ...(props.languages || []),
  ];
  return tags.filter(Boolean).slice(0, 4);
});

function goDetail() {
  if (props.detailLink) {
    router.push(props.detailLink);
    return;
  }
  const t = props.mediaType || props.type || 'movie';
  const typeParam =
    t === '电影' ? 'movie' : t === '剧集' ? 'tv' : t.toLowerCase();
  if (
    props.anchorProvider &&
    props.anchorProvider !== 'content_id' &&
    props.anchorExternalId
  ) {
    router.push({
      name: 'MediaDetail',
      query: {
        provider: props.anchorProvider,
        ref: props.anchorExternalId,
        type: typeParam,
        ...(props.contentProfile ? { profile: props.contentProfile } : {}),
      },
    });
    return;
  }
  router.push({
    name: 'MediaDetail',
    query: { id: mediaId.value, type: typeParam },
  });
}

function handleSearch(e?: Event) {
  e?.stopPropagation();
  emit('search', props);
}

function handleSubscribe(e?: Event) {
  e?.stopPropagation();
  if (inLibrary.value) return;
  // 电影已订阅 → 取消订阅；电视剧已订阅 → 仍打开季选择框以追加其他季
  if (subscribed.value && !isTvType.value && _rssid.value) {
    unsubscribing.value = true;
    return;
  }
  subscribeItem.value = {
    id: mediaId.value,
    mediaid: subscribeMediaId.value,
    anchor_provider: props.anchorProvider,
    anchor_external_id: props.anchorExternalId,
    tmdbid: tmdbIdentity.value,
    title: props.title,
    year: props.year || '',
    type: isTvType.value ? 'tv' : 'movie',
    image: props.poster,
    overview: props.overview,
    content_profile: effectiveProfile.value,
    metadata_ref: props.metadataRef,
    provider: props.anchorProvider,
  };
  subscribeShow.value = true;
}

async function confirmUnsubscribe() {
  if (!_rssid.value) return;
  try {
    await deleteSubscriptionApi(Number(_rssid.value));
    _fav.value = '0';
    _rssid.value = '';
    notification.success('已取消订阅', { description: props.title });
  } catch (error: any) {
    notification.error('取消订阅失败', { description: error?.message || '' });
  } finally {
    unsubscribing.value = false;
  }
}

async function handleConfirmSubscribe(payload: {
  add: number[];
  autoMode: boolean;
  policy?: string;
  remove: number[];
  selected: number[];
}) {
  const it = subscribeItem.value;
  if (!it) return;
  const { add, remove, selected } = payload;
  try {
    const typeParam = it.type === 'movie' ? 'movie' : 'tv';
    if (typeParam === 'tv') {
      for (const season of add) {
        await addSubscriptionMediaApi({
          name: it.title,
          year: it.year || '',
          type: 'tv',
          mediaid: it.mediaid || String(it.id),
          season: String(season),
          metadata_policy:
            payload.policy === 'auto' ? undefined : payload.policy,
          metadata_ref: it.metadata_ref,
          provider: it.provider,
          content_profile: it.content_profile,
          image: it.image || props.poster,
        });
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
      _fav.value = selected.length > 0 ? '1' : '0';
      if (selected.length === 0) _rssid.value = '';
      const parts: string[] = [];
      if (add.length > 0) parts.push(`订阅 ${add.length} 季`);
      if (remove.length > 0) parts.push(`退订 ${remove.length} 季`);
      notification.success('操作成功', {
        description: `${it.title} 已${parts.join('、')}`,
      });
    } else {
      const res: any = await addSubscriptionMediaApi({
        name: it.title,
        year: it.year || '',
        type: typeParam,
        mediaid: it.mediaid || String(it.id),
        metadata_ref: it.metadata_ref,
        provider: it.provider,
        content_profile: it.content_profile,
        metadata_policy: payload.policy === 'auto' ? undefined : payload.policy,
        image: it.image || props.poster,
      });
      _fav.value = '1';
      if (res?.rssid) _rssid.value = String(res.rssid);
      notification.success('订阅成功', {
        description: `${it.title} 已添加订阅`,
      });
    }
  } catch (error: any) {
    notification.error('操作失败', { description: error?.message || '' });
  } finally {
    subscribeShow.value = false;
  }
}

async function handleEditSubscribe() {
  const it = subscribeItem.value;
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
  subscribeShow.value = false;
  subscribeEditShow.value = true;
}

async function handleConfirmEdit(data: Record<string, any>) {
  try {
    const isCustom =
      !!data.content_profile && data.content_profile !== 'default';
    const res: any = isCustom
      ? await addSubscriptionMediaApi(data)
      : await addSubscriptionApi(data);
    _fav.value = '1';
    if (res?.rssid) _rssid.value = String(res.rssid);
    notification.success('订阅成功', {
      description: `${data.name} 已添加订阅`,
    });
  } catch (error: any) {
    notification.error('订阅失败', { description: error?.message || '' });
  } finally {
    subscribeEditShow.value = false;
  }
}
</script>

<template>
  <div
    class="media-card relative flex h-full flex-col overflow-hidden rounded-lg shadow-sm transition hover:shadow-md cursor-pointer"
    :class="{ 'media-card--search': variant === 'search' }"
    @click="variant === 'search' ? handleSearch() : goDetail()"
    @mouseenter="hovered = true"
    @mouseleave="hovered = false"
  >
    <div
      class="aspect-[2/3] w-full shrink-0"
      style="background: hsl(var(--muted))"
    >
      <MediaPoster
        :src="poster"
        :content-category="contentCategory"
        :content-id="anchorExternalId || String(id)"
        :content-profile="contentProfile"
        class="media-card-poster w-full h-full"
        alt=""
      />
    </div>

    <div class="media-top-scrim" aria-hidden="true"></div>

    <span v-if="typeLabel" class="media-type-badge">{{ typeLabel }}</span>

    <div class="media-top-right">
      <span
        v-if="subscribed || inLibrary"
        class="media-status-badge"
        :title="
          subscribed && inLibrary
            ? '已订阅 · 已入库'
            : subscribed
              ? '已订阅'
              : '已入库'
        "
      >
        <IconifyIcon
          v-if="subscribed"
          icon="lucide:heart"
          class="media-status-icon is-subscribed"
        />
        <IconifyIcon
          v-if="inLibrary"
          icon="lucide:check"
          class="media-status-icon is-library"
        />
      </span>
      <span v-if="voteText" class="media-rating-badge">
        <IconifyIcon icon="lucide:star" class="media-rating-star" />
        {{ voteText }}
      </span>
    </div>

    <div
      class="media-card-bottom absolute bottom-0 left-0 right-0 p-2 text-white"
      style="
        text-shadow: 0 1px 3px rgb(0 0 0 / 80%);
        background: linear-gradient(
          transparent 0%,
          rgb(0 0 0 / 55%) 30%,
          rgb(0 0 0 / 90%) 100%
        );
      "
    >
      <div v-if="variant === 'search'" class="media-search-meta">
        <div class="media-search-title">{{ title }}</div>
        <div class="media-search-subtitle">
          {{ year || '年份未知'
          }}<template v-if="sourceLabel"> · {{ sourceLabel }}</template>
        </div>
      </div>
      <template v-else>
        <div
          class="flex h-10 min-w-0 items-center justify-center text-center text-sm font-bold leading-5"
        >
          <span class="line-clamp-2 min-w-0">
            {{ title }}{{ year ? `（${year}）` : '' }}
          </span>
        </div>
        <div
          class="media-card-meta-row flex h-8 items-start justify-center text-center"
        >
          <span
            class="media-card-meta line-clamp-2 inline-flex min-w-0 items-center text-[10.5px] leading-tight"
            style="color: rgb(255 255 255 / 92%)"
          >
            <span class="truncate">{{ metaTags.join(' · ') }}</span>
            <span
              v-if="sourceLabel"
              class="media-source-tag"
              :class="{ 'has-meta': metaTags.length > 0 }"
            >
              {{ sourceLabel }}
            </span>
          </span>
        </div>
      </template>
      <MediaCardActions
        v-if="isTouch && variant !== 'search'"
        compact
        :history-mode="historyMode"
        :subscribed="subscribed"
        :in-library="inLibrary"
        @search="handleSearch"
        @subscribe="handleSubscribe"
        @detail="goDetail"
        @re-rss="emit('reRss', props)"
        @delete="emit('delete', props)"
      />
    </div>

    <div
      class="media-card-veil pointer-events-none absolute inset-0 z-[1]"
    ></div>
    <div v-if="variant === 'search'" class="media-search-actions" @click.stop>
      <button type="button" class="media-search-primary" @click="handleSearch">
        <IconifyIcon icon="lucide:search" />
        搜索资源
      </button>
      <button
        type="button"
        class="media-search-icon-button"
        :class="{ 'is-subscribed': subscribed }"
        :disabled="inLibrary"
        :title="inLibrary ? '已入库' : subscribed ? '已订阅' : '订阅'"
        :aria-label="inLibrary ? '已入库' : subscribed ? '已订阅' : '订阅'"
        @click="handleSubscribe"
      >
        <IconifyIcon
          :icon="inLibrary ? 'lucide:check' : 'lucide:heart'"
          :class="{ 'is-filled': subscribed }"
        />
      </button>
      <button
        type="button"
        class="media-search-icon-button"
        title="查看详情"
        aria-label="查看详情"
        @click="goDetail"
      >
        <IconifyIcon icon="lucide:ellipsis" />
      </button>
    </div>
    <div
      v-else
      class="media-card-orb-row absolute inset-x-0 bottom-[84px] z-[3] flex justify-center"
    >
      <MediaCardActions
        :history-mode="historyMode"
        :subscribed="subscribed"
        :in-library="inLibrary"
        @search="handleSearch"
        @subscribe="handleSubscribe"
        @detail="goDetail"
        @re-rss="emit('reRss', props)"
        @delete="emit('delete', props)"
      />
    </div>

    <SubscribeConfirmModal
      v-model:show="subscribeShow"
      :item="subscribeItem"
      @confirm="handleConfirmSubscribe"
      @edit="handleEditSubscribe"
    />
    <SubscribeEditModal
      v-model:show="subscribeEditShow"
      :item="subscribeEditItem"
      @confirm="handleConfirmEdit"
    />
    <NModal
      :show="unsubscribing"
      preset="dialog"
      type="warning"
      title="取消订阅"
      positive-text="确认"
      negative-text="取消"
      @positive-click="confirmUnsubscribe"
      @negative-click="unsubscribing = false"
      @update:show="unsubscribing = false"
    >
      确认取消订阅「{{ title }}」？
    </NModal>
  </div>
</template>

<style scoped>
.media-top-scrim {
  position: absolute;
  inset: 0 0 auto;
  z-index: 2;
  height: 56px;
  pointer-events: none;
  background: linear-gradient(
    to bottom,
    hsl(0deg 0% 0% / 42%),
    hsl(0deg 0% 0% / 0%)
  );
}

.media-type-badge {
  position: absolute;
  top: 10px;
  left: 10px;
  z-index: 3;
  display: inline-flex;
  align-items: center;
  height: 22px;
  padding: 0 7px;
  font-size: 11.5px;
  font-weight: 600;
  line-height: 1;
  color: hsl(var(--primary-foreground));
  background: hsl(var(--primary));
  border-radius: 5px;
}

.media-top-right {
  position: absolute;
  top: 10px;
  right: 10px;
  z-index: 3;
  display: flex;
  gap: 4px;
  align-items: center;
}

.media-status-badge {
  display: inline-flex;
  gap: 3px;
  align-items: center;
  height: 20px;
  padding: 0 5px;
  color: hsl(0deg 0% 100%);
  background: hsl(var(--media-scrim) / 55%);
  border: 1px solid hsl(0deg 0% 100% / 20%);
  border-radius: 999px;
  backdrop-filter: blur(6px);
}

.media-status-icon {
  width: 11px;
  height: 11px;
}

.media-status-icon.is-subscribed {
  color: hsl(var(--destructive));
  fill: currentcolor;
}

.media-status-icon.is-library {
  color: hsl(var(--success));
}

.media-rating-badge {
  display: inline-flex;
  gap: 4px;
  align-items: center;
  height: 24px;
  font-size: 12.5px;
  font-weight: 600;
  color: hsl(0deg 0% 100%);
  text-shadow:
    0 1px 4px hsl(0deg 0% 0% / 70%),
    0 0 8px hsl(0deg 0% 0% / 45%);
}

.media-rating-star {
  width: 12px;
  height: 12px;
  color: hsl(var(--warning));
  filter: drop-shadow(0 1px 2px hsl(0deg 0% 0% / 55%));
  fill: currentcolor;
}

.media-card-poster {
  transform: translateZ(0);
  transition: transform 1.2s cubic-bezier(0.22, 1, 0.36, 1);
}

.media-card:hover .media-card-poster,
.media-card:focus-within .media-card-poster {
  transform: scale(1.06);
}

.media-card-veil {
  background: transparent;
  transition: background-color 0.45s ease;
}

.media-card:hover .media-card-veil,
.media-card:focus-within .media-card-veil {
  background: hsl(var(--media-scrim) / 60%);
}

.media-card-orb-row {
  visibility: hidden;
  pointer-events: none;
  opacity: 0;
  transition:
    opacity 0.3s ease,
    visibility 0.3s ease;
}

.media-card:hover .media-card-orb-row,
.media-card:focus-within .media-card-orb-row {
  visibility: visible;
  pointer-events: auto;
  opacity: 1;
}

.media-card-orb-row :deep(.media-card-action) {
  opacity: 0;
  transform: translateY(12px) scale(0.85);
  transition:
    transform 0.38s cubic-bezier(0.22, 1, 0.36, 1),
    opacity 0.3s ease,
    background-color 0.2s ease,
    color 0.2s ease,
    border-color 0.2s ease;
}

.media-card:hover .media-card-orb-row :deep(.media-card-action),
.media-card:focus-within .media-card-orb-row :deep(.media-card-action) {
  opacity: 1;
  transform: none;
}

.media-card:hover .media-card-orb-row :deep(.media-card-action:nth-child(1)),
.media-card:focus-within
  .media-card-orb-row
  :deep(.media-card-action:nth-child(1)) {
  transition-delay: 0.05s;
}

.media-card:hover .media-card-orb-row :deep(.media-card-action:nth-child(2)),
.media-card:focus-within
  .media-card-orb-row
  :deep(.media-card-action:nth-child(2)) {
  transition-delay: 0.11s;
}

.media-card:hover .media-card-orb-row :deep(.media-card-action:nth-child(3)),
.media-card:focus-within
  .media-card-orb-row
  :deep(.media-card-action:nth-child(3)) {
  transition-delay: 0.17s;
}

.media-card--search {
  background: hsl(var(--card));
  border: 1px solid hsl(var(--border) / 70%);
  border-radius: 16px;
  box-shadow: 0 12px 32px hsl(var(--background-deep) / 28%);
}

.media-card--search:hover,
.media-card--search:focus-within {
  border-color: hsl(var(--primary) / 45%);
  box-shadow:
    0 24px 48px hsl(var(--background-deep) / 36%),
    0 0 0 1px hsl(var(--primary) / 20%);
  transform: translateY(-6px);
}

.media-card--search .media-card-bottom {
  z-index: 3;
  padding: 40px 14px 14px;
  text-align: left;
  transition: bottom 0.25s ease;
}

.media-card--search .media-type-badge {
  height: auto;
  min-height: 24px;
  padding: 3px 10px;
  color: hsl(0deg 0% 100%);
  background: rgb(0 0 0 / 58%);
  border: 1px solid rgb(255 255 255 / 18%);
  border-radius: 999px;
  backdrop-filter: blur(10px);
}

.media-card--search .media-rating-badge {
  height: auto;
  min-height: 26px;
  padding: 4px 9px;
  font-size: 13px;
  color: hsl(var(--primary));
  background: rgb(0 0 0 / 58%);
  border: 1px solid hsl(var(--primary) / 35%);
  border-radius: 999px;
  backdrop-filter: blur(10px);
}

.media-card--search .media-rating-star {
  width: 13px;
  height: 13px;
  color: hsl(var(--primary));
}

.media-search-meta {
  transition: opacity 0.2s ease;
}

.media-search-title {
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: 15px;
  font-weight: 600;
  line-height: 1.4;
  white-space: nowrap;
}

.media-search-subtitle {
  margin-top: 3px;
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  color: rgb(255 255 255 / 68%);
  white-space: nowrap;
}

.media-search-actions {
  position: absolute;
  right: 0;
  bottom: 0;
  left: 0;
  z-index: 4;
  display: flex;
  gap: 6px;
  padding: 12px;
  pointer-events: none;
  background: linear-gradient(
    transparent 0%,
    rgb(0 0 0 / 92%) 38%,
    rgb(0 0 0 / 96%) 100%
  );
  opacity: 0;
  transform: translateY(100%);
  transition:
    transform 0.3s cubic-bezier(0.16, 1, 0.3, 1),
    opacity 0.25s ease;
}

.media-card--search:hover .media-search-actions,
.media-card--search:focus-within .media-search-actions {
  pointer-events: auto;
  opacity: 1;
  transform: translateY(0);
}

.media-search-primary,
.media-search-icon-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 38px;
  cursor: pointer;
  border-radius: 10px;
  transition:
    background-color 0.18s ease,
    color 0.18s ease,
    transform 0.18s ease;
}

.media-search-primary {
  flex: 1;
  gap: 5px;
  min-width: 0;
  padding: 0 8px;
  font-size: 12px;
  font-weight: 600;
  color: hsl(var(--primary-foreground));
  white-space: nowrap;
  background: hsl(var(--primary));
  border: 1px solid hsl(var(--primary));
}

.media-search-primary:hover {
  background: hsl(var(--primary) / 88%);
}

.media-search-icon-button {
  flex: 0 0 34px;
  width: 34px;
  padding: 0;
  color: hsl(0deg 0% 100%);
  background: rgb(255 255 255 / 10%);
  border: 1px solid rgb(255 255 255 / 18%);
  backdrop-filter: blur(8px);
}

.media-search-icon-button:hover {
  background: rgb(255 255 255 / 20%);
}

.media-search-icon-button.is-subscribed {
  color: hsl(var(--destructive));
  border-color: hsl(var(--destructive) / 50%);
}

.media-search-icon-button:disabled {
  cursor: default;
  opacity: 0.65;
}

.media-search-primary :deep(svg),
.media-search-icon-button :deep(svg) {
  width: 15px;
  height: 15px;
}

.media-search-icon-button .is-filled {
  fill: currentcolor;
}

.media-search-primary:focus-visible,
.media-search-icon-button:focus-visible {
  outline: 2px solid hsl(var(--primary));
  outline-offset: 2px;
}

@media (hover: hover) and (min-width: 641px) {
  .media-card--search:hover .media-search-meta,
  .media-card--search:focus-within .media-search-meta {
    opacity: 0;
  }
}

@media (hover: none), (max-width: 640px) {
  .media-card--search .media-card-bottom {
    bottom: 48px;
    padding: 32px 10px 8px;
  }

  .media-search-actions {
    gap: 4px;
    padding: 8px;
    pointer-events: auto;
    opacity: 1;
    transform: none;
  }

  .media-search-primary,
  .media-search-icon-button {
    height: 34px;
    border-radius: 8px;
  }

  .media-search-primary {
    gap: 4px;
    padding: 0 4px;
    font-size: 11px;
  }

  .media-search-icon-button {
    flex-basis: 30px;
    width: 30px;
  }

  .media-card--search .media-card-veil {
    display: none;
  }
}

@media (hover: none) {
  .media-card-poster {
    transition: none;
  }

  .media-card-orb-row {
    display: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .media-card-poster,
  .media-card-veil,
  .media-card-orb-row,
  .media-card-orb-row :deep(.media-card-action) {
    transition: none;
  }

  .media-card:hover .media-card-poster,
  .media-card:focus-within .media-card-poster {
    transform: none;
  }
}

.media-card-meta-row {
  padding-top: 4px;
}

.media-card-meta {
  text-shadow: 0 1px 3px hsl(0deg 0% 0% / 85%);
}

.media-source-tag {
  flex: none;
  font-size: 9px;
  font-weight: 500;
  line-height: 1;
  color: rgb(255 255 255 / 72%);
  text-transform: uppercase;
  letter-spacing: 0.06em;
}

.media-source-tag.has-meta {
  padding-left: 0.35rem;
  margin-left: 0.35rem;
  border-left: 1px solid rgb(255 255 255 / 25%);
}

@media (max-width: 640px) {
  .media-source-tag {
    padding-left: 0.25rem;
    margin-left: 0.25rem;
    font-size: 8px;
  }
}
</style>

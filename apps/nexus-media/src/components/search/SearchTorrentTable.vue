<script setup lang="ts">
import type {
  SearchResultWithFilter,
  TorrentItem,
} from '#/components/search/types';

import { computed, ref, watch } from 'vue';

import { IconifyIcon } from '@vben/icons';

import { useMediaQuery } from '@vueuse/core';

import { useResourceHelpers } from '#/views/site/resources/composables/useResourceHelpers';

interface SeasonGroup {
  key: string;
  label: string;
  torrents: TorrentItem[];
}

interface Props {
  item: SearchResultWithFilter;
  torrents: TorrentItem[];
  siteDisplayNames: Record<string, string>;
  seasonCollapsed: Record<string, boolean>;
}

const props = defineProps<Props>();
const emit = defineEmits<{
  download: [id: string];
  open: [torrent: TorrentItem, key: 'enclosure' | 'pageurl'];
  copy: [torrent: TorrentItem];
  toggleSeason: [key: string];
}>();

const { getLabelClass } = useResourceHelpers();
const isMobile = useMediaQuery('(max-width: 640px)');

function seasonGroupKey(torrent: TorrentItem): string {
  const season =
    torrent.season_number !== null && torrent.season_number !== undefined
      ? `S${String(torrent.season_number).padStart(2, '0')}`
      : torrent.season_label || '';
  if (torrent.episode_number !== null && torrent.episode_number !== undefined) {
    const start = `E${String(torrent.episode_number).padStart(2, '0')}`;
    const end =
      torrent.episode_end !== null &&
      torrent.episode_end !== undefined &&
      torrent.episode_end > torrent.episode_number
        ? `-E${String(torrent.episode_end).padStart(2, '0')}`
        : '';
    return `${season} ${start}${end}`.trim();
  }
  return season || 'movie';
}

function seasonSortParts(key: string): {
  episode: number;
  pack: boolean;
  season: number;
} {
  const match = key.match(/^S(\d+)(?:\s+E(\d+))?/i);
  if (!match) return { episode: -1, pack: true, season: 0 };
  return {
    episode: match[2] ? Number.parseInt(match[2], 10) : -1,
    pack: !match[2],
    season: Number.parseInt(match[1]!, 10) || 0,
  };
}

const seasonGroups = computed<SeasonGroup[]>(() => {
  const groups = new Map<string, SeasonGroup>();
  for (const torrent of props.torrents) {
    const key = seasonGroupKey(torrent);
    const group = groups.get(key) || {
      key,
      label: key === 'movie' ? '' : key,
      torrents: [],
    };
    group.torrents.push(torrent);
    groups.set(key, group);
  }
  return [...groups.values()].toSorted((a, b) => {
    const left = seasonSortParts(a.key);
    const right = seasonSortParts(b.key);
    if (left.season !== right.season) return right.season - left.season;
    // 季包（无具体集）排在单集前面，再按集号倒序。
    if (left.pack !== right.pack) return left.pack ? -1 : 1;
    return right.episode - left.episode;
  });
});

const DEFAULT_VISIBLE_ROWS = 120;
const visibleLimit = ref(DEFAULT_VISIBLE_ROWS);

const visibleSeasons = computed(() => {
  let remaining = visibleLimit.value;
  return seasonGroups.value.map((group) => {
    const all = group.torrents;
    const collapsed = Boolean(
      props.seasonCollapsed[`${props.item.key}-${group.key}`],
    );
    const take = collapsed ? 0 : Math.max(0, Math.min(all.length, remaining));
    if (!collapsed) remaining -= take;
    return {
      hidden: collapsed ? 0 : all.length - take,
      key: group.key,
      label: group.label,
      total: all.length,
      torrents: all.slice(0, take),
    };
  });
});

const hiddenTotal = computed(() =>
  visibleSeasons.value.reduce((sum, season) => sum + season.hidden, 0),
);

function loadMoreRows() {
  visibleLimit.value += DEFAULT_VISIBLE_ROWS;
}

watch(
  () => props.item.key,
  () => {
    visibleLimit.value = DEFAULT_VISIBLE_ROWS;
  },
);

function formatSeasonLabel(key: string, mediaType?: string, label?: string) {
  if (label) return label;
  if (key && key !== 'movie') {
    // 跨季批次：S21-S23 E179-E022 只展示季范围，避免反向集数造成误解。
    const crossSeason = key.match(/^(S\d+)-(S\d+)\s+E\d+-E?\d+$/i);
    if (crossSeason) return `${crossSeason[1]}-${crossSeason[2]}`;
    return key;
  }
  if (['anime', 'tv'].includes(String(mediaType || '').toLowerCase())) {
    return '全部集数';
  }
  return '';
}

function getFreeBadgeText(upload: number, download: number) {
  if (download === 0) return 'FREE';
  if (download < 1) return `${Math.round(download * 100)}%DL`;
  if (upload < 1) return `${Math.round(upload * 100)}%UL`;
  return '';
}
</script>

<template>
  <div class="torrent-table-card">
    <div v-if="isMobile" class="mobile-torrent-list">
      <template v-if="visibleSeasons.length > 0">
        <section
          v-for="seTuple in visibleSeasons"
          :key="seTuple.key"
          class="mobile-season"
        >
          <button
            v-if="
              ['anime', 'tv'].includes(
                String(props.item.type || '').toLowerCase(),
              ) || seTuple.key !== 'movie'
            "
            type="button"
            class="mobile-season-header"
            :aria-expanded="
              !props.seasonCollapsed[`${props.item.key}-${seTuple.key}`]
            "
            @click="emit('toggleSeason', `${props.item.key}-${seTuple.key}`)"
          >
            <IconifyIcon
              :icon="
                props.seasonCollapsed[`${props.item.key}-${seTuple.key}`]
                  ? 'lucide:chevron-right'
                  : 'lucide:chevron-down'
              "
              class="size-4"
            />
            <span>{{
              formatSeasonLabel(seTuple.key, props.item.type, seTuple.label)
            }}</span>
            <span class="mobile-season-count">{{ seTuple.total }} 条</span>
          </button>
          <div
            v-if="!props.seasonCollapsed[`${props.item.key}-${seTuple.key}`]"
            class="mobile-torrent-cards"
          >
            <article
              v-for="torrent in seTuple.torrents"
              :key="torrent.id"
              class="mobile-torrent-card"
            >
              <div class="mobile-torrent-top">
                <span class="mobile-site">{{
                  props.siteDisplayNames[torrent.site] || torrent.site
                }}</span>
                <span
                  class="mobile-seed"
                  :class="{ 'is-zero': !torrent.seeders }"
                >
                  <IconifyIcon icon="lucide:arrow-up" />
                  {{ torrent.seeders || 0 }}
                </span>
              </div>
              <button
                type="button"
                class="mobile-torrent-title"
                @click="emit('download', torrent.id)"
              >
                {{ torrent.torrent_name }}
              </button>
              <div
                v-if="
                  torrent.respix ||
                  torrent.video_encode ||
                  torrent.restype ||
                  torrent.reseffect ||
                  (torrent.releasegroup && torrent.releasegroup !== '未知')
                "
                class="mobile-torrent-tags"
              >
                <span v-if="torrent.respix" class="mobile-tag">{{
                  torrent.respix
                }}</span>
                <span v-if="torrent.video_encode" class="mobile-tag">{{
                  torrent.video_encode
                }}</span>
                <span v-if="torrent.restype" class="mobile-tag">{{
                  torrent.restype
                }}</span>
                <span v-if="torrent.reseffect" class="mobile-tag">{{
                  torrent.reseffect
                }}</span>
                <span
                  v-if="torrent.releasegroup && torrent.releasegroup !== '未知'"
                  class="mobile-tag"
                >
                  {{ torrent.releasegroup }}
                </span>
              </div>
              <div class="mobile-torrent-meta">
                <span class="mobile-size">
                  <IconifyIcon icon="lucide:hard-drive" />
                  {{ torrent.size }}
                </span>
                <span
                  v-if="
                    getFreeBadgeText(torrent.uploadvalue, torrent.downloadvalue)
                  "
                  class="promotion-badge"
                  :class="{
                    'is-partial':
                      torrent.downloadvalue > 0 && torrent.downloadvalue < 1,
                  }"
                >
                  {{
                    getFreeBadgeText(torrent.uploadvalue, torrent.downloadvalue)
                  }}
                </span>
                <span
                  v-for="label in torrent.labels?.filter((item) =>
                    item.trim(),
                  ) || []"
                  :key="label"
                  class="resource-tag"
                  :class="getLabelClass(label)"
                >
                  {{ label }}
                </span>
              </div>
              <p v-if="torrent.description" class="mobile-torrent-desc">
                {{ torrent.description }}
              </p>
              <div class="mobile-torrent-actions">
                <button
                  type="button"
                  class="mobile-download"
                  @click="emit('download', torrent.id)"
                >
                  <IconifyIcon icon="lucide:download" />
                  下载
                </button>
                <button
                  type="button"
                  class="mobile-icon-btn"
                  aria-label="复制种子链接"
                  @click="emit('copy', torrent)"
                >
                  <IconifyIcon icon="lucide:copy" />
                </button>
                <button
                  type="button"
                  class="mobile-icon-btn"
                  aria-label="查看种子详情"
                  @click="emit('open', torrent, 'pageurl')"
                >
                  <IconifyIcon icon="lucide:external-link" />
                </button>
              </div>
            </article>
            <button
              v-if="seTuple.hidden > 0"
              type="button"
              class="mobile-load-more"
              @click="loadMoreRows"
            >
              显示更多（剩余 {{ seTuple.hidden }} 条）
            </button>
          </div>
        </section>
      </template>
      <div v-else class="torrent-empty" role="status">
        当前筛选条件下没有结果，请调整筛选条件
      </div>
    </div>
    <template v-else>
      <table v-if="props.torrents.length > 0" class="torrent-table">
        <thead>
          <tr>
            <th class="col-site" scope="col">站点</th>
            <th scope="col">标题</th>
            <th class="col-seed" scope="col">做种</th>
            <th class="col-size" scope="col">大小</th>
            <th class="col-promo" scope="col">促销</th>
            <th class="col-actions" scope="col">
              <span class="sr-only">操作</span>
            </th>
          </tr>
        </thead>
        <tbody
          v-for="seTuple in visibleSeasons"
          :key="seTuple.key"
          class="season-table-block"
        >
          <tr
            v-if="
              ['anime', 'tv'].includes(
                String(props.item.type || '').toLowerCase(),
              ) || seTuple.key !== 'movie'
            "
            class="season-row"
          >
            <td colspan="6">
              <button
                type="button"
                class="season-table-header"
                :aria-expanded="
                  !props.seasonCollapsed[`${props.item.key}-${seTuple.key}`]
                "
                @click="
                  emit('toggleSeason', `${props.item.key}-${seTuple.key}`)
                "
              >
                <IconifyIcon
                  :icon="
                    props.seasonCollapsed[`${props.item.key}-${seTuple.key}`]
                      ? 'lucide:chevron-right'
                      : 'lucide:chevron-down'
                  "
                  class="size-4"
                />
                {{
                  formatSeasonLabel(seTuple.key, props.item.type, seTuple.label)
                }}
                <span class="season-table-count"> {{ seTuple.total }} 条 </span>
              </button>
            </td>
          </tr>
          <template
            v-if="!props.seasonCollapsed[`${props.item.key}-${seTuple.key}`]"
          >
            <tr
              v-for="torrent in seTuple.torrents"
              :key="torrent.id"
              class="torrent-row"
            >
              <td class="col-site">
                <span class="torrent-site">
                  {{ props.siteDisplayNames[torrent.site] || torrent.site }}
                </span>
              </td>
              <td class="torrent-title-cell">
                <button
                  type="button"
                  class="torrent-title"
                  @click="emit('download', torrent.id)"
                >
                  {{ torrent.torrent_name }}
                </button>
                <div class="torrent-tags">
                  <span
                    v-if="torrent.respix"
                    class="torrent-tag tag-resolution"
                  >
                    {{ torrent.respix }}
                  </span>
                  <span
                    v-if="torrent.video_encode"
                    class="torrent-tag tag-video"
                  >
                    {{ torrent.video_encode }}
                  </span>
                  <span v-if="torrent.restype" class="torrent-tag tag-type">
                    {{ torrent.restype }}
                  </span>
                  <span v-if="torrent.reseffect" class="torrent-tag tag-effect">
                    {{ torrent.reseffect }}
                  </span>
                  <span
                    v-if="
                      torrent.releasegroup && torrent.releasegroup !== '未知'
                    "
                    class="torrent-tag tag-group"
                  >
                    {{ torrent.releasegroup }}
                  </span>
                </div>
                <div v-if="torrent.labels?.length" class="torrent-labels">
                  <span
                    v-for="label in torrent.labels.filter((label) =>
                      label.trim(),
                    )"
                    :key="label"
                    class="resource-tag"
                    :class="getLabelClass(label)"
                  >
                    {{ label }}
                  </span>
                </div>
                <div v-if="torrent.description" class="torrent-description">
                  {{ torrent.description }}
                </div>
                <div class="torrent-mobile-actions">
                  <button
                    type="button"
                    class="torrent-action is-download"
                    @click="emit('download', torrent.id)"
                  >
                    <IconifyIcon icon="lucide:download" />
                    下载
                  </button>
                  <button
                    type="button"
                    class="torrent-action"
                    @click="emit('copy', torrent)"
                  >
                    <IconifyIcon icon="lucide:copy" />
                    复制
                  </button>
                  <button
                    type="button"
                    class="torrent-action"
                    @click="emit('open', torrent, 'pageurl')"
                  >
                    <IconifyIcon icon="lucide:external-link" />
                    详情
                  </button>
                </div>
              </td>
              <td class="col-seed torrent-seed">{{ torrent.seeders || 0 }}</td>
              <td class="col-size torrent-size">{{ torrent.size }}</td>
              <td class="col-promo torrent-promo">
                <span
                  v-if="
                    getFreeBadgeText(torrent.uploadvalue, torrent.downloadvalue)
                  "
                  class="promotion-badge"
                  :class="{
                    'is-partial':
                      torrent.downloadvalue > 0 && torrent.downloadvalue < 1,
                  }"
                >
                  {{
                    getFreeBadgeText(torrent.uploadvalue, torrent.downloadvalue)
                  }}
                </span>
                <span v-else class="promotion-empty">—</span>
              </td>
              <td class="col-actions">
                <div class="torrent-actions">
                  <button
                    type="button"
                    class="torrent-icon-action is-download"
                    title="下载"
                    aria-label="下载种子"
                    @click="emit('download', torrent.id)"
                  >
                    <IconifyIcon icon="lucide:download" />
                  </button>
                  <button
                    type="button"
                    class="torrent-icon-action"
                    title="复制链接"
                    aria-label="复制种子链接"
                    @click="emit('copy', torrent)"
                  >
                    <IconifyIcon icon="lucide:copy" />
                  </button>
                  <button
                    type="button"
                    class="torrent-icon-action"
                    title="查看详情"
                    aria-label="查看种子详情"
                    @click="emit('open', torrent, 'pageurl')"
                  >
                    <IconifyIcon icon="lucide:external-link" />
                  </button>
                </div>
              </td>
            </tr>
          </template>
        </tbody>
        <tbody v-if="hiddenTotal > 0">
          <tr>
            <td colspan="6" class="torrent-load-more-cell">
              <button
                type="button"
                class="torrent-load-more"
                @click="loadMoreRows"
              >
                显示更多（剩余 {{ hiddenTotal }} 条）
              </button>
            </td>
          </tr>
        </tbody>
      </table>
      <div v-else class="torrent-empty" role="status">
        当前筛选条件下没有结果，请调整筛选条件
      </div>
    </template>
  </div>
</template>

<style scoped>
.torrent-table-card {
  overflow: hidden;
  background: hsl(var(--card));
  border: 1px solid hsl(var(--border) / 70%);
  border-radius: 18px;
  box-shadow: 0 16px 40px -30px hsl(var(--background-deep) / 35%);
}

html.theme-glass .torrent-table-card {
  background:
    linear-gradient(hsl(var(--primary) / 5%), transparent 62%),
    hsl(var(--glass-surface) / calc(var(--glass-card-opacity) * 0.62));
  border-color: hsl(
    var(--glass-card-border) / var(--glass-card-border-opacity)
  );
  box-shadow: 0 20px 48px hsl(var(--background-deep) / 24%);
  backdrop-filter: blur(30px) saturate(140%);
}

.torrent-table {
  width: 100%;
  table-layout: fixed;
  border-collapse: collapse;
}

html.theme-glass .torrent-table-card .torrent-table {
  background-color: transparent;
  backdrop-filter: none;
}

.torrent-table th {
  padding: 12px 14px;
  font-size: 12px;
  font-weight: 500;
  color: hsl(var(--muted-foreground));
  text-align: left;
  letter-spacing: 0.04em;
  background: hsl(var(--muted) / 35%);
  border-bottom: 1px solid hsl(var(--border) / 60%);
}

html.theme-glass .torrent-table th {
  background: hsl(
    var(--glass-surface) / calc(var(--glass-card-opacity) * 0.45)
  );
  backdrop-filter: blur(12px) saturate(120%);
}

.col-site {
  width: 92px;
}

.col-seed {
  width: 68px;
  text-align: right !important;
}

.col-size {
  width: 82px;
  text-align: right !important;
}

.col-promo {
  width: 76px;
  text-align: right !important;
}

.col-actions {
  width: 104px;
}

.torrent-row td {
  padding: 14px;
  vertical-align: middle;
  border-bottom: 1px solid hsl(var(--border) / 40%);
  transition: background-color 0.15s ease;
}

.torrent-row:last-child td {
  border-bottom: 0;
}

.torrent-row:hover td {
  background: hsl(var(--primary) / 6%);
}

.torrent-site {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  padding: 4px 6px;
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: 12px;
  font-weight: 600;
  color: hsl(var(--muted-foreground));
  white-space: nowrap;
  background: hsl(var(--muted) / 55%);
  border: 1px solid hsl(var(--border));
  border-radius: 8px;
}

.torrent-title-cell {
  min-width: 0;
}

.torrent-title {
  display: -webkit-box;
  width: 100%;
  padding: 0;
  overflow: hidden;
  -webkit-line-clamp: 2;
  font-size: 13px;
  font-weight: 600;
  line-height: 1.45;
  color: hsl(var(--card-foreground));
  text-align: left;
  cursor: pointer;
  background: none;
  border: 0;
  -webkit-box-orient: vertical;
}

.torrent-title:hover {
  color: hsl(var(--primary));
}

.torrent-title:focus-visible,
.torrent-action:focus-visible,
.torrent-icon-action:focus-visible,
.season-table-header:focus-visible {
  outline: 2px solid hsl(var(--primary));
  outline-offset: 2px;
}

.torrent-tags,
.torrent-labels {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 5px;
}

.torrent-tag,
.resource-tag {
  padding: 2px 6px;
  font-size: 10px;
  font-weight: 600;
  line-height: 1.4;
  white-space: nowrap;
  border-radius: 4px;
}

.tag-resolution {
  color: hsl(var(--tag-dolby));
  background: hsl(var(--tag-dolby) / 14%);
}

.tag-video {
  color: hsl(var(--warning));
  background: hsl(var(--warning) / 12%);
}

.tag-type {
  color: hsl(var(--success));
  background: hsl(var(--success) / 12%);
}

.tag-effect {
  color: hsl(var(--tag-hdr));
  background: hsl(var(--tag-hdr) / 14%);
}

.tag-group {
  color: hsl(var(--muted-foreground));
  background: hsl(var(--accent));
}

.resource-tag-default {
  color: hsl(var(--tag-default));
  background: hsl(var(--tag-default) / 18%);
}

.resource-tag-primary {
  color: hsl(var(--tag-primary));
  background: hsl(var(--tag-primary) / 20%);
}

.resource-tag-danger {
  color: hsl(var(--tag-danger));
  background: hsl(var(--tag-danger) / 20%);
}

.resource-tag-lang {
  color: hsl(var(--tag-lang));
  background: hsl(var(--tag-lang) / 18%);
}

.resource-tag-dolby {
  color: hsl(var(--tag-dolby));
  background: hsl(var(--tag-dolby) / 20%);
}

.resource-tag-hdr {
  color: hsl(var(--tag-hdr));
  background: hsl(var(--tag-hdr) / 20%);
}

.resource-tag-quality {
  color: hsl(var(--tag-quality));
  background: hsl(var(--tag-quality) / 18%);
}

.resource-tag-audio {
  color: hsl(var(--tag-audio));
  background: hsl(var(--tag-audio) / 18%);
}

.resource-tag-source {
  color: hsl(var(--tag-source));
  background: hsl(var(--tag-source) / 18%);
}

.resource-tag-edition {
  color: hsl(var(--tag-edition));
  background: hsl(var(--tag-edition) / 20%);
}

.torrent-description {
  margin-top: 5px;
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: 11px;
  line-height: 1.4;
  color: hsl(var(--muted-foreground));
  white-space: nowrap;
}

.torrent-seed {
  font-size: 13px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  color: hsl(var(--success));
}

.torrent-size {
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  color: hsl(var(--muted-foreground));
}

.promotion-badge {
  display: inline-block;
  padding: 2px 7px;
  font-size: 10px;
  font-weight: 700;
  color: hsl(var(--success));
  background: hsl(var(--success) / 14%);
  border: 1px solid hsl(var(--success) / 35%);
  border-radius: 6px;
}

.promotion-badge.is-partial {
  color: hsl(var(--warning));
  background: hsl(var(--warning) / 12%);
  border-color: hsl(var(--warning) / 30%);
}

.promotion-empty {
  color: hsl(var(--muted-foreground));
}

.torrent-actions {
  display: flex;
  gap: 4px;
  justify-content: flex-end;
  opacity: 0;
  transition: opacity 0.15s ease;
}

.torrent-row:hover .torrent-actions,
.torrent-row:focus-within .torrent-actions {
  opacity: 1;
}

.torrent-icon-action {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  color: hsl(var(--muted-foreground));
  cursor: pointer;
  background: transparent;
  border: 1px solid transparent;
  border-radius: 7px;
}

.torrent-icon-action:hover {
  color: hsl(var(--foreground));
  background: hsl(var(--accent));
}

.torrent-icon-action.is-download {
  color: hsl(var(--primary));
  background: hsl(var(--primary) / 8%);
  border-color: hsl(var(--primary) / 25%);
}

.torrent-mobile-actions {
  display: none;
}

.season-row td {
  padding: 0;
  background: hsl(var(--accent) / 35%);
  border-bottom: 1px solid hsl(var(--border) / 50%);
}

.season-table-header {
  display: flex;
  gap: 8px;
  align-items: center;
  width: 100%;
  padding: 10px 14px;
  font-size: 12px;
  font-weight: 600;
  color: hsl(var(--primary));
  text-align: left;
  cursor: pointer;
  background: transparent;
  border: 0;
}

.season-table-count {
  margin-left: auto;
  font-weight: 400;
  color: hsl(var(--muted-foreground));
}

.torrent-empty {
  padding: 40px 20px;
  font-size: 13px;
  color: hsl(var(--muted-foreground));
  text-align: center;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  white-space: nowrap;
  border: 0;
  clip-path: inset(50%);
}

@media (hover: none) {
  .torrent-actions {
    opacity: 1;
  }
}

@media (max-width: 900px) {
  .torrent-table th,
  .torrent-row td {
    padding: 12px 10px;
  }

  .col-site {
    width: 76px;
  }

  .col-actions {
    width: 96px;
  }
}

@media (max-width: 640px) {
  .torrent-table-card {
    border-radius: 14px;
  }

  .torrent-table th,
  .torrent-row td {
    padding: 12px 8px;
  }

  .torrent-table {
    table-layout: auto;
  }

  .col-site {
    width: 58px;
  }

  .col-seed {
    width: 46px;
  }

  .col-size,
  .col-promo,
  .col-actions {
    display: none;
    width: 0;
  }

  .torrent-title-cell {
    width: auto;
  }

  .torrent-title {
    width: 100%;
    font-size: 12px;
    overflow-wrap: anywhere;
  }

  .torrent-description {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    white-space: normal;
    -webkit-box-orient: vertical;
  }

  .torrent-mobile-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    align-items: center;
    margin-top: 10px;
  }

  .torrent-action {
    display: inline-flex;
    flex: 0 0 auto;
    gap: 4px;
    align-items: center;
    min-height: 32px;
    padding: 4px 10px;
    font-size: 11px;
    color: hsl(var(--muted-foreground));
    white-space: nowrap;
    cursor: pointer;
    background: hsl(var(--muted) / 40%);
    border: 1px solid hsl(var(--border));
    border-radius: 7px;
  }

  .torrent-action.is-download {
    color: hsl(var(--primary));
    background: hsl(var(--primary) / 10%);
    border-color: hsl(var(--primary) / 30%);
  }

  .torrent-action :deep(svg) {
    width: 13px;
    height: 13px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .torrent-row td,
  .torrent-actions {
    transition: none;
  }
}

.torrent-load-more-cell {
  padding: 14px;
  text-align: center;
  border-top: 1px solid hsl(var(--glass-card-border) / 24%);
}

.torrent-load-more {
  padding: 7px 16px;
  font-family: inherit;
  font-size: 13px;
  color: hsl(var(--primary));
  cursor: pointer;
  background: hsl(var(--primary) / 10%);
  border: 1px solid hsl(var(--primary) / 34%);
  border-radius: 999px;
}

.torrent-load-more:hover {
  background: hsl(var(--primary) / 16%);
}

.mobile-torrent-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 10px;
}

.mobile-season {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.mobile-season-header {
  display: flex;
  gap: 6px;
  align-items: center;
  width: 100%;
  padding: 9px 10px;
  font-size: 12px;
  font-weight: 600;
  color: hsl(var(--card-foreground));
  text-align: left;
  cursor: pointer;
  background: hsl(var(--muted) / 45%);
  border: 1px solid hsl(var(--border) / 55%);
  border-radius: 10px;
}

html.theme-glass .mobile-season-header {
  background: hsl(
    var(--glass-surface) / calc(var(--glass-card-opacity) * 0.45)
  );
  border-color: hsl(
    var(--glass-card-border) / var(--glass-card-border-opacity)
  );
}

.mobile-season-header :deep(svg) {
  flex: none;
  color: hsl(var(--primary));
}

.mobile-season-count {
  margin-left: auto;
  font-weight: 400;
  font-variant-numeric: tabular-nums;
  color: hsl(var(--muted-foreground));
}

.mobile-torrent-cards {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.mobile-torrent-card {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 12px;
  background: hsl(var(--card));
  border: 1px solid hsl(var(--border) / 75%);
  border-radius: 14px;
}

html.theme-glass .mobile-torrent-card {
  background: hsl(
    var(--glass-surface) / calc(var(--glass-card-opacity) * 0.55)
  );
  border-color: hsl(
    var(--glass-card-border) / var(--glass-card-border-opacity)
  );
}

.mobile-torrent-top {
  display: flex;
  gap: 8px;
  align-items: center;
  justify-content: space-between;
}

.mobile-site {
  max-width: 55%;
  padding: 2px 8px;
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: 10.5px;
  font-weight: 600;
  color: hsl(var(--muted-foreground));
  letter-spacing: 0.02em;
  white-space: nowrap;
  background: hsl(var(--muted) / 55%);
  border: 1px solid hsl(var(--border));
  border-radius: 999px;
}

.mobile-seed {
  display: inline-flex;
  flex: none;
  gap: 3px;
  align-items: center;
  font-size: 11px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: hsl(var(--success));
}

.mobile-seed.is-zero {
  color: hsl(var(--muted-foreground));
}

.mobile-seed :deep(svg) {
  width: 12px;
  height: 12px;
}

.mobile-torrent-title {
  display: -webkit-box;
  padding: 0;
  overflow: hidden;
  -webkit-line-clamp: 2;
  font-size: 13px;
  font-weight: 600;
  line-height: 1.45;
  color: hsl(var(--card-foreground));
  text-align: left;
  cursor: pointer;
  background: none;
  border: 0;
  -webkit-box-orient: vertical;
}

.mobile-torrent-title:hover,
.mobile-torrent-title:active {
  color: hsl(var(--primary));
}

.mobile-torrent-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.mobile-tag {
  padding: 1px 6px;
  font-size: 10px;
  color: hsl(var(--muted-foreground));
  background: hsl(var(--muted) / 45%);
  border: 1px solid hsl(var(--border) / 70%);
  border-radius: 5px;
}

.mobile-torrent-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 10px;
  align-items: center;
  font-size: 11px;
  color: hsl(var(--muted-foreground));
}

.mobile-size {
  display: inline-flex;
  gap: 3px;
  align-items: center;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: hsl(var(--card-foreground));
}

.mobile-size :deep(svg) {
  width: 12px;
  height: 12px;
  opacity: 0.7;
}

.mobile-torrent-desc {
  display: -webkit-box;
  margin: 0;
  overflow: hidden;
  -webkit-line-clamp: 2;
  font-size: 11.5px;
  line-height: 1.45;
  color: hsl(var(--muted-foreground));
  -webkit-box-orient: vertical;
}

.mobile-torrent-actions {
  display: flex;
  gap: 8px;
  align-items: center;
  padding-top: 9px;
  margin-top: 1px;
  border-top: 1px solid hsl(var(--border) / 60%);
}

.mobile-download {
  display: inline-flex;
  flex: 1;
  gap: 5px;
  align-items: center;
  justify-content: center;
  height: 36px;
  font-size: 12px;
  font-weight: 600;
  color: hsl(var(--primary));
  cursor: pointer;
  background: hsl(var(--primary) / 10%);
  border: 1px solid hsl(var(--primary) / 28%);
  border-radius: 10px;
}

.mobile-download :deep(svg) {
  width: 15px;
  height: 15px;
}

.mobile-icon-btn {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  color: hsl(var(--muted-foreground));
  cursor: pointer;
  background: hsl(var(--muted) / 35%);
  border: 1px solid hsl(var(--border));
  border-radius: 10px;
}

.mobile-icon-btn :deep(svg) {
  width: 15px;
  height: 15px;
}

.mobile-icon-btn:hover,
.mobile-icon-btn:active {
  color: hsl(var(--primary));
  border-color: hsl(var(--primary) / 35%);
}

.mobile-load-more {
  height: 34px;
  font-size: 11.5px;
  color: hsl(var(--primary));
  cursor: pointer;
  background: transparent;
  border: 1px dashed hsl(var(--primary) / 35%);
  border-radius: 10px;
}
</style>

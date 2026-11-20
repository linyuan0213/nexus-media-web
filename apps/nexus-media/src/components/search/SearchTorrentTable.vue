<script setup lang="ts">
import type {
  GroupItem,
  SearchResultWithFilter,
  TorrentItem,
} from '#/components/search/types';

import { IconifyIcon } from '@vben/icons';

import { useResourceHelpers } from '#/views/site/resources/composables/useResourceHelpers';

interface Props {
  item: SearchResultWithFilter;
  torrentDict: Array<[string, Record<string, GroupItem>]>;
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

function getSeasonTorrents(seDict: Record<string, GroupItem>): TorrentItem[] {
  return Object.values(seDict)
    .flatMap((group) =>
      Object.values(group.group_torrents).flatMap(
        (unique) => unique.torrent_list,
      ),
    )
    .toSorted((a, b) => (b.seeders || 0) - (a.seeders || 0));
}

function formatSeasonLabel(key: string, mediaType?: string): string {
  if (key && key !== 'movie') return key;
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
    <table v-if="props.torrentDict.length > 0" class="torrent-table">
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
        v-for="seTuple in props.torrentDict"
        :key="seTuple[0]"
        class="season-table-block"
      >
        <tr
          v-if="
            ['anime', 'tv'].includes(
              String(props.item.type || '').toLowerCase(),
            ) || seTuple[0] !== 'movie'
          "
          class="season-row"
        >
          <td colspan="6">
            <button
              type="button"
              class="season-table-header"
              :aria-expanded="
                !props.seasonCollapsed[`${props.item.key}-${seTuple[0]}`]
              "
              @click="emit('toggleSeason', `${props.item.key}-${seTuple[0]}`)"
            >
              <IconifyIcon
                :icon="
                  props.seasonCollapsed[`${props.item.key}-${seTuple[0]}`]
                    ? 'lucide:chevron-right'
                    : 'lucide:chevron-down'
                "
                class="size-4"
              />
              {{ formatSeasonLabel(seTuple[0], props.item.type) }}
              <span class="season-table-count">
                {{ getSeasonTorrents(seTuple[1]).length }} 条
              </span>
            </button>
          </td>
        </tr>
        <template
          v-if="!props.seasonCollapsed[`${props.item.key}-${seTuple[0]}`]"
        >
          <tr
            v-for="torrent in getSeasonTorrents(seTuple[1])"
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
                <span v-if="torrent.respix" class="torrent-tag tag-resolution">
                  {{ torrent.respix }}
                </span>
                <span v-if="torrent.video_encode" class="torrent-tag tag-video">
                  {{ torrent.video_encode }}
                </span>
                <span v-if="torrent.restype" class="torrent-tag tag-type">
                  {{ torrent.restype }}
                </span>
                <span v-if="torrent.reseffect" class="torrent-tag tag-effect">
                  {{ torrent.reseffect }}
                </span>
                <span
                  v-if="torrent.releasegroup && torrent.releasegroup !== '未知'"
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
    </table>
    <div v-else class="torrent-empty" role="status">
      当前筛选条件下没有结果，请调整筛选条件
    </div>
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

  .col-site {
    width: 64px;
  }

  .col-seed {
    width: 52px;
  }

  .col-size,
  .col-promo,
  .col-actions {
    display: none;
  }

  .torrent-title {
    font-size: 12px;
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
    gap: 8px;
    margin-top: 10px;
  }

  .torrent-action {
    display: inline-flex;
    gap: 4px;
    align-items: center;
    min-height: 30px;
    padding: 4px 8px;
    font-size: 11px;
    color: hsl(var(--muted-foreground));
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
</style>

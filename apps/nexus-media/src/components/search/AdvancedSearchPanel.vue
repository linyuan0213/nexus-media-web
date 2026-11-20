<script lang="ts" setup>
import type {
  AdvancedIndexerGroup,
  AdvancedSearchSiteOption,
  AdvancedSearchSourceOption,
} from '#/components/search/types';

import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue';

import { IconifyIcon } from '@vben/icons';

const props = withDefaults(
  defineProps<{
    activeIndexers: string[];
    hasDefaultProfile?: boolean;
    indexerGroups: AdvancedIndexerGroup[];
    searchLoading?: boolean;
    sites: AdvancedSearchSiteOption[];
    sitesLoading?: boolean;
    sources: AdvancedSearchSourceOption[];
  }>(),
  {
    hasDefaultProfile: false,
    searchLoading: false,
    sitesLoading: false,
  },
);

const emit = defineEmits<{
  cancel: [];
  clearScope: [];
  search: [];
  sitesTouched: [];
  'update:activeIndexers': [value: string[]];
  useDefaultSites: [scope?: 'movie' | 'profile' | 'tv'];
}>();

const keyword = defineModel<string>('keyword', { default: '' });
const year = defineModel<string>('year', { default: '' });
const mediaType = defineModel<string>('mediaType', { default: '' });
const metadataSource = defineModel<string>('metadataSource', { default: '' });
const selectedSites = defineModel<string[]>('selectedSites', {
  default: () => [],
});

const ALL_SITES_VALUE = '__all__';

const siteQuery = ref('');
const keywordInput = ref<HTMLInputElement | null>(null);
const defaultMenuOpen = ref(false);

const typeOptions = [
  { label: '自动识别', value: '' },
  { label: '电影', value: 'movie' },
  { label: '电视剧', value: 'tv' },
];

const enabledSites = computed(() =>
  props.sites.filter((site) => !site.disabled),
);

const allSitesSelected = computed(
  () =>
    selectedSites.value.length === 0 ||
    selectedSites.value.includes(ALL_SITES_VALUE),
);

const selectedSiteSet = computed(() => new Set(selectedSites.value));

const activeIndexerSet = computed(() => new Set(props.activeIndexers));

const filteredSites = computed(() => {
  let list = props.sites.filter((site) => !site.disabled);
  if (props.activeIndexers.length > 0) {
    list = list.filter((site) => activeIndexerSet.value.has(site.source));
  }
  const query = siteQuery.value.trim().toLowerCase();
  if (!query) return list;
  return list.filter((site) => {
    return [site.label, site.value, site.sourceLabel]
      .join(' ')
      .toLowerCase()
      .includes(query);
  });
});

const selectedSiteLabels = computed(() => {
  if (allSitesSelected.value) return [];
  return enabledSites.value
    .filter((site) => selectedSiteSet.value.has(site.value))
    .map((site) => site.label);
});

const activeIndexerLabels = computed(() =>
  props.indexerGroups
    .filter((group) => activeIndexerSet.value.has(group.value))
    .map((group) => group.label),
);

const selectionSourceLabels = computed(() => {
  if (allSitesSelected.value) return [];
  const labels = enabledSites.value
    .filter((site) => selectedSiteSet.value.has(site.value))
    .map((site) => site.sourceLabel);
  return [...new Set(labels)];
});

const scopeSummary = computed(() => {
  if (allSitesSelected.value) return '全部索引器 / 全部站点';
  const indexerText =
    activeIndexerLabels.value.length > 0
      ? activeIndexerLabels.value.join(' · ')
      : selectionSourceLabels.value.join(' · ') || '全部索引器';
  return `${indexerText} / ${selectedSiteLabels.value.length} 个站点`;
});

const visibleEnabledSites = computed(() =>
  filteredSites.value.filter((site) => !site.disabled),
);

function isSiteSelected(site: AdvancedSearchSiteOption): boolean {
  if (site.disabled || allSitesSelected.value) return false;
  return selectedSiteSet.value.has(site.value);
}

function notifySitesTouched() {
  emit('sitesTouched');
}

function toggleSite(site: AdvancedSearchSiteOption) {
  if (site.disabled) return;
  const base = allSitesSelected.value
    ? []
    : selectedSites.value.filter((value) => value !== ALL_SITES_VALUE);
  const next = base.includes(site.value)
    ? base.filter((value) => value !== site.value)
    : [...base, site.value];
  selectedSites.value = next.length > 0 ? next : [ALL_SITES_VALUE];
  notifySitesTouched();
}

function selectAllVisible() {
  if (!siteQuery.value.trim() && props.activeIndexers.length === 0) {
    selectedSites.value = [ALL_SITES_VALUE];
    notifySitesTouched();
    return;
  }
  const names = visibleEnabledSites.value.map((site) => site.value);
  const base = allSitesSelected.value
    ? []
    : selectedSites.value.filter((value) => value !== ALL_SITES_VALUE);
  const next = [...new Set([...base, ...names])];
  selectedSites.value = next.length > 0 ? next : [ALL_SITES_VALUE];
  notifySitesTouched();
}

function clearSites() {
  selectedSites.value = [ALL_SITES_VALUE];
  notifySitesTouched();
}

function toggleIndexer(group: AdvancedIndexerGroup) {
  const adding = !activeIndexerSet.value.has(group.value);
  const nextIndexers = adding
    ? [...props.activeIndexers, group.value]
    : props.activeIndexers.filter((value) => value !== group.value);
  emit('update:activeIndexers', nextIndexers);
  notifySitesTouched();

  if (nextIndexers.length === 0) {
    selectedSites.value = [ALL_SITES_VALUE];
    return;
  }

  // 切换索引器即切换整段范围；之后仍可在站点列表里继续手动增删。
  const names = [
    ...new Set(
      enabledSites.value
        .filter((site) => nextIndexers.includes(site.source))
        .map((site) => site.value),
    ),
  ];
  selectedSites.value = names.length > 0 ? names : [ALL_SITES_VALUE];
}

function applyDefaultSites(scope: 'movie' | 'profile' | 'tv') {
  if (scope === 'profile' && !props.hasDefaultProfile) return;
  defaultMenuOpen.value = false;
  emit('useDefaultSites', scope);
}

function clearScope() {
  emit('clearScope');
}

function closePanel() {
  emit('cancel');
}

function submitSearch() {
  if (!keyword.value.trim() || props.searchLoading) return;
  emit('search');
}

function handleEscape(event: KeyboardEvent) {
  if (event.key !== 'Escape') return;
  event.stopPropagation();
  closePanel();
}

onMounted(() => {
  window.addEventListener('keydown', handleEscape);
  void nextTick(() => keywordInput.value?.focus());
});

onUnmounted(() => {
  window.removeEventListener('keydown', handleEscape);
});
</script>

<template>
  <section
    id="advanced-search-panel"
    class="advanced-panel"
    aria-label="高级搜索"
  >
    <div class="advanced-body">
      <section class="advanced-column">
        <div class="advanced-column-head">
          <span class="advanced-column-icon">
            <IconifyIcon icon="lucide:file-search" class="size-4" />
          </span>
          <div>
            <h3>关键词与媒体</h3>
            <p>先确定要搜索的作品身份</p>
          </div>
        </div>

        <div class="advanced-fields">
          <label class="advanced-field advanced-field-wide">
            <span>关键词</span>
            <input
              ref="keywordInput"
              v-model="keyword"
              type="text"
              placeholder="片名 / 编号 / 关键词（必填）"
              autocomplete="off"
              @keydown.enter.prevent="submitSearch"
            />
          </label>
          <label class="advanced-field">
            <span>类型</span>
            <span class="advanced-select-wrap">
              <select v-model="mediaType">
                <option
                  v-for="option in typeOptions"
                  :key="option.value"
                  :value="option.value"
                >
                  {{ option.label }}
                </option>
              </select>
              <IconifyIcon
                icon="lucide:chevron-down"
                class="advanced-select-icon size-3.5"
              />
            </span>
          </label>
          <label class="advanced-field">
            <span>年份</span>
            <input
              v-model="year"
              type="text"
              inputmode="numeric"
              maxlength="4"
              placeholder="如 2001"
              autocomplete="off"
            />
          </label>
        </div>

        <div class="advanced-block">
          <div class="advanced-block-head">
            <span>元数据来源</span>
            <span class="advanced-block-hint">来自后端 provider 注册表</span>
          </div>
          <div class="advanced-chips">
            <button
              type="button"
              class="advanced-chip advanced-chip-auto"
              :class="{ 'is-on': !metadataSource }"
              :aria-pressed="!metadataSource"
              @click="metadataSource = ''"
            >
              <IconifyIcon icon="lucide:sparkles" class="size-3.5" />
              自动匹配
            </button>
            <button
              v-for="source in sources"
              :key="source.value"
              type="button"
              class="advanced-chip"
              :class="{ 'is-on': metadataSource === source.value }"
              :aria-pressed="metadataSource === source.value"
              @click="metadataSource = source.value"
            >
              {{ source.label }}
              <span v-if="source.plugin" class="advanced-plugin-badge">
                插件
              </span>
            </button>
          </div>
        </div>
      </section>

      <section class="advanced-column advanced-column-scope">
        <div class="advanced-column-head">
          <span class="advanced-column-icon">
            <IconifyIcon icon="lucide:radar" class="size-4" />
          </span>
          <div>
            <h3>搜索范围</h3>
            <p>按索引器筛选站点，可继续手动多选</p>
          </div>
        </div>

        <div class="advanced-block">
          <div class="advanced-block-head">
            <span>索引器</span>
            <span class="advanced-block-hint">
              {{
                sitesLoading ? '正在加载站点…' : `${sites.length} 个可用站点`
              }}
            </span>
          </div>
          <div v-if="indexerGroups.length > 0" class="advanced-chips">
            <button
              v-for="group in indexerGroups"
              :key="group.value"
              type="button"
              class="advanced-chip advanced-indexer-chip"
              :class="{
                'is-on': activeIndexerSet.has(group.value),
                'has-warning': group.warningCount > 0,
              }"
              :aria-pressed="activeIndexerSet.has(group.value)"
              @click="toggleIndexer(group)"
            >
              <IconifyIcon
                v-if="group.warningCount > 0"
                icon="lucide:triangle-alert"
                class="advanced-warning-icon size-3.5"
              />
              {{ group.label }}
              <span class="advanced-chip-count">{{ group.count }}</span>
              <span v-if="group.plugin" class="advanced-plugin-badge">
                插件
              </span>
            </button>
          </div>
          <p v-else-if="!sitesLoading" class="advanced-empty-hint">
            暂无可搜索的索引器
          </p>
        </div>

        <div class="advanced-block advanced-scope-block">
          <div class="advanced-block-head">
            <span>站点</span>
            <span class="advanced-block-hint">
              {{
                allSitesSelected
                  ? '全部站点'
                  : `${selectedSiteLabels.length} 个已选`
              }}
            </span>
          </div>

          <div class="advanced-site-toolbar">
            <label class="advanced-site-search">
              <IconifyIcon icon="lucide:search" class="size-3.5" />
              <input
                v-model="siteQuery"
                type="search"
                placeholder="过滤站点…"
                autocomplete="off"
              />
            </label>
            <div class="advanced-site-actions">
              <button type="button" @click="selectAllVisible">全选</button>
              <button type="button" @click="clearSites">清空</button>
            </div>
          </div>

          <div
            v-if="sitesLoading"
            class="advanced-site-scroll advanced-site-loading"
          >
            <span class="advanced-skeleton"></span>
            <span class="advanced-skeleton"></span>
            <span class="advanced-skeleton"></span>
            <span class="advanced-skeleton"></span>
          </div>
          <div
            v-else-if="filteredSites.length > 0"
            class="advanced-site-scroll"
            role="group"
            aria-label="搜索站点"
          >
            <button
              v-for="site in filteredSites"
              :key="`${site.source}:${site.value}`"
              type="button"
              class="advanced-site-chip"
              :class="{
                'is-on': isSiteSelected(site),
                'is-disabled': site.disabled,
                'has-warning': Boolean(site.warning),
              }"
              :disabled="site.disabled"
              :title="
                site.disabled
                  ? '无该站点的搜索权限'
                  : site.warning || site.sourceLabel
              "
              :aria-pressed="isSiteSelected(site)"
              @click="toggleSite(site)"
            >
              <IconifyIcon
                v-if="site.warning"
                icon="lucide:triangle-alert"
                class="advanced-warning-icon size-3.5"
              />
              <span class="advanced-site-label">{{ site.label }}</span>
              <span v-if="site.plugin" class="advanced-plugin-badge">
                插件
              </span>
            </button>
          </div>
          <p v-else class="advanced-empty-hint">没有匹配的站点</p>

          <div class="advanced-scope-summary" :title="scopeSummary">
            <IconifyIcon icon="lucide:crosshair" class="size-3.5" />
            <span>范围：</span>
            <strong>{{ scopeSummary }}</strong>
          </div>
        </div>
      </section>
    </div>

    <footer class="advanced-foot">
      <div class="advanced-foot-left">
        <div class="advanced-default-control">
          <button
            type="button"
            :aria-expanded="defaultMenuOpen"
            aria-haspopup="menu"
            @click="defaultMenuOpen = !defaultMenuOpen"
          >
            <IconifyIcon icon="lucide:rotate-ccw" class="size-3.5" />
            使用订阅默认站点
            <IconifyIcon icon="lucide:chevron-down" class="size-3" />
          </button>
          <div v-if="defaultMenuOpen" class="advanced-default-menu" role="menu">
            <button
              type="button"
              role="menuitem"
              @click="applyDefaultSites('movie')"
            >
              电影默认
            </button>
            <button
              type="button"
              role="menuitem"
              @click="applyDefaultSites('tv')"
            >
              电视剧默认
            </button>
            <button
              type="button"
              role="menuitem"
              :disabled="!hasDefaultProfile"
              @click="applyDefaultSites('profile')"
            >
              插件画像默认
            </button>
          </div>
        </div>
        <button type="button" @click="clearScope">
          <IconifyIcon icon="lucide:eraser" class="size-3.5" />
          清空范围
        </button>
      </div>
      <div class="advanced-foot-right">
        <button type="button" class="advanced-cancel" @click="closePanel">
          取消
        </button>
        <button
          type="button"
          class="advanced-submit"
          :disabled="!keyword.trim() || searchLoading"
          @click="submitSearch"
        >
          <IconifyIcon
            :icon="searchLoading ? 'lucide:loader-circle' : 'lucide:search'"
            class="size-4"
            :class="{ 'advanced-spin': searchLoading }"
          />
          开始搜索
        </button>
      </div>
    </footer>
  </section>
</template>

<style scoped>
.advanced-panel {
  position: relative;
  width: 100%;
  overflow: hidden;
  color: hsl(var(--foreground));
  background: hsl(var(--card));
  border: 1px solid hsl(var(--border) / 78%);
  border-radius: 22px;
  box-shadow:
    0 30px 70px -42px hsl(var(--background-deep) / 55%),
    inset 0 1px 0 hsl(var(--card-foreground) / 6%);
}

html.theme-glass .advanced-panel {
  background:
    radial-gradient(
      circle at 100% 0%,
      hsl(var(--primary) / 12%),
      transparent 36%
    ),
    linear-gradient(135deg, hsl(var(--glass-highlight) / 10%), transparent 46%),
    hsl(var(--glass-surface) / var(--glass-panel-opacity));
  border-color: hsl(
    var(--glass-card-border) / var(--glass-card-border-opacity)
  );
  box-shadow:
    inset 0 1px 0 hsl(var(--glass-highlight) / 62%),
    0 30px 80px -36px
      hsl(var(--glass-shadow-color) / var(--glass-shadow-opacity));
  backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-saturate));
}

.advanced-head {
  display: flex;
  gap: 16px;
  align-items: flex-start;
  justify-content: space-between;
  padding: 20px 24px 16px;
  border-bottom: 1px solid hsl(var(--border) / 65%);
}

html.theme-glass .advanced-head {
  border-bottom-color: hsl(
    var(--glass-card-border) / calc(var(--glass-card-border-opacity) * 0.7)
  );
}

.advanced-head-copy {
  min-width: 0;
}

.advanced-kicker {
  display: inline-flex;
  gap: 6px;
  align-items: center;
  font-size: 10.5px;
  font-weight: 700;
  color: hsl(var(--primary));
  letter-spacing: 0.2em;
}

.advanced-head h2 {
  margin-top: 6px;
  font-size: 19px;
  font-weight: 650;
  line-height: 1.2;
  letter-spacing: -0.01em;
}

.advanced-head p {
  margin-top: 5px;
  font-size: 12.5px;
  line-height: 1.6;
  color: hsl(var(--muted-foreground));
}

.advanced-close {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  color: hsl(var(--muted-foreground));
  cursor: pointer;
  background: transparent;
  border: 1px solid hsl(var(--border) / 70%);
  border-radius: 9px;
  transition:
    color 0.16s ease,
    background-color 0.16s ease,
    border-color 0.16s ease;
}

.advanced-close:hover {
  color: hsl(var(--foreground));
  background: hsl(var(--accent));
  border-color: hsl(var(--muted-foreground) / 40%);
}

.advanced-body {
  display: grid;
  grid-template-columns: minmax(0, 0.92fr) minmax(0, 1.08fr);
}

.advanced-column {
  display: flex;
  flex-direction: column;
  gap: 18px;
  min-width: 0;
  padding: 20px 22px 22px;
}

.advanced-column-scope {
  border-left: 1px solid hsl(var(--border) / 65%);
}

html.theme-glass .advanced-column-scope {
  border-left-color: hsl(
    var(--glass-card-border) / calc(var(--glass-card-border-opacity) * 0.7)
  );
}

.advanced-column-head {
  display: flex;
  gap: 10px;
  align-items: center;
}

.advanced-column-icon {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  color: hsl(var(--primary));
  background: hsl(var(--primary) / 10%);
  border: 1px solid hsl(var(--primary) / 18%);
  border-radius: 10px;
}

.advanced-column-head h3 {
  font-size: 14px;
  font-weight: 600;
  color: hsl(var(--foreground));
}

.advanced-column-head p {
  margin-top: 2px;
  font-size: 11.5px;
  color: hsl(var(--muted-foreground));
}

.advanced-fields {
  display: grid;
  grid-template-columns: minmax(0, 1.2fr) minmax(0, 0.8fr);
  gap: 10px;
}

.advanced-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.advanced-field-wide {
  grid-column: 1 / -1;
}

.advanced-field > span:first-child {
  font-size: 11.5px;
  font-weight: 600;
  color: hsl(var(--muted-foreground));
  letter-spacing: 0.02em;
}

.advanced-field input,
.advanced-field select {
  width: 100%;
  min-width: 0;
  height: 38px;
  padding: 0 12px;
  font-family: inherit;
  font-size: 13px;
  color: hsl(var(--foreground));
  outline: none;
  background: hsl(var(--background) / 55%);
  border: 1px solid hsl(var(--border) / 80%);
  border-radius: 10px;
  transition:
    border-color 0.16s ease,
    box-shadow 0.16s ease,
    background-color 0.16s ease;
}

html.theme-glass .advanced-field input,
html.theme-glass .advanced-field select {
  background: hsl(var(--card) / 72%);
  border-color: hsl(
    var(--glass-card-border) / calc(var(--glass-card-border-opacity) * 0.75)
  );
}

.advanced-field input::placeholder {
  color: hsl(var(--muted-foreground) / 70%);
}

.advanced-field input:focus,
.advanced-field select:focus,
.advanced-site-search:focus-within {
  border-color: hsl(var(--primary) / 58%);
  box-shadow: 0 0 0 3px hsl(var(--primary) / 12%);
}

.advanced-select-wrap {
  position: relative;
  display: block;
}

.advanced-select-wrap select {
  padding-right: 30px;
  appearance: none;
  cursor: pointer;
}

.advanced-select-icon {
  position: absolute;
  top: 50%;
  right: 10px;
  color: hsl(var(--muted-foreground));
  pointer-events: none;
  transform: translateY(-50%);
}

.advanced-block {
  min-width: 0;
}

.advanced-block-head {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 10px;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: 9px;
  font-size: 11.5px;
  font-weight: 600;
  color: hsl(var(--muted-foreground));
}

.advanced-block-hint {
  font-size: 11px;
  font-weight: 400;
  color: hsl(var(--muted-foreground) / 78%);
}

.advanced-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
  max-height: 152px;
  overflow-y: auto;
  scrollbar-color: hsl(var(--border)) transparent;
  scrollbar-width: thin;
}

.advanced-chip {
  display: inline-flex;
  gap: 6px;
  align-items: center;
  min-height: 30px;
  padding: 5px 12px;
  font-family: inherit;
  font-size: 12.5px;
  color: hsl(var(--muted-foreground));
  white-space: nowrap;
  cursor: pointer;
  background: hsl(var(--background) / 28%);
  border: 1px solid hsl(var(--border) / 78%);
  border-radius: 999px;
  transition:
    color 0.16s ease,
    background-color 0.16s ease,
    border-color 0.16s ease;
}

html.theme-glass .advanced-chip {
  background: hsl(var(--card) / 48%);
  border-color: hsl(
    var(--glass-card-border) / calc(var(--glass-card-border-opacity) * 0.6)
  );
}

.advanced-chip:hover {
  color: hsl(var(--foreground));
  border-color: hsl(var(--muted-foreground) / 45%);
}

html .advanced-chip.is-on {
  font-weight: 600;
  color: hsl(var(--primary));
  background: hsl(var(--primary) / 12%);
  border-color: hsl(var(--primary) / 52%);
}

html .advanced-chip-auto.is-on {
  color: hsl(var(--foreground));
  background: hsl(var(--background));
  border-color: hsl(var(--primary) / 48%);
  box-shadow:
    inset 0 0 0 1px hsl(var(--primary) / 18%),
    0 6px 18px -12px hsl(var(--primary) / 45%);
}

html.dark .advanced-chip-auto.is-on {
  color: hsl(var(--background-deep));
  background: hsl(var(--foreground));
  border-color: transparent;
  box-shadow: 0 6px 18px -10px hsl(var(--foreground) / 55%);
}

.advanced-indexer-chip.has-warning {
  border-color: hsl(var(--warning) / 55%);
}

.advanced-chip-count {
  min-width: 18px;
  padding: 0 5px;
  font-size: 10.5px;
  font-variant-numeric: tabular-nums;
  color: hsl(var(--muted-foreground));
  text-align: center;
  background: hsl(var(--accent));
  border-radius: 999px;
}

.advanced-chip.is-on .advanced-chip-count {
  color: hsl(var(--primary));
  background: hsl(var(--primary) / 12%);
}

.advanced-plugin-badge {
  display: inline-flex;
  align-items: center;
  padding: 0 5px;
  font-size: 9.5px;
  font-weight: 600;
  line-height: 15px;
  color: hsl(var(--primary));
  letter-spacing: 0.02em;
  background: hsl(var(--primary) / 10%);
  border: 1px solid hsl(var(--primary) / 22%);
  border-radius: 5px;
}

.advanced-chip-auto.is-on .advanced-plugin-badge {
  color: hsl(var(--background));
  background: hsl(var(--background) / 12%);
  border-color: hsl(var(--background) / 22%);
}

.advanced-warning-icon {
  flex: none;
  color: hsl(var(--warning));
}

.advanced-scope-block {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
}

.advanced-site-toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  margin-bottom: 9px;
}

.advanced-site-search {
  display: flex;
  flex: 1 1 150px;
  gap: 7px;
  align-items: center;
  min-width: 0;
  height: 32px;
  padding: 0 10px;
  color: hsl(var(--muted-foreground));
  background: hsl(var(--background) / 55%);
  border: 1px solid hsl(var(--border) / 80%);
  border-radius: 9px;
  transition:
    border-color 0.16s ease,
    box-shadow 0.16s ease;
}

html.theme-glass .advanced-site-search {
  background: hsl(var(--card) / 72%);
  border-color: hsl(
    var(--glass-card-border) / calc(var(--glass-card-border-opacity) * 0.75)
  );
}

.advanced-site-search input {
  width: 100%;
  min-width: 0;
  padding: 0;
  font-family: inherit;
  font-size: 12.5px;
  color: hsl(var(--foreground));
  outline: none;
  background: transparent;
  border: 0;
}

.advanced-site-search input::placeholder {
  color: hsl(var(--muted-foreground) / 72%);
}

.advanced-site-search input::-webkit-search-cancel-button {
  appearance: none;
}

.advanced-site-actions {
  display: flex;
  flex: none;
  gap: 2px;
  align-items: center;
}

.advanced-site-actions button {
  padding: 5px 8px;
  font-family: inherit;
  font-size: 11.5px;
  color: hsl(var(--muted-foreground));
  cursor: pointer;
  background: transparent;
  border: 0;
  border-radius: 6px;
}

.advanced-site-actions button:hover {
  color: hsl(var(--primary));
  background: hsl(var(--primary) / 9%);
}

.advanced-site-scroll {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
  align-content: flex-start;
  max-height: 168px;
  padding: 2px 4px 2px 0;
  overflow: hidden auto;
  scrollbar-color: hsl(var(--border)) transparent;
  scrollbar-width: thin;
}

.advanced-site-loading {
  gap: 8px;
}

.advanced-skeleton {
  width: 86px;
  height: 26px;
  background: hsl(var(--accent));
  border-radius: 999px;
  animation: advanced-pulse 1.4s ease-in-out infinite;
}

.advanced-skeleton:nth-child(2n) {
  width: 104px;
}

.advanced-skeleton:nth-child(3n) {
  width: 72px;
}

@keyframes advanced-pulse {
  0%,
  100% {
    opacity: 0.42;
  }

  50% {
    opacity: 0.8;
  }
}

.advanced-site-chip {
  display: inline-flex;
  gap: 5px;
  align-items: center;
  max-width: 100%;
  min-height: 28px;
  padding: 4px 10px;
  font-family: inherit;
  font-size: 12px;
  color: hsl(var(--muted-foreground));
  cursor: pointer;
  background: transparent;
  border: 1px solid hsl(var(--border) / 78%);
  border-radius: 999px;
  transition:
    color 0.16s ease,
    background-color 0.16s ease,
    border-color 0.16s ease;
}

.advanced-site-label {
  max-width: 168px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.advanced-site-chip:hover:not(.is-disabled) {
  color: hsl(var(--foreground));
  border-color: hsl(var(--muted-foreground) / 45%);
}

.advanced-site-chip.is-on {
  font-weight: 600;
  color: hsl(var(--primary));
  background: hsl(var(--primary) / 12%);
  border-color: hsl(var(--primary) / 50%);
}

.advanced-site-chip.has-warning:not(.is-on) {
  border-color: hsl(var(--warning) / 45%);
}

.advanced-site-chip.is-disabled {
  cursor: not-allowed;
  opacity: 0.42;
}

.advanced-empty-hint {
  padding: 8px 0;
  font-size: 12px;
  color: hsl(var(--muted-foreground));
}

.advanced-scope-summary {
  display: flex;
  gap: 6px;
  align-items: center;
  min-width: 0;
  padding-top: 10px;
  margin-top: auto;
  font-size: 11.5px;
  color: hsl(var(--muted-foreground));
  border-top: 1px dashed hsl(var(--border) / 70%);
}

.advanced-scope-summary span {
  flex: none;
}

.advanced-scope-summary strong {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  font-weight: 600;
  color: hsl(var(--foreground));
  white-space: nowrap;
}

.advanced-foot {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
  justify-content: space-between;
  padding: 14px 22px;
  background: hsl(var(--background) / 26%);
  border-top: 1px solid hsl(var(--border) / 65%);
}

html.theme-glass .advanced-foot {
  background: hsl(var(--glass-surface) / 18%);
  border-top-color: hsl(
    var(--glass-card-border) / calc(var(--glass-card-border-opacity) * 0.7)
  );
}

.advanced-foot-left,
.advanced-foot-right {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

.advanced-foot-left button {
  display: inline-flex;
  gap: 5px;
  align-items: center;
  padding: 6px 4px;
  font-family: inherit;
  font-size: 12px;
  color: hsl(var(--muted-foreground));
  cursor: pointer;
  background: none;
  border: 0;
  border-radius: 7px;
}

.advanced-foot-left button:hover {
  color: hsl(var(--primary));
}

.advanced-default-control {
  position: relative;
}

.advanced-default-menu {
  position: absolute;
  bottom: calc(100% + 6px);
  left: 0;
  z-index: 20;
  display: grid;
  min-width: 150px;
  padding: 5px;
  background: hsl(var(--popover));
  border: 1px solid hsl(var(--border));
  border-radius: 9px;
  box-shadow: 0 14px 34px hsl(var(--background-deep) / 28%);
}

.advanced-default-menu button {
  padding: 8px 10px;
  font-family: inherit;
  font-size: 12px;
  color: hsl(var(--popover-foreground));
  text-align: left;
  white-space: nowrap;
  cursor: pointer;
  background: transparent;
  border: 0;
  border-radius: 6px;
}

.advanced-default-menu button:hover:not(:disabled) {
  color: hsl(var(--primary));
  background: hsl(var(--accent));
}

.advanced-default-menu button:disabled {
  cursor: not-allowed;
  opacity: 0.45;
}

.advanced-cancel,
.advanced-submit {
  display: inline-flex;
  gap: 6px;
  align-items: center;
  justify-content: center;
  height: 36px;
  padding: 0 18px;
  font-family: inherit;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  border-radius: 999px;
  transition:
    background-color 0.16s ease,
    border-color 0.16s ease,
    color 0.16s ease;
}

.advanced-cancel {
  color: hsl(var(--muted-foreground));
  background: transparent;
  border: 1px solid hsl(var(--border) / 85%);
}

.advanced-cancel:hover {
  color: hsl(var(--foreground));
  background: hsl(var(--accent));
}

.advanced-submit {
  color: hsl(var(--primary-foreground));
  background: hsl(var(--primary));
  border: 1px solid hsl(var(--primary));
}

.advanced-submit:hover:not(:disabled) {
  background: hsl(var(--primary) / 88%);
  border-color: hsl(var(--primary) / 88%);
}

.advanced-submit:disabled {
  cursor: not-allowed;
  opacity: 0.48;
}

.advanced-close:focus-visible,
.advanced-chip:focus-visible,
.advanced-site-chip:focus-visible,
.advanced-site-actions button:focus-visible,
.advanced-foot-left button:focus-visible,
.advanced-cancel:focus-visible,
.advanced-submit:focus-visible {
  outline: 2px solid hsl(var(--primary));
  outline-offset: 2px;
}

.advanced-spin {
  animation: advanced-spin 0.9s linear infinite;
}

@keyframes advanced-spin {
  to {
    transform: rotate(360deg);
  }
}

@media (max-width: 900px) {
  .advanced-body {
    grid-template-columns: minmax(0, 1fr);
  }

  .advanced-column-scope {
    border-top: 1px solid hsl(var(--border) / 65%);
    border-left: 0;
  }

  html.theme-glass .advanced-column-scope {
    border-top-color: hsl(
      var(--glass-card-border) / calc(var(--glass-card-border-opacity) * 0.7)
    );
  }

  .advanced-site-scroll {
    max-height: 220px;
  }
}

@media (max-width: 640px) {
  .advanced-head {
    padding: 16px 16px 13px;
  }

  .advanced-head p {
    font-size: 12px;
  }

  .advanced-column {
    padding: 16px;
  }

  .advanced-fields {
    grid-template-columns: minmax(0, 1fr);
  }

  .advanced-site-label {
    max-width: 132px;
  }

  .advanced-foot {
    flex-direction: column;
    gap: 12px;
    align-items: stretch;
    padding: 14px 16px;
  }

  .advanced-foot-left,
  .advanced-foot-right {
    flex-wrap: wrap;
    justify-content: space-between;
  }

  .advanced-foot-right {
    gap: 8px;
  }

  .advanced-cancel,
  .advanced-submit {
    flex: 1 1 0;
    min-width: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .advanced-skeleton,
  .advanced-spin {
    animation: none;
  }
}
</style>

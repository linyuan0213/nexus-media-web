<script setup lang="ts">
import type { MenuRecordRaw } from '@vben/types';

import { computed, nextTick, onMounted, ref, shallowRef, watch } from 'vue';
import { useRouter } from 'vue-router';

import { Search, X } from '@vben/icons';
import { $t } from '@vben/locales';
import { useAccessStore } from '@vben/stores';
import { mapTree, traverseTreeValues, uniqueByField } from '@vben/utils';

import { VbenIcon, VbenScrollbar } from '@vben-core/shadcn-ui';
import { isHttpUrl } from '@vben-core/shared/utils';

import {
  onKeyStroke,
  useEventListener,
  useLocalStorage,
  useThrottleFn,
} from '@vueuse/core';

defineOptions({
  name: 'SearchPanel',
});

const props = withDefaults(
  defineProps<{ keyword?: string; menus?: MenuRecordRaw[] }>(),
  {
    keyword: '',
    menus: () => [],
  },
);
const emit = defineEmits<{ close: [] }>();

const router = useRouter();
const accessStore = useAccessStore();
const resourceSources = ref<
  Array<{
    capabilities: string[];
    label: string;
    refPrefixes: string[];
    searchPatterns: string[];
    searchPriority: number;
    value: string;
  }>
>([]);

const defaultResourceSource = computed(() => {
  const sources = resourceSources.value;
  const keyword = (props.keyword || '').trim();
  const patternProviders = sources
    .filter(
      (item) =>
        item.capabilities.includes('search') &&
        item.searchPatterns.some((pattern) => {
          try {
            return new RegExp(pattern, 'i').test(keyword);
          } catch {
            return false;
          }
        }),
    )
    .toSorted((a, b) => b.searchPriority - a.searchPriority);
  if (patternProviders[0]) return patternProviders[0].value;
  const normalized = keyword.toUpperCase().replaceAll(/[-_ ]/g, '');
  const prefixProvider = normalized
    ? sources.find(
        (item) =>
          item.capabilities.includes('content_id') &&
          item.capabilities.includes('search') &&
          item.refPrefixes.some((prefix) => normalized.startsWith(prefix)),
      )
    : undefined;
  if (prefixProvider) return prefixProvider.value;
  return (
    sources.find((item) => item.value === 'tmdb')?.value ||
    sources[0]?.value ||
    'tmdb'
  );
});
const defaultResourceLabel = computed(
  () =>
    resourceSources.value.find(
      (item) => item.value === defaultResourceSource.value,
    )?.label || 'TMDB',
);

async function loadResourceSources() {
  try {
    const headers: Record<string, string> = {};
    if (accessStore.accessToken) {
      headers.Authorization = `Bearer ${accessStore.accessToken}`;
    }
    const response = await fetch('/api/media/providers?include_health=false', {
      headers,
    });
    if (!response.ok) return;
    const payload = await response.json();
    const list = Array.isArray(payload) ? payload : payload?.data || [];
    const providers = list
      .filter(
        (item: any) =>
          Array.isArray(item?.capabilities) &&
          item.capabilities.includes('search'),
      )
      .map((item: any) => ({
        capabilities: Array.isArray(item.capabilities)
          ? item.capabilities.map(String)
          : [],
        label: String(item.name || item.provider || ''),
        refPrefixes: Array.isArray(item.ref_prefixes)
          ? item.ref_prefixes.map((prefix: any) => String(prefix).toUpperCase())
          : [],
        searchPatterns: Array.isArray(item.search_patterns)
          ? item.search_patterns.map(String)
          : [],
        searchPriority: Number(item.search_priority || 100),
        value: String(item.provider || ''),
      }))
      .filter((item: any) => item.label && item.value);
    if (providers.length > 0) resourceSources.value = providers;
  } catch {
    // 后端不可用时保留空列表，不阻塞菜单搜索。
  }
}

const searchHistory = useLocalStorage<MenuRecordRaw[]>(
  `__search-history-${location.hostname}__`,
  [],
);
const activeIndex = ref(-1);
const searchItems = shallowRef<MenuRecordRaw[]>([]);
const searchResults = ref<MenuRecordRaw[]>([]);
const isNavigating = ref(false);

const handleSearch = useThrottleFn(search, 200);

// 搜索函数，用于根据搜索关键词查找匹配的菜单项
function search(searchKey: string) {
  // 去除搜索关键词的前后空格
  searchKey = searchKey.trim();

  // 如果搜索关键词为空，清空搜索结果并返回
  if (!searchKey) {
    searchResults.value = [];
    return;
  }
  // 将搜索关键词转换为小写，确保大小写不敏感的搜索
  searchKey = searchKey.toLowerCase();

  // 使用搜索关键词创建正则表达式
  const reg = createSearchReg(searchKey);

  // 初始化结果数组
  const results: MenuRecordRaw[] = [];

  // 遍历搜索项
  traverseTreeValues(searchItems.value, (item) => {
    // 如果菜单项的名称匹配正则表达式，将其添加到结果数组中
    if (reg.test(item.name?.toLowerCase())) {
      results.push(item);
    }
  });

  // 更新搜索结果
  searchResults.value = results;

  // 如果有搜索结果，设置索引为 0
  if (results.length > 0) {
    activeIndex.value = 0;
  }

  // 赋值索引为 0
  activeIndex.value = 0;
}

// When the keyboard up and down keys move to an invisible place
// the scroll bar needs to scroll automatically
function scrollIntoView() {
  const element = document.querySelector(
    `[data-search-item="${activeIndex.value}"]`,
  );

  if (element) {
    element.scrollIntoView({ block: 'nearest' });
  }
}

// enter keyboard event
async function handleEnter() {
  if (searchResults.value.length === 0) {
    const kw = props.keyword?.trim();
    if (kw) {
      handleResourceSearch(kw);
    }
    return;
  }
  const result = searchResults.value;
  const index = activeIndex.value;
  if (result.length === 0 || index < 0) {
    return;
  }
  const to = result[index];
  if (to) {
    handleNavigateResult(to);
  }
}

function handleNavigateResult(to: MenuRecordRaw) {
  if (isResourceHistoryItem(to)) {
    const kw = (to.name || props.keyword)?.trim();
    if (kw) {
      handleResourceSearch(kw);
    } else {
      handleClose();
      router.push({
        path: '/media/search',
        query: {
          from: 'global-search',
          metadata_source: defaultResourceSource.value,
        },
      });
    }
    return;
  }
  searchHistory.value = uniqueByField([...searchHistory.value, to], 'path');
  handleClose();
  nextTick(() => {
    if (isHttpUrl(to.path)) {
      window.open(to.path, '_blank');
    } else {
      router.push({ path: to.path, replace: true });
    }
  });
}

function isResourceHistoryItem(item: MenuRecordRaw) {
  return item.path?.startsWith('__rs__');
}

function addResourceSearchHistory(keyword: string) {
  const item: MenuRecordRaw = {
    name: keyword,
    path: `__rs__${Date.now()}`,
    icon: 'lucide:search',
  };
  searchHistory.value = uniqueByField([item, ...searchHistory.value], 'name');
}

function handleResourceSearch(name?: string, source?: string) {
  const kw = (name || props.keyword)?.trim();
  if (kw) {
    addResourceSearchHistory(kw);
  }
  const resolvedSource = source || defaultResourceSource.value;
  handleClose();
  router.push({
    path: '/media/search',
    query: {
      ...(kw ? { s: kw } : {}),
      from: 'global-search',
      metadata_source: resolvedSource,
    },
  });
}

// Arrow key up
function handleUp() {
  if (searchResults.value.length === 0) {
    return;
  }
  isNavigating.value = true;
  activeIndex.value--;
  if (activeIndex.value < 0) {
    activeIndex.value = searchResults.value.length - 1;
  }
  scrollIntoView();
}

// Arrow key down
function handleDown() {
  if (searchResults.value.length === 0) {
    return;
  }
  isNavigating.value = true;
  activeIndex.value++;
  if (activeIndex.value > searchResults.value.length - 1) {
    activeIndex.value = 0;
  }
  scrollIntoView();
}

// close search modal
function handleClose() {
  searchResults.value = [];
  emit('close');
}

// Activate when the mouse moves to a certain line
function handleMouseenter(e: MouseEvent) {
  if (isNavigating.value) return;
  const index = (e.target as HTMLElement)?.dataset.index;
  activeIndex.value = Number(index);
}

function removeItem(index: number) {
  if (props.keyword) {
    searchResults.value.splice(index, 1);
  } else {
    searchHistory.value.splice(index, 1);
  }
  activeIndex.value = Math.max(activeIndex.value - 1, 0);
  scrollIntoView();
}

// 存储所有需要转义的特殊字符
const code = new Set([
  '$',
  '(',
  ')',
  '*',
  '+',
  '.',
  '?',
  '[',
  '\\',
  ']',
  '^',
  '{',
  '|',
  '}',
]);

// 转换函数，用于转义特殊字符
function transform(c: string) {
  // 如果字符在特殊字符列表中，返回转义后的字符
  // 如果不在，返回字符本身
  return code.has(c) ? `\\${c}` : c;
}

// 创建搜索正则表达式
function createSearchReg(key: string) {
  // 将输入的字符串拆分为单个字符
  // 对每个字符进行转义
  // 然后用'.*'连接所有字符，创建正则表达式
  const keys = [...key].map((item) => transform(item)).join('.*');
  // 返回创建的正则表达式
  return new RegExp(`.*${keys}.*`);
}

watch(
  () => props.keyword,
  (val) => {
    if (val) {
      handleSearch(val);
    } else {
      searchResults.value = searchHistory.value;
    }
  },
);

onMounted(() => {
  void loadResourceSources();
  searchItems.value = mapTree(props.menus, (item) => {
    return {
      ...item,
      name: $t(item?.name),
    };
  });
  if (searchHistory.value.length > 0) {
    searchResults.value = searchHistory.value;
  }
  // Monitor keyboard arrow keys
  onKeyStroke('ArrowUp', handleUp);
  onKeyStroke('ArrowDown', handleDown);
  // esc close
  onKeyStroke('Escape', handleClose);
});

defineExpose({ submit: handleEnter });

useEventListener('mousemove', () => {
  isNavigating.value = false;
});
</script>

<template>
  <VbenScrollbar>
    <div class="flex! h-full justify-center px-2 sm:max-h-112.5">
      <!-- 无菜单匹配 -> 资源搜索入口 -->
      <div v-if="keyword && searchResults.length === 0" class="text-center">
        <div
          class="mx-auto mt-4 flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-accent px-6 py-3 text-sm transition-colors hover:bg-primary/10"
          @click="handleResourceSearch()"
        >
          <Search class="size-5" />
          <span>
            搜索资源「{{ keyword }}」
            <small class="ml-1 text-xs text-muted-foreground">
              默认 {{ defaultResourceLabel }}
            </small>
          </span>
        </div>
        <div class="mt-3 flex flex-wrap justify-center gap-2">
          <button
            v-for="source in resourceSources"
            :key="source.value"
            type="button"
            class="rounded-full border px-3 py-1 text-xs transition-colors hover:border-primary/40 hover:bg-primary/10 hover:text-primary"
            :class="
              source.value === defaultResourceSource
                ? 'border-primary/45 bg-primary/10 text-primary'
                : 'border-border text-muted-foreground'
            "
            @click="handleResourceSearch(keyword, source.value)"
          >
            用 {{ source.label }} 搜索
          </button>
        </div>
      </div>
      <!-- 历史搜索记录 & 没有搜索结果 -->
      <div
        v-if="!keyword && searchResults.length === 0"
        class="text-center text-muted-foreground"
      >
        <p class="my-10 text-xs">
          {{ $t('ui.widgets.search.noRecent') }}
        </p>
      </div>

      <ul v-show="searchResults.length > 0" class="w-full">
        <li
          v-if="searchHistory.length > 0 && !keyword"
          class="mb-2 text-xs text-muted-foreground"
        >
          {{ $t('ui.widgets.search.recent') }}
        </li>
        <li
          v-for="(item, index) in uniqueByField(searchResults, 'path')"
          :key="item.path"
          :class="
            activeIndex === index
              ? 'active bg-primary text-primary-foreground'
              : ''
          "
          :data-index="index"
          :data-search-item="index"
          class="group mb-3 flex-center w-full cursor-pointer rounded-lg bg-accent p-4"
          @click="handleNavigateResult(item)"
          @mouseenter="handleMouseenter"
        >
          <VbenIcon :icon="item.icon" class="mr-2 size-5 shrink-0" fallback />

          <span class="flex-1">{{ item.name }}</span>
          <div
            class="flex-center rounded-full p-1 hover:scale-110 hover:text-primary-foreground dark:hover:bg-accent"
            @click.stop="removeItem(index)"
          >
            <X class="size-4" />
          </div>
        </li>
      </ul>
    </div>
  </VbenScrollbar>
</template>

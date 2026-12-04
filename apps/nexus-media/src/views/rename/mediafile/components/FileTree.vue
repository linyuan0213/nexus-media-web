<script lang="ts" setup>
import type { TreeOption } from 'naive-ui';

import type { BackendGroup, FileItem } from '../types';

import { computed, h, ref, watch } from 'vue';

import { IconifyIcon } from '@vben/icons';

import { NTree } from 'naive-ui';

import { getLibraryColor, getLibraryIcon } from '../utils';

interface Props {
  groups: BackendGroup[];
  currentBackendId?: string;
  currentPath?: string;
  loadChildren: (path: string, backendId: string) => Promise<FileItem[]>;
}

const props = withDefaults(defineProps<Props>(), {
  currentBackendId: '',
  currentPath: '',
});

const emit = defineEmits<{
  select: [path: string, backendId: string];
}>();

function nodeKey(backendId: string, sectionType: string, path: string) {
  return `${backendId}::${sectionType}::${path}`;
}

function dirToNode(
  item: FileItem,
  backendId: string,
  sectionType: string,
): TreeOption {
  return {
    key: nodeKey(backendId, sectionType, item.path),
    label: item.name,
    path: item.path,
    backendId,
    sectionType,
    isLeaf: false,
  };
}

const expandedKeys = ref<string[]>([]);
const loadVersion = ref(0);
const childrenCache = new Map<string, TreeOption[]>();

// 首次拿到目录后展开后端与分区，避免移动端抽屉只显示一个空的根节点。
const initialized = ref(false);
watch(
  () => props.groups,
  (groups) => {
    if (initialized.value || groups.length === 0) return;
    expandedKeys.value = groups.flatMap((group) => [
      `backend::${group.backendId}`,
      ...group.sections.map(
        (section) => `section::${group.backendId}::${section.type}`,
      ),
    ]);
    initialized.value = true;
  },
  { immediate: true },
);

const treeData = computed<TreeOption[]>(() => {
  // 依赖 loadVersion：子节点加载完成后强制重建，刷新 treemate
  void loadVersion.value;
  return props.groups.map((g) => ({
    key: `backend::${g.backendId}`,
    label: g.backendName,
    isGroup: true,
    children: g.sections.map((s) => ({
      key: `section::${g.backendId}::${s.type}`,
      label: s.label,
      isGroup: true,
      children: s.items.map((p) => {
        const key = nodeKey(g.backendId, s.type, p.path);
        const cached = childrenCache.get(key);
        return {
          key,
          label: p.name,
          path: p.path,
          backendId: g.backendId,
          sectionType: s.type,
          isLeaf: false,
          ...(cached ? { children: cached } : {}),
        };
      }),
    })),
  }));
});

const rootTypeMap = computed(() => {
  const map = new Map<string, string>();
  for (const g of props.groups) {
    for (const s of g.sections) {
      for (const p of s.items) {
        map.set(nodeKey(g.backendId, s.type, p.path), p.type);
      }
    }
  }
  return map;
});

const selectedKeys = computed(() => {
  if (!props.currentPath) return [];
  for (const group of props.groups) {
    if (group.backendId !== props.currentBackendId) continue;
    for (const section of group.sections) {
      if (section.items.some((item) => item.path === props.currentPath)) {
        return [nodeKey(group.backendId, section.type, props.currentPath)];
      }
    }
  }
  return [];
});

async function handleLoad(node: TreeOption) {
  const path = node.path as string;
  const backendId = node.backendId as string;
  const sectionType = String(node.sectionType || '');
  if (!path || !backendId) return;
  let children: TreeOption[];
  try {
    const items = await props.loadChildren(path, backendId);
    children = items.map((c) => dirToNode(c, backendId, sectionType));
  } catch {
    children = [];
  }
  node.children = children;
  childrenCache.set(node.key as string, children);
  loadVersion.value += 1;
}

function handleSelect(_keys: string[], options: Array<null | TreeOption>) {
  const node = options[0];
  if (!node) return;
  if (node.isGroup) {
    const key = node.key as string;
    expandedKeys.value = expandedKeys.value.includes(key)
      ? expandedKeys.value.filter((k) => k !== key)
      : [...expandedKeys.value, key];
    return;
  }
  if (node.path && node.backendId) {
    emit('select', node.path as string, node.backendId as string);
  }
}

function renderLabel({ option }: { option: TreeOption }) {
  if (option.isGroup) return option.label as string;
  const path = option.path as string;
  const backendId = option.backendId as string;
  if (!path || !backendId) return option.label as string;
  return h(
    'span',
    {
      class: 'tree-node-label',
      style: { display: 'block', width: '100%' },
      onClick: (event: MouseEvent) => {
        // 当前目录已被选中时 NTree 不再触发 selected-keys，这里显式导航并关闭抽屉。
        event.stopPropagation();
        emit('select', path, backendId);
      },
    },
    option.label as string,
  );
}

function clearCache() {
  childrenCache.clear();
  loadVersion.value += 1;
}

defineExpose({ clearCache });

function renderPrefix({ option }: { option: TreeOption }) {
  if (option.isGroup) {
    return h(IconifyIcon, {
      icon: option.children?.some((c: any) => c.path)
        ? 'lucide:database'
        : 'lucide:layers',
      class: 'size-4 tree-icon',
    });
  }
  const type = rootTypeMap.value.get(option.key as string);
  const icon = type ? getLibraryIcon(type) : 'lucide:folder';
  const color = type ? getLibraryColor(type) : 'hsl(var(--warning))';
  return h(IconifyIcon, {
    icon,
    class: 'size-4 tree-icon',
    style: { color },
  });
}
</script>

<template>
  <NTree
    :data="treeData"
    :selected-keys="selectedKeys"
    :expanded-keys="expandedKeys"
    :on-load="handleLoad"
    :render-prefix="renderPrefix"
    :render-label="renderLabel"
    block-line
    :cancelable="false"
    class="file-tree"
    @update:selected-keys="handleSelect"
    @update:expanded-keys="(keys: string[]) => (expandedKeys = keys)"
  />
</template>

<style scoped>
.file-tree {
  font-size: 0.875rem;
}

.file-tree :deep(.n-tree-node) {
  --n-node-height: 2rem;
}

.file-tree :deep(.tree-icon) {
  flex-shrink: 0;
  color: hsl(var(--muted-foreground));
}
</style>

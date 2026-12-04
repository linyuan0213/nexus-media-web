<script lang="ts" setup>
import type { BackendGroup, FileItem } from '../types';

import { IconifyIcon } from '@vben/icons';

import { NDrawer, NDrawerContent, NSelect } from 'naive-ui';

import FileTree from './FileTree.vue';

interface Props {
  show: boolean;
  groups: BackendGroup[];
  backendOptions: Array<{ label: string; value: string }>;
  currentBackendId: string;
  currentPath: string;
  loadChildren: (path: string, backendId: string) => Promise<FileItem[]>;
}

defineProps<Props>();

const emit = defineEmits<{
  navigate: [path: string, backendId: string];
  switchBackend: [backendId: string];
  'update:show': [value: boolean];
}>();

function handleSelect(path: string, backendId: string) {
  emit('navigate', path, backendId);
  emit('update:show', false);
}
</script>

<template>
  <NDrawer
    :show="show"
    placement="left"
    :width="300"
    @update:show="(v: boolean) => emit('update:show', v)"
  >
    <NDrawerContent
      title="文件导航"
      closable
      body-content-class="nav-drawer-body"
    >
      <div v-if="backendOptions.length > 1" class="drawer-backend">
        <NSelect
          :value="currentBackendId"
          :options="backendOptions"
          size="small"
          @update:value="(v: string) => emit('switchBackend', v)"
        />
      </div>
      <div v-if="groups.length === 0" class="drawer-empty">
        <IconifyIcon icon="lucide:folder-open" class="size-5" />
        <span>暂无可用目录</span>
      </div>
      <FileTree
        v-else
        :groups="groups"
        :current-path="currentPath"
        :current-backend-id="currentBackendId"
        :load-children="loadChildren"
        @select="handleSelect"
      />
    </NDrawerContent>
  </NDrawer>
</template>

<style scoped>
.drawer-backend {
  margin-bottom: 0.75rem;
}

.drawer-empty {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  align-items: center;
  justify-content: center;
  padding: 3rem 1rem;
  font-size: 0.82rem;
  color: hsl(var(--muted-foreground));
}
</style>

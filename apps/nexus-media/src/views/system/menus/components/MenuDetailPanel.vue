<script lang="ts" setup>
import type { MenuItem } from '../types';

import { IconifyIcon } from '@vben/icons';

import { NButton, NPopconfirm, NTooltip } from 'naive-ui';

const props = defineProps<{ menu: MenuItem }>();
const emit = defineEmits<{
  addChild: [];
  delete: [];
  edit: [];
}>();

function isFolder(item: MenuItem) {
  return item.menu_level === 1 && !item.parent_id;
}

function isMenu(item: MenuItem) {
  return Boolean(item.component);
}
</script>

<template>
  <div
    class="rounded-xl border overflow-hidden"
    style="background: hsl(var(--card)); border-color: hsl(var(--border))"
  >
    <div
      class="flex items-center justify-between gap-3 px-4 py-4 border-b sm:px-5"
      style="border-color: hsl(var(--border))"
    >
      <div class="flex items-center min-w-0 gap-3">
        <div
          v-if="props.menu.meta?.icon || props.menu.icon"
          class="flex items-center justify-center flex-shrink-0 w-10 h-10 rounded-lg"
          style="background: hsl(var(--accent))"
        >
          <IconifyIcon
            :icon="(props.menu.meta?.icon || props.menu.icon || '') as string"
            class="size-5"
            style="color: hsl(var(--accent-foreground))"
          />
        </div>
        <div
          v-else
          class="flex items-center justify-center flex-shrink-0 w-10 h-10 rounded-lg"
          style="background: hsl(var(--muted))"
        >
          <IconifyIcon
            icon="lucide:file-text"
            class="size-5"
            style="color: hsl(var(--muted-foreground))"
          />
        </div>
        <div class="min-w-0">
          <h3
            class="text-base font-semibold truncate"
            style="color: hsl(var(--foreground))"
          >
            {{ props.menu.menu_name }}
          </h3>
          <code
            class="block text-xs truncate"
            style="color: hsl(var(--muted-foreground))"
          >
            {{ props.menu.menu_code }}
          </code>
        </div>
      </div>
      <div class="flex items-center justify-end card-action-bar">
        <NTooltip>
          <template #trigger>
            <NButton
              quaternary
              size="small"
              class="card-action"
              aria-label="编辑菜单"
              @click="emit('edit')"
            >
              <template #icon>
                <IconifyIcon icon="lucide:pencil" class="size-4" />
              </template>
            </NButton>
          </template>
          编辑
        </NTooltip>
        <NTooltip v-if="!props.menu.parent_id">
          <template #trigger>
            <NButton
              quaternary
              size="small"
              class="card-action"
              aria-label="新增子项"
              @click="emit('addChild')"
            >
              <template #icon>
                <IconifyIcon icon="lucide:plus" class="size-4" />
              </template>
            </NButton>
          </template>
          新增子项
        </NTooltip>
        <NPopconfirm @positive-click="emit('delete')">
          <template #trigger>
            <NButton
              quaternary
              size="small"
              type="error"
              class="card-action card-action--danger"
              aria-label="删除菜单"
            >
              <template #icon>
                <IconifyIcon icon="lucide:trash-2" class="size-4" />
              </template>
            </NButton>
          </template>
          确定删除「{{ props.menu.menu_name }}」吗？
        </NPopconfirm>
      </div>
    </div>

    <div class="p-4 sm:p-5">
      <div class="flex flex-wrap items-center gap-3 mb-6">
        <div
          class="flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium"
          :style="{
            background:
              props.menu.status === 1
                ? 'hsl(var(--success) / 0.1)'
                : 'hsl(var(--destructive) / 0.1)',
            color:
              props.menu.status === 1
                ? 'hsl(var(--success))'
                : 'hsl(var(--destructive))',
          }"
        >
          <span
            class="size-1.5 rounded-full"
            :class="props.menu.status === 1 ? 'bg-success' : 'bg-destructive'"
          ></span>
          {{ props.menu.status === 1 ? '已启用' : '已禁用' }}
        </div>
        <div
          v-if="props.menu.hide_in_menu === 1"
          class="flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium"
          style="
            color: hsl(var(--warning));
            background: hsl(var(--warning) / 10%);
          "
        >
          <span class="size-1.5 rounded-full bg-warning"></span>
          已隐藏
        </div>
        <div
          class="flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium"
          style="
            color: hsl(var(--accent-foreground));
            background: hsl(var(--accent));
          "
        >
          <IconifyIcon icon="lucide:layers" class="size-3" />
          {{
            isFolder(props.menu) ? '目录' : isMenu(props.menu) ? '菜单' : '按钮'
          }}
        </div>
      </div>

      <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div class="p-4 rounded-lg" style="background: hsl(var(--muted) / 40%)">
          <div class="mb-1 text-xs" style="color: hsl(var(--muted-foreground))">
            路由路径
          </div>
          <div
            class="font-mono text-sm font-medium break-all"
            style="color: hsl(var(--foreground))"
          >
            {{ props.menu.path || '-' }}
          </div>
        </div>
        <div class="p-4 rounded-lg" style="background: hsl(var(--muted) / 40%)">
          <div class="mb-1 text-xs" style="color: hsl(var(--muted-foreground))">
            组件路径
          </div>
          <div
            class="font-mono text-sm font-medium break-all"
            style="color: hsl(var(--foreground))"
          >
            {{ props.menu.component || '-' }}
          </div>
        </div>
        <div class="p-4 rounded-lg" style="background: hsl(var(--muted) / 40%)">
          <div class="mb-1 text-xs" style="color: hsl(var(--muted-foreground))">
            排序权重
          </div>
          <div
            class="text-sm font-medium"
            style="color: hsl(var(--foreground))"
          >
            {{ props.menu.sort_order }}
          </div>
        </div>
        <div class="p-4 rounded-lg" style="background: hsl(var(--muted) / 40%)">
          <div class="mb-1 text-xs" style="color: hsl(var(--muted-foreground))">
            菜单级别
          </div>
          <div
            class="text-sm font-medium"
            style="color: hsl(var(--foreground))"
          >
            {{ props.menu.menu_level === 1 ? '一级菜单' : '二级菜单' }}
          </div>
        </div>
      </div>

      <div
        v-if="props.menu.permission_code"
        class="p-4 mt-4 rounded-lg"
        style="background: hsl(var(--muted) / 40%)"
      >
        <div class="mb-1 text-xs" style="color: hsl(var(--muted-foreground))">
          权限码
        </div>
        <div
          class="font-mono text-sm font-medium break-all"
          style="color: hsl(var(--foreground))"
        >
          {{ props.menu.permission_code }}
        </div>
      </div>
    </div>
  </div>
</template>

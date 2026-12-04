<script lang="ts" setup>
import type { TreeOption } from 'naive-ui';

import type { MenuItem } from './types';

import { computed, h, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';

import { IconifyIcon } from '@vben/icons';
import { useAccessStore, useUserStore } from '@vben/stores';

import { useMediaQuery } from '@vueuse/core';
import {
  NButton,
  NCollapse,
  NCollapseItem,
  NDrawer,
  NDrawerContent,
  NForm,
  NFormItem,
  NInput,
  NInputNumber,
  NModal,
  NSelect,
  NSpace,
  NSpin,
  NSwitch,
  NTree,
} from 'naive-ui';

import { message } from '#/adapter/naive';
import {
  createMenuApi,
  deleteMenuApi,
  getAllMenusForManagementApi,
  resetMenusApi,
  updateMenuApi,
  updateMenuSortApi,
} from '#/api';
import EmptyState from '#/components/empty/EmptyState.vue';
import PageHeader from '#/components/page/PageHeader.vue';
import { generateAccess } from '#/router/access';
import { accessRoutes } from '#/router/routes';

import MenuDetailPanel from './components/MenuDetailPanel.vue';

const menus = ref<MenuItem[]>([]);
const loading = ref(false);
const drawerShow = ref(false);
const drawerTitle = ref('');
const editingMenu = ref<Partial<MenuItem> & { parent_id?: number | string }>(
  {},
);
const selectedMenu = ref<MenuItem | null>(null);
const selectedKeys = ref<string[]>([]);
const isMobile = useMediaQuery('(max-width: 1023px)');
const detailDrawerShow = ref(false);

const treeData = computed(() => buildTree(menus.value));

function buildTree(items: MenuItem[], parentId?: number): TreeOption[] {
  return items
    .filter((item) => item.parent_id === parentId)
    .toSorted((a, b) => a.sort_order - b.sort_order)
    .map((item) => ({
      key: String(item.id),
      label: item.menu_name,
      children: buildTree(items, item.id),
      menu: item as any,
    }));
}

function flattenTree(nodes: any[], result: MenuItem[] = []): MenuItem[] {
  for (const node of nodes) {
    const { children, ...rest } = node;
    result.push({
      ...rest,
      parent_id: rest.parent_id ?? undefined,
    } as MenuItem);
    if (children?.length) flattenTree(children, result);
  }
  return result;
}

async function fetchData() {
  loading.value = true;
  try {
    const res = await getAllMenusForManagementApi();
    menus.value = flattenTree(res as unknown as any[]);
    if (selectedMenu.value) {
      selectedMenu.value =
        menus.value.find((m) => m.id === selectedMenu.value!.id) || null;
    }
  } finally {
    loading.value = false;
  }
}

function handleAdd(parentId?: number) {
  detailDrawerShow.value = false;
  editingMenu.value = {
    id: 0,
    menu_name: '',
    menu_code: '',
    parent_id: parentId as any,
    path: '',
    icon: '',
    component: '',
    sort_order: 0,
    menu_level: parentId ? 2 : 1,
    status: 1,
    hide_in_menu: 0,
    keep_alive: 1,
  };
  drawerTitle.value = '新增菜单';
  drawerShow.value = true;
}

function handleEdit(menu: MenuItem) {
  detailDrawerShow.value = false;
  editingMenu.value = {
    ...menu,
    parent_id: menu.parent_id as any,
  };
  drawerTitle.value = '编辑菜单';
  drawerShow.value = true;
}

const router = useRouter();

async function refreshSidebarMenus() {
  const accessStore = useAccessStore();
  const userStore = useUserStore();
  const userInfo = userStore.userInfo;
  if (!userInfo) return;
  accessStore.setIsAccessChecked(false);
  const { accessibleMenus, accessibleRoutes } = await generateAccess({
    roles: userInfo.roles ?? [],
    router,
    routes: accessRoutes,
  });
  accessStore.setAccessMenus(accessibleMenus);
  accessStore.setAccessRoutes(accessibleRoutes);
  accessStore.setIsAccessChecked(true);
}

async function handleSave() {
  const data = editingMenu.value;
  if (!data.menu_name || !data.menu_code) return;
  const payload = {
    ...data,
    parent_id: data.parent_id ? Number(data.parent_id) : undefined,
    sort_order: Number(data.sort_order) || 0,
  };
  await (data.id
    ? updateMenuApi(payload as any)
    : createMenuApi(payload as any));
  drawerShow.value = false;
  await fetchData();
  await refreshSidebarMenus();
}

async function handleDelete(id: number) {
  await deleteMenuApi(id);
  detailDrawerShow.value = false;
  selectedMenu.value = null;
  selectedKeys.value = [];
  await fetchData();
  await refreshSidebarMenus();
}

const resetModalShow = ref(false);

async function confirmReset() {
  await resetMenusApi();
  selectedMenu.value = null;
  selectedKeys.value = [];
  await fetchData();
  await refreshSidebarMenus();
  message.success('菜单已重置为默认');
}

watch(selectedKeys, (keys) => {
  if (keys.length > 0) {
    const id = Number(keys[0]);
    selectedMenu.value = menus.value.find((m) => m.id === id) || null;
  } else {
    selectedMenu.value = null;
  }
  if (isMobile.value && selectedMenu.value) {
    detailDrawerShow.value = true;
  }
});

function getParentOptions(): { label: string; value: string }[] {
  const options = menus.value
    .filter((m) => !m.parent_id)
    .map((m) => ({ label: m.menu_name, value: String(m.id) }));
  return [{ label: '顶级菜单', value: '' }, ...options];
}

// ---------- 拖拽排序 ----------

/** 在树中查找指定 key 的节点所在的兄弟数组和索引 */
function findSiblingsAndIndex(
  key: string,
  nodes: TreeOption[],
): [null, null] | [TreeOption[], number] {
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    if (!node) continue;
    if (node.key === key) return [nodes, i];
    if (node.children) {
      const result = findSiblingsAndIndex(key, node.children);
      if (result[0] !== null) return result;
    }
  }
  return [null, null];
}

/** 从树中移除指定节点（包含其子树），返回被移除的节点 */
function removeNodeByKey(nodes: TreeOption[], key: string): null | TreeOption {
  const [siblings, index] = findSiblingsAndIndex(key, nodes);
  if (siblings !== null && index !== null) {
    return siblings.splice(index, 1)[0] ?? null;
  }
  return null;
}

/** 根据 dropPosition 把节点插入到目标位置 */
function insertNodeToTree(
  tree: TreeOption[],
  targetKey: string,
  node: TreeOption,
  dropPosition: 'after' | 'before' | 'inside',
) {
  if (dropPosition === 'inside') {
    const [siblings] = findSiblingsAndIndex(targetKey, tree);
    if (siblings) {
      const target = siblings.find((n) => n.key === targetKey);
      if (target) {
        if (!target.children) target.children = [];
        target.children.push(node);
      }
    }
  } else {
    const [siblings, index] = findSiblingsAndIndex(targetKey, tree);
    if (siblings !== null && index !== null) {
      const insertIndex = dropPosition === 'before' ? index : index + 1;
      siblings.splice(insertIndex, 0, node);
    }
  }
}

/** 先序遍历树，重新分配 parent_id 和 sort_order */
function traverseAndAssign(
  nodes: TreeOption[],
  parentId: number | undefined,
  startOrder: number,
): Array<{ id: number; parent_id: number | undefined; sort_order: number }> {
  const updates: Array<{
    id: number;
    parent_id: number | undefined;
    sort_order: number;
  }> = [];
  let order = startOrder;
  for (const node of nodes) {
    const menu = node.menu as MenuItem;
    menu.parent_id = parentId;
    menu.sort_order = order;
    updates.push({ id: menu.id, sort_order: order, parent_id: parentId });
    order++;
    if (node.children && node.children.length > 0) {
      const childUpdates = traverseAndAssign(node.children, menu.id, order);
      updates.push(...childUpdates);
      order += childUpdates.length;
    }
  }
  return updates;
}

/** 深拷贝树数据（用于拖拽时修改） */
function cloneTree(nodes: TreeOption[]): TreeOption[] {
  return nodes.map((node) => ({
    ...node,
    children: node.children ? cloneTree(node.children) : undefined,
  }));
}

async function handleDrop(info: {
  dragNode: TreeOption;
  dropPosition: 'after' | 'before' | 'inside' | number;
  node: TreeOption;
}) {
  const { node, dragNode } = info;
  if (dragNode.key === node.key) return;

  // Naive UI 某些版本 dropPosition 是 number：-1=before, 0=inside, 1=after
  let dropPosition: 'after' | 'before' | 'inside';
  if (typeof info.dropPosition === 'number') {
    if (info.dropPosition === -1) dropPosition = 'before';
    else if (info.dropPosition === 1) dropPosition = 'after';
    else dropPosition = 'inside';
  } else {
    dropPosition = info.dropPosition;
  }

  // 深拷贝当前树并修改结构
  const newTree = cloneTree(treeData.value);
  const removed = removeNodeByKey(newTree, dragNode.key as string);
  if (!removed) return;

  insertNodeToTree(newTree, node.key as string, removed, dropPosition);

  // 重新分配 sort_order / parent_id
  const updates = traverseAndAssign(newTree, undefined, 0);

  // 提交到后端
  loading.value = true;
  try {
    await updateMenuSortApi(updates);
    await fetchData();
    await refreshSidebarMenus();
  } finally {
    loading.value = false;
  }
}

/** 树节点渲染：纯展示，操作统一在右侧面板 */
function renderTreeLabel({
  option,
  selected,
}: {
  option: TreeOption;
  selected: boolean;
}) {
  const item = option.menu as MenuItem;
  const icon = item.meta?.icon || item.icon;
  const isDisabled = item.status === 0;
  return h(
    'div',
    {
      class: `flex items-center gap-2 min-w-0 cursor-pointer select-none py-0.5 px-1.5 rounded-md transition-colors ${selected ? 'bg-primary/10' : ''}`,
      onClick: (event: MouseEvent) => {
        event.stopPropagation();
        selectedKeys.value = [String(item.id)];
        selectedMenu.value = item;
        if (isMobile.value) detailDrawerShow.value = true;
      },
    },
    [
      icon
        ? h(IconifyIcon, {
            icon,
            class: 'size-[18px] flex-shrink-0',
            style: `color: ${isDisabled ? 'hsl(var(--muted-foreground) / 0.4)' : selected ? 'hsl(var(--primary))' : 'hsl(var(--muted-foreground))'}`,
          })
        : h('span', { class: 'size-[18px] flex-shrink-0' }),
      h(
        'span',
        {
          class: 'truncate text-sm',
          style: `color: ${isDisabled ? 'hsl(var(--muted-foreground) / 0.5)' : selected ? 'hsl(var(--primary))' : 'hsl(var(--foreground))'}`,
        },
        item.menu_name,
      ),
    ],
  );
}

onMounted(fetchData);
</script>

<template>
  <div class="p-4" style="background: hsl(var(--background))">
    <PageHeader title="菜单管理" subtitle="管理系统菜单结构、路由及权限">
      <template #actions>
        <NButton @click="resetModalShow = true">
          <template #icon>
            <IconifyIcon icon="lucide:rotate-ccw" class="size-4" />
          </template>
          重置菜单
        </NButton>
        <NButton type="primary" @click="handleAdd()">
          <template #icon>
            <IconifyIcon icon="lucide:plus" class="size-4" />
          </template>
          新增菜单
        </NButton>
      </template>
    </PageHeader>

    <NSpin :show="loading">
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 mt-5">
        <!-- 左侧菜单树 -->
        <div class="lg:col-span-4">
          <div
            class="rounded-xl border overflow-hidden"
            style="
              background: hsl(var(--card));
              border-color: hsl(var(--border));
            "
          >
            <div
              class="flex items-center justify-between px-4 py-3 border-b"
              style="border-color: hsl(var(--border))"
            >
              <span
                class="text-sm font-semibold"
                style="color: hsl(var(--foreground))"
              >
                菜单结构
              </span>
              <span class="text-xs" style="color: hsl(var(--muted-foreground))">
                共 {{ menus.length }} 项
                <template v-if="isMobile"> · 点击查看</template>
              </span>
            </div>
            <div class="p-2">
              <NTree
                v-if="treeData.length > 0"
                v-model:selected-keys="selectedKeys"
                :data="treeData"
                selectable
                block-line
                draggable
                :render-label="renderTreeLabel"
                @drop="handleDrop"
              />
              <EmptyState v-else title="暂无菜单" />
            </div>
          </div>
        </div>

        <!-- 右侧详情（桌面端） -->
        <div v-if="!isMobile" class="lg:col-span-8">
          <MenuDetailPanel
            v-if="selectedMenu"
            :menu="selectedMenu"
            @add-child="handleAdd(selectedMenu.id)"
            @delete="handleDelete(selectedMenu.id)"
            @edit="handleEdit(selectedMenu)"
          />

          <!-- 空状态 -->
          <div
            v-else
            class="rounded-xl border flex flex-col items-center justify-center py-20"
            style="
              background: hsl(var(--card));
              border-color: hsl(var(--border));
            "
          >
            <div
              class="w-16 h-16 rounded-full flex items-center justify-center mb-4"
              style="background: hsl(var(--muted))"
            >
              <IconifyIcon
                icon="lucide:menu"
                class="size-8"
                style="color: hsl(var(--muted-foreground))"
              />
            </div>
            <p class="text-sm" style="color: hsl(var(--muted-foreground))">
              请在左侧选择菜单查看详情
            </p>
          </div>
        </div>
      </div>
    </NSpin>

    <!-- 移动端菜单详情抽屉 -->
    <NDrawer
      v-model:show="detailDrawerShow"
      :width="isMobile ? '92%' : 480"
      placement="right"
      :trap-focus="false"
    >
      <NDrawerContent title="菜单详情" closable :native-scrollbar="false">
        <MenuDetailPanel
          v-if="selectedMenu"
          :menu="selectedMenu"
          @add-child="handleAdd(selectedMenu.id)"
          @delete="handleDelete(selectedMenu.id)"
          @edit="handleEdit(selectedMenu)"
        />
        <template #footer>
          <NSpace justify="end">
            <NButton @click="detailDrawerShow = false">关闭</NButton>
            <NButton
              type="primary"
              @click="selectedMenu && handleEdit(selectedMenu)"
            >
              <template #icon>
                <IconifyIcon icon="lucide:pencil" class="size-4" />
              </template>
              编辑菜单
            </NButton>
          </NSpace>
        </template>
      </NDrawerContent>
    </NDrawer>

    <!-- 编辑抽屉 -->
    <NDrawer
      v-model:show="drawerShow"
      :width="isMobile ? '100%' : 480"
      placement="right"
      :trap-focus="false"
    >
      <NDrawerContent :title="drawerTitle" :native-scrollbar="false">
        <NForm label-placement="top" size="medium">
          <!-- 基本信息 -->
          <NFormItem label="菜单名称" required>
            <NInput
              v-model:value="editingMenu.menu_name"
              placeholder="如：资源搜索"
            />
          </NFormItem>

          <NFormItem label="菜单代码" required>
            <NInput
              v-model:value="editingMenu.menu_code"
              placeholder="PascalCase，如 MediaSearch"
            />
          </NFormItem>

          <NFormItem label="父菜单">
            <NSelect
              v-model:value="editingMenu.parent_id"
              :options="getParentOptions()"
              clearable
              placeholder="不选则为顶级菜单"
            />
          </NFormItem>

          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <NFormItem label="路由路径">
              <NInput
                v-model:value="editingMenu.path"
                placeholder="如 media/search"
              />
            </NFormItem>
            <NFormItem label="组件">
              <NInput
                v-model:value="editingMenu.component"
                placeholder="如 /media/search/index"
              />
            </NFormItem>
          </div>

          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <NFormItem label="图标">
              <div class="flex items-center gap-2">
                <NInput
                  v-model:value="editingMenu.icon"
                  placeholder="lucide:xxx"
                  class="flex-1"
                />
                <div
                  v-if="editingMenu.icon"
                  class="w-9 h-9 rounded-lg border flex items-center justify-center flex-shrink-0"
                  style="border-color: hsl(var(--border))"
                >
                  <IconifyIcon :icon="editingMenu.icon" class="size-5" />
                </div>
              </div>
            </NFormItem>
            <NFormItem label="排序">
              <NInputNumber
                v-model:value="editingMenu.sort_order"
                :min="0"
                class="w-full"
              />
            </NFormItem>
          </div>

          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <NFormItem label="显示菜单">
              <NSwitch
                v-model:value="editingMenu.hide_in_menu"
                :checked-value="0"
                :unchecked-value="1"
              >
                <template #checked>显示</template>
                <template #unchecked>隐藏</template>
              </NSwitch>
            </NFormItem>
            <NFormItem label="状态">
              <NSwitch
                v-model:value="editingMenu.status"
                :checked-value="1"
                :unchecked-value="0"
              >
                <template #checked>启用</template>
                <template #unchecked>禁用</template>
              </NSwitch>
            </NFormItem>
            <NFormItem label="标签页缓存">
              <NSwitch
                v-model:value="editingMenu.keep_alive"
                :checked-value="1"
                :unchecked-value="0"
              >
                <template #checked>开启</template>
                <template #unchecked>关闭</template>
              </NSwitch>
            </NFormItem>
          </div>

          <!-- 高级设置折叠 -->
          <NCollapse class="mt-2">
            <NCollapseItem title="高级配置">
              <NFormItem label="权限码">
                <NInput
                  v-model:value="editingMenu.permission_code"
                  placeholder="如 search:view"
                />
              </NFormItem>
              <NFormItem label="重定向">
                <NInput
                  v-model:value="editingMenu.redirect"
                  placeholder="重定向路径"
                />
              </NFormItem>
            </NCollapseItem>
          </NCollapse>
        </NForm>

        <template #footer>
          <NSpace justify="end">
            <NButton @click="drawerShow = false">取消</NButton>
            <NButton type="primary" @click="handleSave">
              <template #icon>
                <IconifyIcon icon="lucide:check" class="size-4" />
              </template>
              保存
            </NButton>
          </NSpace>
        </template>
      </NDrawerContent>
    </NDrawer>

    <!-- 重置菜单确认 -->
    <NModal
      v-model:show="resetModalShow"
      preset="dialog"
      type="warning"
      title="重置菜单"
      positive-text="确认重置"
      negative-text="取消"
      @positive-click="confirmReset"
    >
      <div class="text-sm" style="color: hsl(var(--muted-foreground))">
        <p>确定要将菜单重置为初始状态吗？此操作将：</p>
        <ul class="mt-2 list-disc pl-5 space-y-1">
          <li>把内置菜单的名称、图标、排序、层级、显隐等恢复为默认</li>
          <li>恢复此前被删除的内置菜单</li>
          <li>保留你自建的菜单与插件菜单</li>
        </ul>
      </div>
    </NModal>
  </div>
</template>

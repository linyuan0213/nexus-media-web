<script lang="ts" setup>
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';

import { IconifyIcon } from '@vben/icons';
import { useAccessStore, useUserStore } from '@vben/stores';

import { NButton, NCheckbox, NPopconfirm, NSpin, NSwitch } from 'naive-ui';

import {
  disablePluginApi,
  enablePluginApi,
  getPluginsApi,
  reloadPluginApi,
  runPluginApi,
  uninstallPluginApi,
} from '#/api/modules/plugin_framework';
import PageHeader from '#/components/page/PageHeader.vue';
import PluginCard from '#/components/plugin/PluginCard.vue';
import PluginPage from '#/components/plugin/PluginPage.vue';
import PluginState from '#/components/plugin/PluginState.vue';
import {
  forcePluginFrontendRefresh,
  loadAllPluginFrontends,
  resetPluginLoadedFlag,
  unloadPluginFrontend,
} from '#/plugin-framework/loader';
import { generateAccess } from '#/router/access';
import { accessRoutes } from '#/router/routes';
import { useAppNotification } from '#/utils/notify';

import PluginConfigModal from './components/PluginConfigModal.vue';
import PluginLogDrawer from './components/PluginLogDrawer.vue';

const notification = useAppNotification();
const router = useRouter();

const loading = ref(false);
const plugins = ref<any[]>([]);
const viewMode = ref<'grid' | 'list'>('grid');
const statusFilter = ref<'all' | 'disabled' | 'enabled'>('all');
const activePlugin = ref<any>(null);
const configShow = ref(false);
const logShow = ref(false);
const logPluginId = ref('');
const purgePluginData = ref(false);

const statusOptions = [
  { key: 'all', label: '全部', icon: 'lucide:layers-3' },
  { key: 'enabled', label: '已启用', icon: 'lucide:circle-check' },
  { key: 'disabled', label: '已禁用', icon: 'lucide:circle-pause' },
] as const;

const installedPlugins = computed(() => {
  let result = plugins.value.filter((p) => p.installed || p.enabled);
  if (statusFilter.value === 'enabled') {
    result = result.filter((p) => p.enabled);
  } else if (statusFilter.value === 'disabled') {
    result = result.filter((p) => !p.enabled);
  }
  return result;
});

function sourceTone(plugin: any): 'builtin' | 'private' | 'public' {
  if (plugin.is_builtin) return 'builtin';
  if (plugin.visibility === 'private') return 'private';
  return 'public';
}

function sourceLabel(plugin: any): string {
  if (plugin.is_builtin) return '内置';
  if (plugin.visibility === 'private') return '私有';
  return '公共';
}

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
  resetPluginLoadedFlag();
  loadAllPluginFrontends().catch((error) =>
    console.error('[PluginPage] 重新加载插件路由失败:', error),
  );
}

async function fetchPlugins() {
  loading.value = true;
  try {
    plugins.value = await getPluginsApi();
  } catch (error: any) {
    notification.error('获取插件列表失败', {
      description: error?.message || '',
    });
  } finally {
    loading.value = false;
  }
}

async function handleToggle(plugin: any) {
  try {
    if (plugin.enabled) {
      await disablePluginApi(plugin.id);
      notification.success(`${plugin.name} 已禁用`);
    } else {
      await enablePluginApi(plugin.id);
      notification.success(`${plugin.name} 已启用`);
    }
    if (!plugin.enabled) {
      forcePluginFrontendRefresh(plugin.id, plugin.version);
    } else {
      unloadPluginFrontend(plugin.id);
    }
    await fetchPlugins();
    await refreshSidebarMenus();
  } catch (error: any) {
    notification.error('操作失败', { description: error?.message || '' });
  }
}

async function handleUninstall(plugin: any) {
  try {
    await uninstallPluginApi(plugin.id, purgePluginData.value);
    purgePluginData.value = false;
    notification.success(`${plugin.name} 已卸载`);
    unloadPluginFrontend(plugin.id);
    await fetchPlugins();
    await refreshSidebarMenus();
  } catch (error: any) {
    notification.error('卸载失败', { description: error?.message || '' });
  }
}

async function handleRun(plugin: any) {
  try {
    await runPluginApi(plugin.id);
    notification.success(`${plugin.name} 运行任务已启动`);
  } catch (error: any) {
    notification.error('运行失败', { description: error?.message || '' });
  }
}

async function handleReload(plugin: any) {
  try {
    await reloadPluginApi(plugin.id);
    unloadPluginFrontend(plugin.id);
    forcePluginFrontendRefresh(plugin.id, plugin.version);
    await fetchPlugins();
    await refreshSidebarMenus();
    notification.success(`${plugin.name} 已重载`);
  } catch (error: any) {
    notification.error('重载失败', { description: error?.message || '' });
  }
}

function openConfig(plugin: any) {
  activePlugin.value = plugin;
  configShow.value = true;
}

function openLogs(pluginId: string) {
  logPluginId.value = pluginId;
  logShow.value = true;
}

onMounted(fetchPlugins);
</script>

<template>
  <PluginPage class="plugin-catalog-page">
    <PageHeader
      class="stacked-mobile-header"
      title="已安装插件"
      subtitle="管理扩展能力、运行状态与插件配置"
    >
      <template #actions>
        <div class="installed-controls">
          <div class="plugin-segmented" aria-label="插件状态筛选">
            <button
              v-for="opt in statusOptions"
              :key="opt.key"
              type="button"
              class="plugin-segmented__item"
              :class="{ 'is-active': statusFilter === opt.key }"
              :aria-pressed="statusFilter === opt.key"
              @click="statusFilter = opt.key"
            >
              <IconifyIcon :icon="opt.icon" />
              <span>{{ opt.label }}</span>
            </button>
          </div>

          <div class="plugin-view-switch" aria-label="插件视图模式">
            <button
              type="button"
              class="plugin-icon-button"
              :class="{ 'is-active': viewMode === 'grid' }"
              aria-label="网格视图"
              title="网格视图"
              :aria-pressed="viewMode === 'grid'"
              @click="viewMode = 'grid'"
            >
              <IconifyIcon icon="lucide:layout-grid" />
            </button>
            <button
              type="button"
              class="plugin-icon-button"
              :class="{ 'is-active': viewMode === 'list' }"
              aria-label="列表视图"
              title="列表视图"
              :aria-pressed="viewMode === 'list'"
              @click="viewMode = 'list'"
            >
              <IconifyIcon icon="lucide:list" />
            </button>
          </div>
        </div>
      </template>
    </PageHeader>

    <NSpin :show="loading">
      <div
        v-if="installedPlugins.length > 0"
        :class="
          viewMode === 'grid'
            ? 'plugin-grid plugin-grid--entries'
            : 'plugin-list plugin-list--installed'
        "
      >
        <PluginCard
          v-for="plugin in installedPlugins"
          :key="plugin.id"
          class="plugin-entry-card installed-card"
          interactive
          :active="plugin.enabled"
          :disabled="!plugin.enabled"
          :variant="viewMode"
          :title="plugin.name"
          :icon="plugin.icon"
          :version="plugin.version"
          :description="plugin.description"
          :tags="plugin.tags || []"
          :source="sourceTone(plugin)"
          :source-label="sourceLabel(plugin)"
          :meta="plugin.author || ''"
        >
          <template #status>
            <div class="plugin-toggle">
              <span
                class="plugin-toggle__label"
                :class="{ 'is-on': plugin.enabled }"
              >
                {{ plugin.enabled ? '已启用' : '已禁用' }}
              </span>
              <NSwitch
                :value="plugin.enabled"
                size="small"
                :aria-label="`${plugin.enabled ? '禁用' : '启用'}${plugin.name}`"
                @update:value="handleToggle(plugin)"
              />
            </div>
          </template>

          <template #footer>
            <div class="plugin-card__actions">
              <NButton
                v-if="plugin.has_config !== false"
                size="tiny"
                secondary
                @click="openConfig(plugin)"
              >
                <template #icon>
                  <IconifyIcon icon="lucide:settings-2" />
                </template>
                配置
              </NButton>
              <NButton size="tiny" secondary @click="openLogs(plugin.id)">
                <template #icon>
                  <IconifyIcon icon="lucide:file-text" />
                </template>
                日志
              </NButton>
              <NButton
                v-if="plugin.enabled && plugin.supports_run"
                size="tiny"
                secondary
                @click="handleRun(plugin)"
              >
                <template #icon>
                  <IconifyIcon icon="lucide:play" />
                </template>
                运行
              </NButton>
              <NButton
                v-if="plugin.enabled"
                size="tiny"
                secondary
                @click="handleReload(plugin)"
              >
                <template #icon>
                  <IconifyIcon icon="lucide:refresh-cw" />
                </template>
                重载
              </NButton>
              <NPopconfirm @positive-click="handleUninstall(plugin)">
                <template #trigger>
                  <NButton
                    size="tiny"
                    quaternary
                    type="error"
                    class="plugin-card__danger"
                    title="卸载插件"
                    :aria-label="`卸载${plugin.name}`"
                  >
                    <template #icon>
                      <IconifyIcon icon="lucide:trash-2" />
                    </template>
                  </NButton>
                </template>
                <div class="flex flex-col gap-2">
                  <span>
                    {{
                      plugin.is_builtin
                        ? '内置插件卸载后可在插件市场重新安装，确认卸载'
                        : '确认卸载'
                    }}
                    {{ plugin.name }}？
                  </span>
                  <NCheckbox
                    v-if="!plugin.is_builtin"
                    v-model:checked="purgePluginData"
                    size="small"
                  >
                    同时删除插件数据（Cookie/Token/缓存/日志）
                  </NCheckbox>
                </div>
              </NPopconfirm>
            </div>
          </template>
        </PluginCard>
      </div>

      <PluginState
        v-else
        title="暂无已安装插件"
        description="从插件市场发现扩展能力，安装后即可在这里管理与运行。"
      >
        <template #actions>
          <NButton
            size="small"
            type="primary"
            @click="router.push('/plugin/market')"
          >
            <template #icon>
              <IconifyIcon icon="lucide:store" />
            </template>
            前往插件市场
          </NButton>
        </template>
      </PluginState>
    </NSpin>

    <PluginConfigModal
      v-model:show="configShow"
      :plugin="activePlugin"
      @saved="fetchPlugins"
    />
    <PluginLogDrawer v-model:show="logShow" :plugin-id="logPluginId" />
    <RouterView />
  </PluginPage>
</template>

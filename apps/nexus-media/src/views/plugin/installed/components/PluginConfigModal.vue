<script lang="ts" setup>
import { computed, ref, watch } from 'vue';

import { IconifyIcon } from '@vben/icons';

import {
  NButton,
  NForm,
  NFormItem,
  NInput,
  NInputNumber,
  NModal,
  NSelect,
  NSpin,
  NSwitch,
  NTooltip,
} from 'naive-ui';

import { getDownloadersSimpleApi } from '#/api/modules/download';
import { getLibraryServersApi } from '#/api/modules/media';
import {
  getPluginConfigApi,
  savePluginConfigApi,
} from '#/api/modules/plugin_framework';
import { getSitesApi, testIndexerProviderApi } from '#/api/modules/site';
import { useAppNotification } from '#/utils/notify';

const props = defineProps<{
  plugin: any;
  show: boolean;
}>();

const emit = defineEmits(['update:show', 'saved']);

const notification = useAppNotification();
const loading = ref(false);
const saving = ref(false);
const testing = ref(false);
const config = ref<Record<string, any>>({});
const fields = ref<any[]>([]);
const siteOptions = ref<{ label: string; value: string }[]>([]);
const downloaderOptions = ref<{ label: string; value: string }[]>([]);
const mediaServerOptions = ref<{ label: string; value: string }[]>([]);

const visible = computed({
  get: () => props.show,
  set: (v) => emit('update:show', v),
});

async function loadConfig() {
  if (!props.plugin?.id) return;
  loading.value = true;
  try {
    const [res, sitesRes, dlRes, mediaServersRes] = await Promise.all([
      getPluginConfigApi(props.plugin.id),
      getSitesApi({ basic: true, source: 'builtin' }),
      getDownloadersSimpleApi().catch(() => []),
      getLibraryServersApi().catch(() => []),
    ]);
    config.value = res?.config || {};
    fields.value = res?.fields || [];
    siteOptions.value = (sitesRes || [])
      .filter((s: any) => !s.public)
      .map((s: any) => ({
        label: s.name,
        value: String(s.id),
        source: s.source,
      }));
    downloaderOptions.value = ((dlRes as any) || []).map((d: any) => ({
      label: d.name,
      value: String(d.id),
    }));
    mediaServerOptions.value = ((mediaServersRes as any) || []).map(
      (server: any) => ({
        label: `${server.name}（${server.type}）`,
        value: String(server.id),
      }),
    );
    for (const field of fields.value) {
      const value = config.value[field.key];
      if (
        (value === undefined || value === null || value === '') &&
        field.default !== undefined
      ) {
        config.value[field.key] = Array.isArray(field.default)
          ? [...field.default]
          : field.default;
      }
    }
    // multi_select 字段兼容旧数据（逗号分隔的字符串转数组）
    for (const field of fields.value) {
      if (field.type === 'multi_select') {
        const val = config.value[field.key];
        if (typeof val === 'string' && val) {
          config.value[field.key] = val.split(',').filter(Boolean);
        } else if (!Array.isArray(val)) {
          config.value[field.key] = [];
        }
      }
    }
  } catch (error: any) {
    notification.error('加载配置失败', { description: error?.message || '' });
  } finally {
    loading.value = false;
  }
}

const visibleFields = computed(() =>
  fields.value.filter((field: any) => {
    const rule = field.show_if;
    if (!rule?.key) return true;
    const current = config.value[rule.key];
    if (Array.isArray(rule.value)) {
      return rule.value.map(String).includes(String(current));
    }
    return String(current) === String(rule.value);
  }),
);

const isIndexerPlugin = computed(() =>
  fields.value.some((field) => field.key === 'base_url'),
);

async function handleTest() {
  const baseUrl = String(config.value.base_url || '').trim();
  if (!baseUrl) {
    notification.warning('请先填写索引器地址');
    return;
  }
  testing.value = true;
  try {
    const result = await testIndexerProviderApi({
      base_url: baseUrl,
      token: config.value.token || undefined,
      timeout: Number(config.value.timeout || 30),
    });
    notification.success(
      `连接正常：${result.name}，${result.sites?.length || 0} 个站点`,
    );
  } catch (error: any) {
    notification.error('连接失败', { description: error?.message || '' });
  } finally {
    testing.value = false;
  }
}

async function handleSave() {
  if (!props.plugin?.id) return;
  saving.value = true;
  try {
    await savePluginConfigApi(props.plugin.id, config.value);
    notification.success('保存成功');
    emit('saved');
    visible.value = false;
  } catch (error: any) {
    notification.error('保存失败', { description: error?.message || '' });
  } finally {
    saving.value = false;
  }
}

function resolveOptions(field: any) {
  if (field.source === 'sites') {
    let opts = siteOptions.value;
    if (field.source_filter === 'builtin') {
      opts = opts.filter((s: any) => s.source === 'builtin');
    }
    return opts;
  }
  if (field.source === 'downloaders') {
    return downloaderOptions.value;
  }
  if (field.source === 'media_servers') {
    if (field.type === 'multi_select') return mediaServerOptions.value;
    return [
      { label: '默认实例 / 按目录或画像路由', value: '' },
      ...mediaServerOptions.value,
    ];
  }
  return field.options || [];
}

watch(
  () => props.show,
  (v) => {
    if (v) loadConfig();
  },
);
</script>

<template>
  <NModal
    v-model:show="visible"
    :title="`${plugin?.name || '插件'} 配置`"
    preset="card"
    class="w-full max-w-lg"
  >
    <NSpin :show="loading">
      <div
        v-if="!loading && fields.length === 0"
        class="flex flex-col items-center justify-center gap-2 py-10 text-center"
      >
        <IconifyIcon
          icon="lucide:settings"
          class="size-8 text-muted-foreground"
        />
        <span class="text-sm text-muted-foreground">该插件无需配置</span>
      </div>
      <NForm v-else label-placement="left" :label-width="120">
        <template v-for="field in visibleFields" :key="field.key">
          <NFormItem>
            <template #label>
              <NTooltip v-if="field.help" trigger="hover">
                <template #trigger>
                  <span
                    class="cursor-help border-b border-dashed border-muted-foreground/50"
                    >{{ field.label }}</span
                  >
                </template>
                <div class="max-w-xs whitespace-normal text-xs">
                  {{ field.help }}
                </div>
              </NTooltip>
              <span v-else>{{ field.label }}</span>
            </template>

            <!-- switch -->
            <NSwitch
              v-if="field.type === 'switch'"
              v-model:value="config[field.key]"
            />

            <!-- input -->
            <NInput
              v-else-if="field.type === 'input' || field.type === 'text'"
              v-model:value="config[field.key]"
              :placeholder="field.placeholder"
            />

            <!-- password -->
            <NInput
              v-else-if="field.type === 'password'"
              v-model:value="config[field.key]"
              type="password"
              :placeholder="field.placeholder"
            />

            <!-- textarea -->
            <NInput
              v-else-if="field.type === 'textarea'"
              v-model:value="config[field.key]"
              type="textarea"
              :rows="4"
              :placeholder="field.placeholder"
            />

            <!-- number -->
            <NInputNumber
              v-else-if="field.type === 'number'"
              v-model:value="config[field.key]"
            />

            <!-- select -->
            <NSelect
              v-else-if="
                field.type === 'select' || field.type === 'multi_select'
              "
              v-model:value="config[field.key]"
              :options="resolveOptions(field)"
              :multiple="field.type === 'multi_select'"
            />

            <!-- cron -->
            <NInput
              v-else-if="field.type === 'cron'"
              v-model:value="config[field.key]"
              placeholder="0 8 * * *"
            >
              <template #suffix>
                <span class="text-xs text-muted-foreground">Cron</span>
              </template>
            </NInput>
          </NFormItem>
        </template>
      </NForm>
    </NSpin>

    <template #footer>
      <div class="flex justify-end gap-2">
        <NButton @click="visible = false">
          {{ fields.length === 0 ? '关闭' : '取消' }}
        </NButton>
        <NButton v-if="isIndexerPlugin" :loading="testing" @click="handleTest">
          测试连接
        </NButton>
        <NButton
          v-if="fields.length > 0"
          type="primary"
          :loading="saving"
          @click="handleSave"
        >
          保存
        </NButton>
      </div>
    </template>
  </NModal>
</template>

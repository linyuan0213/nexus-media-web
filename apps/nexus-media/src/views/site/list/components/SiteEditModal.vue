<script lang="ts" setup>
import type { SiteDefinition, SiteForm, SiteItem } from '../types';

import { computed, ref, watch } from 'vue';

import { IconifyIcon } from '@vben/icons';

import {
  NAutoComplete,
  NButton,
  NCollapse,
  NCollapseItem,
  NForm,
  NFormItem,
  NInput,
  NModal,
  NRadioButton,
  NRadioGroup,
  NSelect,
  NSpace,
  NSwitch,
  NTabPane,
  NTabs,
} from 'naive-ui';

import { isPublicSite } from '../types';

interface Props {
  show: boolean;
  site: null | SiteForm;
  definitions: SiteDefinition[];
  filterGroups: any[];
  downloadSettings: any[];
}

const props = defineProps<Props>();

const emit = defineEmits<{
  (e: 'update:show', value: boolean): void;
  (e: 'update:site', value: SiteForm): void;
  (e: 'save'): void;
}>();

const visible = computed({
  get: () => props.show,
  set: (value) => emit('update:show', value),
});

const activeTab = ref('basic');

const spaSourceLabel = computed(() => {
  if (props.site?.spa_source === 'cookiecloud') return 'CookieCloud';
  if (props.site?.spa_source === 'manual') return '手动配置';
  return props.site?.spa_bearer_token ? '已配置' : '未配置';
});
const spaUpdatedLabel = computed(() => {
  const ts = Number(props.site?.spa_updated_at || 0);
  return ts ? new Date(ts * 1000).toLocaleString() : '—';
});

const modalTitle = computed(() => (props.site?.id ? '编辑站点' : '新增站点'));

const rateLimitOptions = [
  { label: '不限流', value: 'none' },
  { label: '每秒 1 次', value: '1/s' },
  { label: '每秒 2 次', value: '2/s' },
  { label: '每分钟 5 次', value: '5/m' },
  { label: '每分钟 10 次（默认）', value: '10/m' },
  { label: '每分钟 20 次', value: '20/m' },
  { label: '每小时 50 次', value: '50/h' },
  { label: '每小时 100 次', value: '100/h' },
];

const featureSwitches = computed(() => {
  const isBt = props.site ? isPublicSite(props.site) : false;
  const allSwitches = [
    {
      key: 'search_enabled' as const,
      label: '启用搜索',
      desc: '参与索引器搜索',
      icon: 'lucide:search',
    },
    {
      key: 'rss_enable' as const,
      label: 'RSS订阅',
      desc: '自动获取种子列表',
      icon: 'lucide:rss',
    },
    {
      key: 'brush_enable' as const,
      label: '刷流任务',
      desc: '自动下载免费种子',
      icon: 'lucide:zap',
    },
    {
      key: 'parse' as const,
      label: '解析种子详情',
      desc: '获取种子详细信息',
      icon: 'lucide:file-search',
    },
    {
      key: 'statistic_enable' as const,
      label: '数据统计',
      desc: '上传下载做种统计',
      icon: 'lucide:bar-chart-3',
    },
    {
      key: 'unread_msg_notify' as const,
      label: '消息通知',
      desc: '未读消息提醒',
      icon: 'lucide:bell',
    },
    {
      key: 'chrome' as const,
      label: '浏览器自动化',
      desc: '模拟浏览器访问站点（可过 Cloudflare）',
      icon: 'lucide:chrome',
    },
    {
      key: 'browser_persistent' as const,
      label: '保持浏览器会话',
      desc: '请求后保留浏览器认证会话（如 2FA 站点），需开启浏览器自动化',
      icon: 'lucide:lock-keyhole',
    },
    {
      key: 'proxy' as const,
      label: '使用代理',
      desc: '通过代理访问站点',
      icon: 'lucide:globe',
    },
    {
      key: 'subtitle' as const,
      label: '下载字幕',
      desc: '自动获取字幕文件',
      icon: 'lucide:subtitles',
    },
    {
      key: 'tag' as const,
      label: '下载器标签',
      desc: '添加站点标签',
      icon: 'lucide:tag',
    },
  ];
  if (!isBt) return allSwitches;
  return allSwitches.filter(
    (s) => !['brush_enable', 'parse', 'statistic_enable'].includes(s.key),
  );
});

const isNewSite = computed(() => !props.site?.id);

const fingerprintSourceOptions = computed(() => {
  const options = [
    {
      label: '节点基线（推荐）',
      value: 'native',
    },
    {
      label: '我的浏览器指纹',
      value: 'user',
    },
    {
      label: '固定画像（管理员）',
      value: 'fixed',
    },
  ];
  return options;
});

const fingerprintOnIncompatibleOptions = [
  { label: '回退节点基线', value: 'fallback_native' },
  { label: '拒绝使用浏览器', value: 'reject' },
];

const definitionOptions = computed(() => {
  return props.definitions.map((d) => ({
    label: `${d.name} · ${d.domain.replace(/^https?:\/\//, '')}`,
    value: d.name,
    domain: d.domain,
    type: d.type,
    public: d.public,
    domain_aliases: d.domain_aliases,
  }));
});

const matchedDefinition = computed(() => {
  if (!props.site?.name) return null;
  const name = props.site.name.toLowerCase();
  return (
    props.definitions.find(
      (d) => d.name.toLowerCase() === name || d.id.toLowerCase() === name,
    ) || null
  );
});

const domainOptions = computed(() => {
  if (!matchedDefinition.value) return [];
  const def = matchedDefinition.value;
  const urls = [def.domain, ...(def.domain_aliases || [])].map((url) =>
    /^https?:\/\//.test(url) ? url : `https://${url}`,
  );
  const uniqueUrls = [...new Set(urls)];
  return uniqueUrls.map((url) => ({
    label: url,
    value: url,
  }));
});

function handleDefinitionChange(name: string) {
  const def = props.definitions.find((d) => d.name === name || d.id === name);
  if (!def || !props.site) return;
  emit('update:site', {
    ...props.site,
    name: def.name,
    signurl: def.domain,
    public: def.public,
    site_public: def.public,
  });
}

function definitionFilter(pattern: string, option: any) {
  const p = pattern.toLowerCase();
  return (
    option.label.toLowerCase().includes(p) ||
    option.domain?.toLowerCase().includes(p) ||
    option.domain_aliases?.some((a: string) => a.toLowerCase().includes(p))
  );
}

function updateField<K extends keyof SiteForm>(key: K, value: SiteForm[K]) {
  if (!props.site) return;
  emit('update:site', { ...props.site, [key]: value });
}

function handleSave() {
  emit('save');
}

// ---------- 高级请求头：KV 编辑 / JSON 批量模式 ----------

type HeaderMode = 'json' | 'kv';

interface HeaderRow {
  key: string;
  value: string;
}

const headerMode = ref<HeaderMode>('kv');
const headerRows = ref<HeaderRow[]>([]);

function stringifyHeaders(headers: null | object | string | undefined): string {
  if (!headers) return '';
  if (typeof headers === 'string') return headers;
  try {
    return JSON.stringify(headers);
  } catch {
    return '';
  }
}

function parseHeadersToRows(
  headers: null | object | string | undefined,
): HeaderRow[] {
  let obj: Record<string, string> = {};
  if (typeof headers === 'string') {
    const trimmed = headers.trim();
    if (trimmed) {
      try {
        const parsed = JSON.parse(trimmed);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          obj = parsed;
        }
      } catch {
        obj = {};
      }
    }
  } else if (headers && typeof headers === 'object') {
    obj = headers as Record<string, string>;
  }
  return Object.entries(obj).map(([key, value]) => ({
    key,
    value: String(value),
  }));
}

function commitHeaderRows() {
  const obj: Record<string, string> = {};
  for (const row of headerRows.value) {
    const key = row.key?.trim();
    if (key) obj[key] = row.value ?? '';
  }
  const json = JSON.stringify(obj);
  const next = json === '{}' ? '' : json;
  if (next !== (props.site?.headers || '')) updateField('headers', next);
}

function syncHeaderRows() {
  headerRows.value = parseHeadersToRows(props.site?.headers || '');
}

function addHeaderRow() {
  headerRows.value.push({ key: '', value: '' });
  commitHeaderRows();
}

function removeHeaderRow(index: number) {
  headerRows.value.splice(index, 1);
  commitHeaderRows();
}

function updateHeaderRow(index: number, field: keyof HeaderRow, value: string) {
  const row = headerRows.value[index];
  if (!row) return;
  row[field] = value;
  commitHeaderRows();
}

function switchHeaderMode(mode: HeaderMode) {
  if (mode === headerMode.value) return;
  if (mode === 'kv') {
    commitHeaderRows();
    syncHeaderRows();
  }
  headerMode.value = mode;
}

// 弹窗打开时按站点现有 headers 初始化 KV 行
watch(
  () => props.show,
  (value) => {
    if (value) syncHeaderRows();
  },
);

function parseSiteToForm(item: SiteItem): SiteForm {
  const note = item.note || {};
  const isNoteStr = typeof item.note === 'string';
  const parsedNote = isNoteStr
    ? (() => {
        try {
          return JSON.parse(item.note as string);
        } catch {
          return {};
        }
      })()
    : note;
  const storedCredentials =
    parsedNote?.api_credentials || item.api_credentials || {};

  return {
    id: item.id,
    name: item.name || '',
    pri: String(item.pri ?? '1'),
    signurl: item.signurl || '',
    cookie: item.cookie || '',
    api_key: item.api_key || '',
    bearer_token: item.bearer_token || '',
    api_profile: parsedNote?.api_profile || '',
    spa_bearer_token: storedCredentials?.spa?.bearer_token || '',
    spa_visitor_id: storedCredentials?.spa?.visitor_id || '',
    spa_source: storedCredentials?.spa?.source || item.spa_source || '',
    spa_updated_at: Number(
      storedCredentials?.spa?.updated_at || item.spa_updated_at || 0,
    ),
    spa_configured: Boolean(
      storedCredentials?.spa?.bearer_token ||
      storedCredentials?.spa?.token ||
      item.spa_configured,
    ),
    spa_synced: Boolean(
      storedCredentials?.spa?.local_storage || item.spa_synced,
    ),
    rssurl: item.rssurl || '',
    public: !!item.public,
    site_public: item.site_public !== false,
    rss_enable: !!item.rss_enable,
    brush_enable: !!item.brush_enable,
    statistic_enable: !!item.statistic_enable,
    search_enabled: item.enabled !== false,
    parse: !!parsedNote?.parse,
    unread_msg_notify: !!parsedNote?.message,
    chrome: !!parsedNote?.chrome,
    browser_persistent: !!parsedNote?.browser_persistent,
    fingerprint_source:
      parsedNote?.fingerprint_source === 'user' ||
      parsedNote?.fingerprint_source === 'fixed'
        ? parsedNote.fingerprint_source
        : 'native',
    fingerprint_profile_id: parsedNote?.fingerprint_profile_id || '',
    fingerprint_allow_simulated: !!parsedNote?.fingerprint_allow_simulated,
    fingerprint_on_incompatible:
      parsedNote?.fingerprint_on_incompatible === 'reject'
        ? 'reject'
        : 'fallback_native',
    proxy: !!parsedNote?.proxy,
    subtitle: !!parsedNote?.subtitle,
    tag: !!parsedNote?.tag,
    ua: parsedNote?.ua || '',
    headers: stringifyHeaders(item.headers || parsedNote?.headers || ''),
    rule: parsedNote?.rule || '',
    download_setting: parsedNote?.download_setting || '',
    rate_limit: parsedNote?.rate_limit || '10/m',
    rate_burst: String(parsedNote?.rate_burst || '10'),
  };
}

function buildNote(form: SiteForm): string {
  const note: Record<string, any> = {};
  if (form.rule) note.rule = form.rule;
  if (form.download_setting) note.download_setting = form.download_setting;
  note.parse = form.parse;
  if (form.ua) note.ua = form.ua;
  if (form.headers) note.headers = form.headers;
  note.chrome = form.chrome;
  note.browser_persistent = form.browser_persistent;
  note.fingerprint_source = form.fingerprint_source;
  note.fingerprint_allow_simulated = form.fingerprint_allow_simulated;
  note.fingerprint_on_incompatible = form.fingerprint_on_incompatible;
  note.fingerprint_profile_id =
    form.fingerprint_source === 'fixed' ? form.fingerprint_profile_id : '';
  note.proxy = form.proxy;
  note.message = form.unread_msg_notify;
  note.subtitle = form.subtitle;
  note.tag = form.tag;
  note.public = form.public;
  if (form.rate_limit) note.rate_limit = form.rate_limit;
  if (form.rate_burst) note.rate_burst = form.rate_burst;
  if (form.api_profile) note.api_profile = form.api_profile;
  if (form.spa_bearer_token || form.spa_visitor_id) {
    note.api_credentials = {
      ...note.api_credentials,
      spa: {
        bearer_token: form.spa_bearer_token,
        visitor_id: form.spa_visitor_id,
      },
    };
  }
  return JSON.stringify(note);
}

function buildSavePayload(form: SiteForm): any {
  const uses: string[] = [];
  const hasAuth = !!(
    form.cookie ||
    form.api_key ||
    form.bearer_token ||
    form.spa_bearer_token ||
    form.headers
  );
  if (form.rss_enable && form.rssurl) uses.push('D');
  if (form.brush_enable && form.rssurl && hasAuth) uses.push('S');
  if (form.statistic_enable && (form.rssurl || form.signurl) && hasAuth)
    uses.push('T');

  return {
    id: form.id,
    name: form.name,
    pri: form.pri,
    signurl: form.signurl,
    rssurl: form.rssurl,
    cookie: form.cookie,
    api_key: form.api_key,
    bearer_token: form.bearer_token,
    headers: form.headers,
    note: buildNote(form),
    fingerprint_source: form.fingerprint_source,
    fingerprint_profile_id:
      form.fingerprint_source === 'fixed' ? form.fingerprint_profile_id : '',
    fingerprint_allow_simulated: form.fingerprint_allow_simulated,
    fingerprint_on_incompatible: form.fingerprint_on_incompatible,
    include: uses.join(''),
    rss_enable: form.rss_enable,
    brush_enable: form.brush_enable,
    statistic_enable: form.statistic_enable,
  };
}

defineExpose({
  parseSiteToForm,
  buildSavePayload,
});
</script>

<template>
  <NModal
    v-model:show="visible"
    :title="modalTitle"
    preset="card"
    class="site-edit-modal"
    :style="{ width: '720px', maxWidth: '92vw' }"
    :bordered="false"
    :segmented="{ content: true }"
  >
    <NForm
      v-if="site"
      label-placement="left"
      label-width="110"
      size="small"
      class="site-edit-form"
    >
      <NTabs v-model:value="activeTab" type="line" class="edit-tabs">
        <NTabPane name="basic" tab="基础信息">
          <div class="tab-panel">
            <NFormItem v-if="isNewSite" label="选择站点">
              <NSelect
                :value="site.name"
                :options="definitionOptions"
                :filter="definitionFilter"
                placeholder="请选择站点定义"
                clearable
                filterable
                @update:value="handleDefinitionChange"
              />
            </NFormItem>
            <NFormItem v-else-if="matchedDefinition" label="站点定义">
              <div class="definition-text">
                <span class="definition-text-name">{{
                  matchedDefinition.name
                }}</span>
                <span class="definition-text-separator">·</span>
                <span class="definition-text-domain">{{
                  matchedDefinition.domain.replace(/^https?:\/\//, '')
                }}</span>
              </div>
            </NFormItem>
            <div class="form-grid-2">
              <NFormItem label="名称" required>
                <NInput
                  :value="site.name"
                  placeholder="自定义站点名称"
                  @update:value="(v) => updateField('name', v)"
                />
              </NFormItem>
              <NFormItem label="优先级" required>
                <NInput
                  :value="site.pri"
                  placeholder="1-50，越小优先级越高，主站建议 1"
                  @update:value="(v) => updateField('pri', v)"
                />
              </NFormItem>
            </div>
            <NFormItem label="站点地址" required>
              <NAutoComplete
                :value="site.signurl"
                :options="domainOptions"
                placeholder="https://example.com"
                @update:value="(v) => updateField('signurl', v)"
              />
            </NFormItem>
            <div class="form-grid-2">
              <NFormItem label="站点类型">
                <NRadioGroup
                  :value="site.public"
                  size="small"
                  @update:value="(v) => updateField('public', v)"
                >
                  <NRadioButton :value="false"> PT </NRadioButton>
                  <NRadioButton :value="true"> BT </NRadioButton>
                </NRadioGroup>
              </NFormItem>
              <NFormItem label="过滤规则">
                <NSelect
                  :value="site.rule"
                  :options="filterGroups"
                  clearable
                  @update:value="(v) => updateField('rule', v)"
                />
              </NFormItem>
            </div>
          </div>
        </NTabPane>

        <NTabPane name="auth" tab="认证信息">
          <div class="tab-panel">
            <div class="form-grid-2">
              <NFormItem label="Cookie">
                <NInput
                  :value="site.cookie"
                  type="textarea"
                  :rows="2"
                  placeholder="站点Cookie"
                  @update:value="(v) => updateField('cookie', v)"
                />
              </NFormItem>
              <NFormItem label="API Key">
                <NInput
                  :value="site.api_key"
                  type="password"
                  show-password-on="click"
                  placeholder="站点API Key"
                  :input-props="{ autocomplete: 'new-password' }"
                  @update:value="(v) => updateField('api_key', v)"
                />
              </NFormItem>
            </div>
            <div class="form-grid-2">
              <NFormItem label="Bearer Token">
                <NInput
                  :value="site.bearer_token"
                  type="password"
                  show-password-on="click"
                  placeholder="站点Bearer Token"
                  :input-props="{ autocomplete: 'new-password' }"
                  @update:value="(v) => updateField('bearer_token', v)"
                />
              </NFormItem>
              <NFormItem label="User-Agent">
                <NInput
                  :value="site.ua"
                  placeholder="站点访问User-Agent，为空使用全局配置"
                  @update:value="(v) => updateField('ua', v)"
                />
              </NFormItem>
            </div>

            <template v-if="matchedDefinition?.type === 'api'">
              <NFormItem label="接口模式">
                <NSelect
                  :value="site.api_profile"
                  :options="[
                    { label: '自动（有 SPA 凭据时优先）', value: '' },
                    { label: '官方 API (/v1/api)', value: 'official' },
                    { label: 'SPA API (/v1/web)', value: 'spa' },
                  ]"
                  @update:value="(v) => updateField('api_profile', v)"
                />
              </NFormItem>
              <NCollapse
                v-if="site.api_profile !== 'official'"
                class="auth-advanced"
                :default-expanded-names="site.spa_bearer_token ? ['spa'] : []"
              >
                <NCollapseItem
                  title="SPA 接口凭据（可选，用于完整标签和免费状态）"
                  name="spa"
                >
                  <div class="form-grid-2">
                    <NFormItem label="SPA Token">
                      <NInput
                        :value="site.spa_bearer_token"
                        type="password"
                        show-password-on="click"
                        :placeholder="
                          site.spa_configured
                            ? '已同步，留空保持不变'
                            : '浏览器 localStorage.pig_token'
                        "
                        :input-props="{ autocomplete: 'new-password' }"
                        @update:value="
                          (v) => updateField('spa_bearer_token', v)
                        "
                      />
                    </NFormItem>
                    <NFormItem label="SPA Visitor ID">
                      <NInput
                        :value="site.spa_visitor_id"
                        :placeholder="
                          site.spa_configured
                            ? '已同步，留空保持不变'
                            : '浏览器 window.__ptvisitorid'
                        "
                        @update:value="(v) => updateField('spa_visitor_id', v)"
                      />
                    </NFormItem>
                  </div>
                  <div class="form-hint">
                    <IconifyIcon icon="lucide:info" class="h-3 w-3" />
                    <span
                      >来源：{{ spaSourceLabel }} · 最近同步：{{
                        spaUpdatedLabel
                      }}。SPA Token 失效时自动回退官方 API，站点 Cookie 同时用于
                      SPA。</span
                    >
                  </div>
                </NCollapseItem>
              </NCollapse>
            </template>

            <NCollapse class="auth-advanced">
              <NCollapseItem title="高级请求头">
                <NFormItem label="自定义请求头">
                  <div class="header-editor">
                    <NRadioGroup
                      :value="headerMode"
                      size="small"
                      class="header-editor-mode"
                      @update:value="switchHeaderMode"
                    >
                      <NRadioButton value="kv"> 键值编辑 </NRadioButton>
                      <NRadioButton value="json"> JSON 模式 </NRadioButton>
                    </NRadioGroup>

                    <div v-if="headerMode === 'kv'" class="header-kv-editor">
                      <div
                        v-for="(row, index) in headerRows"
                        :key="index"
                        class="header-kv-row"
                      >
                        <NInput
                          :value="row.key"
                          size="small"
                          placeholder="请求头名称"
                          @update:value="
                            (v) => updateHeaderRow(index, 'key', v)
                          "
                        />
                        <NInput
                          :value="row.value"
                          size="small"
                          placeholder="请求头值"
                          @update:value="
                            (v) => updateHeaderRow(index, 'value', v)
                          "
                        />
                        <NButton
                          quaternary
                          circle
                          size="small"
                          :aria-label="`删除请求头 ${row.key || index + 1}`"
                          @click="removeHeaderRow(index)"
                        >
                          <template #icon>
                            <IconifyIcon
                              icon="lucide:trash-2"
                              class="h-4 w-4"
                            />
                          </template>
                        </NButton>
                      </div>
                      <div
                        class="header-kv-empty"
                        v-if="headerRows.length === 0"
                      >
                        暂无自定义请求头，点击下方按钮添加
                      </div>
                      <NButton
                        size="small"
                        secondary
                        class="header-kv-add"
                        @click="addHeaderRow"
                      >
                        <template #icon>
                          <IconifyIcon icon="lucide:plus" class="h-4 w-4" />
                        </template>
                        添加请求头
                      </NButton>
                    </div>

                    <NInput
                      v-else
                      :value="site.headers"
                      type="textarea"
                      :rows="3"
                      placeholder='自定义请求头参数，格式 {"xxx": "xxx"}'
                      @update:value="(v) => updateField('headers', v)"
                    />
                  </div>
                </NFormItem>
              </NCollapseItem>
            </NCollapse>
          </div>
        </NTabPane>

        <NTabPane name="rss" tab="RSS设置">
          <div class="tab-panel">
            <NFormItem label="RSS订阅地址">
              <NInput
                :value="site.rssurl"
                placeholder="站点RSS订阅URL"
                @update:value="(v) => updateField('rssurl', v)"
              />
            </NFormItem>
            <NFormItem label="下载设置">
              <NSelect
                :value="site.download_setting"
                :options="downloadSettings"
                clearable
                @update:value="(v) => updateField('download_setting', v)"
              />
            </NFormItem>
          </div>
        </NTabPane>

        <NTabPane name="features" tab="功能开关">
          <div class="tab-panel">
            <div class="switch-grid">
              <div
                v-for="item in featureSwitches"
                :key="item.key"
                class="switch-card"
                :class="{ 'switch-card-on': site[item.key] }"
              >
                <div class="switch-card-main">
                  <div class="switch-card-icon">
                    <IconifyIcon :icon="item.icon" class="h-4 w-4" />
                  </div>
                  <div class="switch-card-info">
                    <span class="switch-card-label">{{ item.label }}</span>
                    <span class="switch-card-desc">{{ item.desc }}</span>
                  </div>
                </div>
                <NSwitch
                  :value="site[item.key]"
                  size="small"
                  @update:value="(v) => updateField(item.key, v)"
                />
              </div>
            </div>
            <NCollapse
              class="fingerprint-policy"
              :default-expanded-names="site.chrome ? ['fingerprint'] : []"
            >
              <NCollapseItem title="指纹策略" name="fingerprint">
                <div class="form-hint">
                  <IconifyIcon icon="lucide:info" class="h-3 w-3" />
                  <span
                    >默认使用 Chrome
                    节点基线，身份最自洽。选择“我的浏览器指纹”时仅使用当前提交用户自己的画像；平台不一致时按下方策略回退或拒绝，不会全局套用最后一次提交。</span
                  >
                </div>
                <div class="form-grid-2">
                  <NFormItem label="指纹来源">
                    <NSelect
                      :value="site.fingerprint_source"
                      :options="fingerprintSourceOptions"
                      :disabled="!site.chrome"
                      @update:value="
                        (v) => updateField('fingerprint_source', v)
                      "
                    />
                  </NFormItem>
                  <NFormItem label="允许模拟">
                    <NSwitch
                      :value="site.fingerprint_allow_simulated"
                      :disabled="
                        !site.chrome || site.fingerprint_source === 'native'
                      "
                      @update:value="
                        (v) => updateField('fingerprint_allow_simulated', v)
                      "
                    />
                  </NFormItem>
                </div>
                <NFormItem
                  v-if="site.fingerprint_source === 'fixed'"
                  label="固定画像 ID"
                >
                  <NInput
                    :value="site.fingerprint_profile_id"
                    placeholder="例如 node-linux-x86_64-155-xxxxxxxx"
                    :disabled="!site.chrome"
                    @update:value="
                      (v) => updateField('fingerprint_profile_id', v)
                    "
                  />
                </NFormItem>
                <NFormItem label="不匹配策略">
                  <NSelect
                    :value="site.fingerprint_on_incompatible"
                    :options="fingerprintOnIncompatibleOptions"
                    :disabled="
                      !site.chrome ||
                      site.fingerprint_source === 'native' ||
                      site.fingerprint_allow_simulated
                    "
                    @update:value="
                      (v) => updateField('fingerprint_on_incompatible', v)
                    "
                  />
                </NFormItem>
              </NCollapseItem>
            </NCollapse>
          </div>
        </NTabPane>

        <NTabPane name="rate" tab="限流配置">
          <div class="tab-panel">
            <div class="form-grid-2">
              <NFormItem label="速率限制">
                <NSelect
                  :value="site.rate_limit"
                  :options="rateLimitOptions"
                  @update:value="(v) => updateField('rate_limit', v)"
                />
              </NFormItem>
              <NFormItem label="突发容量">
                <NInput
                  :value="site.rate_burst"
                  placeholder="10"
                  @update:value="(v) => updateField('rate_burst', v)"
                />
              </NFormItem>
            </div>
            <div class="form-hint">
              <IconifyIcon icon="lucide:info" class="h-3 w-3" />
              <span
                >速率格式：次数/单位（s=秒, m=分钟, h=小时）。PT 站点建议设置为
                10/m 或更低，防止触发站点流控。</span
              >
            </div>
          </div>
        </NTabPane>
      </NTabs>
    </NForm>

    <template #footer>
      <NSpace justify="end">
        <NButton size="small" @click="visible = false">取消</NButton>
        <NButton type="primary" size="small" @click="handleSave">
          保存
        </NButton>
      </NSpace>
    </template>
  </NModal>
</template>

<style scoped>
.site-edit-modal :deep(.n-card-header) {
  padding: 1rem 1.25rem;
}

.site-edit-modal :deep(.n-card__content) {
  max-height: 70vh;
  padding: 0.5rem 1.25rem 0.75rem;
  overflow-y: auto;
}

.site-edit-form {
  padding-bottom: 0.5rem;
}

.edit-tabs :deep(.n-tabs-nav) {
  margin-bottom: 0.5rem;
}

.tab-panel {
  padding-top: 0.25rem;
}

.form-hint {
  display: flex;
  gap: 0.375rem;
  align-items: flex-start;
  margin-top: 0.5rem;
  font-size: 0.75rem;
  line-height: 1.5;
  color: hsl(var(--muted-foreground));
}

.form-hint .iconify {
  flex-shrink: 0;
  margin-top: 0.125rem;
}

.form-grid-2 {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 0.75rem;
}

.auth-advanced {
  margin-top: 0.5rem;
}

.fingerprint-policy {
  margin-top: 0.75rem;
}

.auth-advanced :deep(.n-collapse-item__header) {
  font-size: 0.8125rem;
  color: hsl(var(--muted-foreground));
}

.header-editor {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  width: 100%;
}

.header-editor-mode {
  align-self: flex-start;
}

.header-kv-editor {
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
}

.header-kv-row {
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(0, 3fr) auto;
  gap: 0.375rem;
  align-items: center;
}

.header-kv-empty {
  padding: 0.25rem 0;
  font-size: 0.75rem;
  color: hsl(var(--muted-foreground));
}

.header-kv-add {
  align-self: flex-start;
  margin-top: 0.125rem;
}

.switch-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 0.625rem;
}

.switch-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-width: 0;
  padding: 0.625rem 0.75rem;
  overflow: hidden;
  background-color: hsl(var(--card));
  border: 1px solid hsl(var(--border));
  border-radius: 0.5rem;
  transition: all 0.2s ease;
}

.switch-card :deep(.n-switch) {
  flex-shrink: 0;
}

.switch-card:hover {
  background-color: hsl(var(--accent) / 20%);
  border-color: hsl(var(--primary) / 30%);
}

.switch-card-on {
  background-color: hsl(var(--primary) / 6%);
  border-color: hsl(var(--primary) / 40%);
}

.switch-card-on .switch-card-icon {
  color: hsl(var(--primary));
  background-color: hsl(var(--primary) / 15%);
}

.switch-card-main {
  display: flex;
  gap: 0.625rem;
  align-items: center;
  min-width: 0;
}

.switch-card-icon {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 1.75rem;
  height: 1.75rem;
  color: hsl(var(--muted-foreground));
  background-color: hsl(var(--muted) / 30%);
  border-radius: 0.375rem;
  transition: all 0.2s ease;
}

.switch-card-info {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.switch-card-label {
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: 0.8125rem;
  font-weight: 500;
  color: hsl(var(--card-foreground));
  white-space: nowrap;
}

.switch-card-desc {
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: 0.6875rem;
  color: hsl(var(--muted-foreground));
  white-space: nowrap;
}

.definition-text {
  display: inline-flex;
  gap: 0.375rem;
  align-items: baseline;
  padding: 0.25rem 0;
  font-size: 0.875rem;
}

.definition-text-name {
  font-weight: 600;
  color: hsl(var(--card-foreground));
}

.definition-text-separator {
  color: hsl(var(--muted-foreground));
}

.definition-text-domain {
  color: hsl(var(--muted-foreground));
}

.aliases-label {
  flex-shrink: 0;
  font-size: 0.75rem;
  color: hsl(var(--muted-foreground));
}

@media (max-width: 640px) {
  .site-edit-modal :deep(.n-card__content) {
    padding: 0.5rem 0.625rem;
  }

  .form-grid-2,
  .switch-grid {
    grid-template-columns: 1fr;
  }

  .header-kv-row {
    grid-template-columns: 1fr 1fr auto;
  }

  .switch-card {
    padding: 0.5rem 0.625rem;
  }

  .switch-card-desc {
    display: none;
  }
}
</style>

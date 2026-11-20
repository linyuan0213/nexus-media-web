<script lang="ts" setup>
import { IconifyIcon } from '@vben/icons';

interface Props {
  compact?: boolean;
  historyMode?: boolean;
  inLibrary?: boolean;
  subscribed?: boolean;
}

withDefaults(defineProps<Props>(), {
  compact: false,
  historyMode: false,
  inLibrary: false,
  subscribed: false,
});

const emit = defineEmits<{
  search: [];
  subscribe: [];
  detail: [];
  reRss: [];
  delete: [];
}>();
</script>

<template>
  <div
    class="media-card-actions"
    :class="{ 'media-card-actions--compact': compact }"
    role="group"
    :aria-label="historyMode ? '订阅历史操作' : '媒体操作'"
  >
    <template v-if="historyMode">
      <button
        type="button"
        class="media-card-action media-card-action--renew"
        title="重新订阅"
        aria-label="重新订阅"
        @click.stop="emit('reRss')"
      >
        <IconifyIcon icon="lucide:rotate-cw" class="media-card-action__icon" />
      </button>
      <span
        v-if="compact"
        class="media-card-action-sep"
        aria-hidden="true"
      ></span>
      <button
        type="button"
        class="media-card-action media-card-action--danger"
        title="删除历史"
        aria-label="删除历史"
        @click.stop="emit('delete')"
      >
        <IconifyIcon icon="lucide:trash-2" class="media-card-action__icon" />
      </button>
    </template>
    <template v-else>
      <button
        type="button"
        class="media-card-action media-card-action--search"
        title="搜索资源"
        aria-label="搜索资源"
        @click.stop="emit('search')"
      >
        <IconifyIcon icon="lucide:search" class="media-card-action__icon" />
      </button>
      <span
        v-if="compact"
        class="media-card-action-sep"
        aria-hidden="true"
      ></span>
      <button
        v-if="inLibrary"
        type="button"
        class="media-card-action media-card-action--muted"
        disabled
        title="已入库"
        aria-label="已入库"
      >
        <IconifyIcon icon="lucide:check" class="media-card-action__icon" />
      </button>
      <button
        v-else
        type="button"
        class="media-card-action media-card-action--heart"
        :class="{ 'is-filled': subscribed }"
        :title="subscribed ? '已订阅' : '订阅'"
        :aria-label="subscribed ? '已订阅' : '订阅'"
        @click.stop="emit('subscribe')"
      >
        <IconifyIcon
          icon="lucide:heart"
          class="media-card-action__icon"
          :class="{ 'is-filled': subscribed }"
        />
      </button>
      <button
        v-if="!compact"
        type="button"
        class="media-card-action media-card-action--detail"
        title="查看详情"
        aria-label="查看详情"
        @click.stop="emit('detail')"
      >
        <IconifyIcon icon="lucide:ellipsis" class="media-card-action__icon" />
      </button>
    </template>
  </div>
</template>

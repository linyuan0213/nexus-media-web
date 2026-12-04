<script setup lang="ts">
import { computed } from 'vue';

import { IconifyIcon } from '@vben/icons';

import { NButton } from 'naive-ui';

const props = withDefaults(
  defineProps<{
    description?: string;
    title?: string;
    type?: 'empty' | 'error' | 'loading';
  }>(),
  {
    description: '',
    title: '',
    type: 'empty',
  },
);

const emit = defineEmits<{ retry: [] }>();

const icon = computed(() => {
  if (props.type === 'loading') return 'lucide:loader-circle';
  if (props.type === 'error') return 'lucide:triangle-alert';
  return 'lucide:inbox';
});

const fallbackTitle = computed(() => {
  if (props.type === 'loading') return '加载中';
  if (props.type === 'error') return '加载失败';
  return '暂无数据';
});
</script>

<template>
  <div
    class="plugin-state"
    :class="`plugin-state--${type}`"
    :role="type === 'error' ? 'alert' : 'status'"
    :aria-busy="type === 'loading'"
  >
    <div class="plugin-state__icon-wrap" aria-hidden="true">
      <IconifyIcon
        :icon="icon"
        class="plugin-state__icon"
        :class="{ 'plugin-state__spinner': type === 'loading' }"
      />
    </div>
    <h3 v-if="title || fallbackTitle" class="plugin-state__title">
      {{ title || fallbackTitle }}
    </h3>
    <p v-if="description" class="plugin-state__description">
      {{ description }}
    </p>
    <div
      v-if="$slots.actions || type === 'error'"
      class="plugin-state__actions"
    >
      <slot name="actions">
        <NButton size="small" @click="emit('retry')">
          <template #icon>
            <IconifyIcon icon="lucide:refresh-cw" />
          </template>
          重试
        </NButton>
      </slot>
    </div>
  </div>
</template>

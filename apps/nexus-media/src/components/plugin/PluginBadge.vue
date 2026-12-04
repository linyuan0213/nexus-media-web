<script setup lang="ts">
import { computed } from 'vue';

import { IconifyIcon } from '@vben/icons';

const props = withDefaults(
  defineProps<{
    tone?:
      | 'builtin'
      | 'danger'
      | 'neutral'
      | 'primary'
      | 'private'
      | 'public'
      | 'success'
      | 'warning';
    icon?: string;
  }>(),
  { tone: 'neutral', icon: '' },
);

const toneClass = computed(() => `plugin-badge--${props.tone}`);
const resolvedIcon = computed(() => {
  if (props.icon) return props.icon;
  if (props.tone === 'builtin') return 'lucide:package-check';
  if (props.tone === 'private') return 'lucide:lock-keyhole';
  if (props.tone === 'public') return 'lucide:globe-2';
  return '';
});
</script>

<template>
  <span class="plugin-badge" :class="toneClass">
    <IconifyIcon
      v-if="resolvedIcon"
      :icon="resolvedIcon"
      class="plugin-badge__icon"
      aria-hidden="true"
    />
    <span class="plugin-badge__label"><slot></slot></span>
  </span>
</template>

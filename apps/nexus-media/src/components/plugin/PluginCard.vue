<script setup lang="ts">
import { computed, ref, watch } from 'vue';

import { IconifyIcon } from '@vben/icons';

import PluginBadge from './PluginBadge.vue';

const props = withDefaults(
  defineProps<{
    interactive?: boolean;
    active?: boolean;
    disabled?: boolean;
    error?: boolean;
    title?: string;
    icon?: string;
    version?: string;
    description?: string;
    tags?: string[];
    source?: 'builtin' | 'private' | 'public';
    sourceLabel?: string;
    meta?: string;
    variant?: 'grid' | 'list';
  }>(),
  {
    interactive: false,
    active: false,
    disabled: false,
    error: false,
    title: '',
    icon: '',
    version: '',
    description: '',
    tags: () => [],
    source: 'public',
    sourceLabel: '',
    meta: '',
    variant: 'grid',
  },
);

const remoteFailed = ref(false);
const isRemoteIcon = computed(
  () =>
    !!props.icon &&
    (props.icon.startsWith('http') || props.icon.startsWith('/')),
);

watch(
  () => props.icon,
  () => {
    remoteFailed.value = false;
  },
);
</script>

<template>
  <article
    class="plugin-card"
    :class="{
      'is-active': active,
      'is-disabled': disabled,
      'is-error': error,
      'is-interactive': interactive,
      'plugin-card--list': variant === 'list',
    }"
  >
    <slot v-if="!title"></slot>
    <template v-else>
      <header class="plugin-card__header">
        <div class="plugin-card__icon" aria-hidden="true">
          <img
            v-if="isRemoteIcon && !remoteFailed"
            :src="icon"
            alt=""
            @error="remoteFailed = true"
          />
          <IconifyIcon v-else :icon="icon || 'lucide:puzzle'" />
        </div>
        <div class="plugin-card__heading">
          <div class="plugin-card__title-row">
            <h3 class="plugin-card__title" :title="title">{{ title }}</h3>
            <span v-if="version" class="plugin-card__version">
              v{{ version }}
            </span>
          </div>
          <div class="plugin-card__meta">
            <PluginBadge v-if="sourceLabel" :tone="source">
              {{ sourceLabel }}
            </PluginBadge>
            <span v-if="meta" class="plugin-card__meta-text" :title="meta">
              {{ meta }}
            </span>
            <slot name="meta"></slot>
          </div>
        </div>
        <div v-if="$slots.status" class="plugin-card__status">
          <slot name="status"></slot>
        </div>
      </header>

      <div class="plugin-card__body">
        <p class="plugin-card__desc">{{ description || '暂无描述' }}</p>
        <div v-if="tags.length || $slots.tags" class="plugin-card__tags">
          <slot name="tags">
            <span v-for="tag in tags" :key="tag" class="plugin-tag">
              {{ tag }}
            </span>
          </slot>
        </div>
        <slot name="body"></slot>
      </div>

      <footer v-if="$slots.footer" class="plugin-card__footer">
        <slot name="footer"></slot>
      </footer>
    </template>
  </article>
</template>

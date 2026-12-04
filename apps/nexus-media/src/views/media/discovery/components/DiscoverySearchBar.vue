<script setup lang="ts">
import { computed } from 'vue';

import { IconifyIcon } from '@vben/icons';

import { NButton, NInput } from 'naive-ui';

const props = withDefaults(
  defineProps<{
    disabled?: boolean;
    disabledReason?: string;
    sourceName: string;
  }>(),
  { disabled: false, disabledReason: '' },
);

const emit = defineEmits<{ search: [] }>();
const keyword = defineModel<string>('keyword', { default: '' });
const placeholder = computed(
  () => `搜索${props.sourceName}元数据：输入标题或 ID`,
);
const title = computed(
  () => props.disabledReason || `在${props.sourceName}中搜索元数据`,
);

function submit() {
  if (!props.disabled && keyword.value.trim()) emit('search');
}
</script>

<template>
  <form
    class="metadata-search-form"
    role="search"
    :aria-label="`搜索${sourceName}元数据`"
    @submit.prevent="submit"
  >
    <NInput
      v-model:value="keyword"
      class="metadata-search-input"
      size="small"
      clearable
      :disabled="disabled"
      :placeholder="placeholder"
      :title="title"
    />
    <NButton
      attr-type="submit"
      type="primary"
      size="small"
      :disabled="disabled || !keyword.trim()"
      :title="title"
      aria-label="搜索元数据"
    >
      <template #icon>
        <IconifyIcon icon="lucide:search" class="size-4" />
      </template>
      <span>搜索</span>
    </NButton>
  </form>
</template>

<style scoped>
.metadata-search-form {
  display: flex;
  gap: 0.5rem;
  align-items: center;
  width: min(26rem, 40vw);
  min-width: 18rem;
}

.metadata-search-input {
  flex: 1;
  min-width: 0;
}

@media (max-width: 640px) {
  .metadata-search-form {
    width: 100%;
    min-width: 0;
  }
}
</style>

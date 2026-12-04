<script setup lang="ts">
import { computed } from 'vue';

interface Props {
  title: string;
  subtitle?: string;
}

const props = defineProps<Props>();

const hasSubtitle = computed(() => !!props.subtitle);
</script>

<template>
  <div class="page-header">
    <div class="page-header-heading">
      <slot name="title-prefix"></slot>
      <div class="page-header-title-text">
        <h2 class="page-header-title">{{ title }}</h2>
        <div v-if="hasSubtitle" class="page-header-subtitle">
          {{ subtitle }}
        </div>
      </div>
    </div>
    <div class="page-header-actions">
      <slot name="actions"></slot>
    </div>
  </div>
</template>

<style scoped>
.page-header {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  align-items: flex-start;
  justify-content: space-between;
  margin-bottom: 1rem;
}

.page-header-heading {
  display: flex;
  gap: 0.5rem;
  align-items: flex-start;
  min-width: 0;
}

.page-header-title-text {
  min-width: 0;
}

.page-header-title {
  font-size: 1.25rem;
  font-weight: 600;
  line-height: 1.4;
  color: hsl(var(--card-foreground));
}

.page-header-subtitle {
  margin-top: 0.25rem;
  font-size: 0.875rem;
  color: hsl(var(--muted-foreground));
}

.page-header-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  align-items: center;
}

.page-header-actions :deep(.n-button) {
  --n-height: 1.75rem !important;
  --n-padding: 0 0.625rem !important;
  --n-icon-size: 1rem !important;

  font-size: 0.875rem;
}

.page-header-actions
  :deep(.n-button:has(.n-icon-slot):not(:has(.n-button__content))) {
  width: 1.75rem;
  padding: 0;
}

@media (max-width: 640px) {
  .page-header {
    flex-direction: column;
    gap: 0.75rem;
    align-items: stretch;
    justify-content: flex-start;
    margin-bottom: 1rem;
  }

  .page-header-heading {
    flex: none;
    width: 100%;
    min-width: 0;
  }

  .page-header-actions {
    flex-wrap: wrap;
    align-self: stretch;
    justify-content: flex-end;
    width: 100%;
    margin-left: 0;
  }

  .page-header-actions :deep(.n-button:has(.n-icon-slot)) {
    position: relative;
    width: 2.25rem;
    height: 2.25rem;
    padding: 0;
    border-radius: 10px !important;
  }

  .page-header-actions :deep(.n-button:has(.n-icon-slot) .n-button__content) {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    white-space: nowrap;
    clip-path: inset(50%);
  }

  .page-header-actions :deep(.n-button:has(.n-icon-slot) .n-icon-slot) {
    position: absolute;
    top: 50%;
    left: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 18px;
    height: 18px;
    margin: 0 !important;
    transform: translate(-50%, -50%);
  }

  .page-header-actions :deep(.n-input) {
    flex: 1 1 180px;
    width: auto !important;
    min-width: 0;
  }

  .page-header-actions > * {
    flex: 0 0 auto;
  }
}
</style>

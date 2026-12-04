<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';

import PageHeader from '#/components/page/PageHeader.vue';

const route = useRoute();
const title = computed(() => (route.meta.title as string) || '页面');
const description = computed(() => '该页面正在开发中，敬请期待...');
</script>

<template>
  <div class="p-4">
    <PageHeader :title="title" subtitle="功能开发中" />
    <n-card>
      <p>{{ description }}</p>
    </n-card>
  </div>
</template>

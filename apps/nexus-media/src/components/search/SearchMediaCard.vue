<script setup lang="ts">
import type { MediaItem } from '#/components/search/types';

import MediaCard from '#/components/media/MediaCard.vue';

interface Props {
  media: MediaItem;
  detailLink?: string;
  sourceLabel?: string;
}

const props = withDefaults(defineProps<Props>(), {
  detailLink: undefined,
  sourceLabel: '',
});

const emit = defineEmits<{
  search: [media: MediaItem];
}>();
</script>

<template>
  <MediaCard
    :id="props.media.id"
    :tmdb-id="props.media.tmdb_id"
    :title="props.media.title"
    :year="props.media.year"
    :poster="props.media.image || props.media.poster"
    :type="props.media.media_type || props.media.type"
    :media-type="props.media.media_type || props.media.type"
    :vote="props.media.vote"
    :overview="props.media.overview"
    :anchor-provider="props.media.anchor_provider || props.media.provider"
    :anchor-external-id="props.media.anchor_external_id"
    :content-profile="props.media.content_profile"
    :metadata-ref="props.media.metadata_ref"
    :detail-link="props.detailLink"
    :source-label="props.sourceLabel"
    :fav="String(props.media.fav || '0')"
    :rssid="props.media.rssid"
    variant="search"
    @search="emit('search', props.media)"
  />
</template>

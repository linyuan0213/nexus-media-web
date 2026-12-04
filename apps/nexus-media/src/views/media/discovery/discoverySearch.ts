import type { DiscoveryApi } from '#/api/modules/media';

export interface DiscoveryMetadataProviderInfo {
  capabilities?: string[];
  content_profiles?: string[];
  default_provider_media_type?: string;
}

export interface DiscoveryMetadataSearchParams {
  content_profile?: string;
  limit: number;
  media_type?: string;
  provider: string;
  query: string;
  strict_provider: boolean;
}

interface DiscoveryMetadataSearchOptions {
  feed: string;
  keyword: string;
  provider: string;
  providerInfo?: DiscoveryMetadataProviderInfo;
}

export function supportsDiscoveryMetadataSearch(
  info?: DiscoveryMetadataProviderInfo,
): boolean {
  return Boolean(info?.capabilities?.includes('search'));
}

export function discoveryMetadataSearchTimeout(visibility?: string): number {
  return visibility === 'private' ? 60000 : 30000;
}

function searchMediaType(
  feed: string,
  info?: DiscoveryMetadataProviderInfo,
): string {
  const key = feed.toLowerCase();
  if (key.includes('movie')) return 'movie';
  if (['anime', 'animation', 'series', 'tv'].some((part) => key.includes(part)))
    return 'tv';
  const defaultType = String(
    info?.default_provider_media_type || '',
  ).toLowerCase();
  return ['movie', 'tv'].includes(defaultType) ? defaultType : '';
}

export function buildDiscoveryMetadataSearchParams({
  feed,
  keyword,
  provider,
  providerInfo,
}: DiscoveryMetadataSearchOptions): DiscoveryMetadataSearchParams | null {
  const query = keyword.trim();
  if (!query || !provider || !supportsDiscoveryMetadataSearch(providerInfo))
    return null;
  const result: DiscoveryMetadataSearchParams = {
    limit: 24,
    provider,
    query,
    strict_provider: true,
  };
  const profile =
    providerInfo?.content_profiles?.[0] ||
    (provider === 'bangumi' ? 'anime' : '');
  if (profile && profile !== 'default') result.content_profile = profile;
  const mediaType =
    searchMediaType(feed, providerInfo) || (provider === 'bangumi' ? 'tv' : '');
  if (mediaType) result.media_type = mediaType;
  return result;
}

export function mapDiscoveryMetadataHit(
  hit: any,
  fallbackProvider: string,
): DiscoveryApi.Item {
  const provider = String(
    hit.ref?.provider || hit.provider || fallbackProvider,
  );
  const ref = {
    provider,
    external_id: String(
      hit.ref?.external_id || hit.external_id || hit.title || '',
    ),
    media_type: hit.ref?.media_type || hit.media_type || undefined,
  };
  const extra = hit.extra || {};
  const anchorProvider = String(extra.anchor_provider || provider);
  const anchorExternalId = String(
    extra.anchor_external_id || ref.external_id || '',
  );
  const rawRating = extra.rating;
  const rating =
    typeof rawRating === 'number'
      ? { [provider]: rawRating }
      : rawRating && typeof rawRating === 'object'
        ? rawRating
        : hit.score
          ? { [provider]: Number(hit.score) }
          : {};
  return {
    provider,
    ref,
    anchor_ref: {
      provider: anchorProvider,
      external_id: anchorExternalId,
      media_type: ref.media_type,
    },
    content_profile:
      hit.content_profile || (provider === 'bangumi' ? 'anime' : 'default'),
    title: String(hit.title || ref.external_id),
    original_title: hit.original_title || undefined,
    year: hit.year || undefined,
    poster: hit.poster || undefined,
    backdrop: hit.backdrop || undefined,
    rating,
    tags: Array.isArray(hit.tags || extra.tags) ? hit.tags || extra.tags : [],
    actions: ['search'],
    extra,
  };
}

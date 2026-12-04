import { describe, expect, it } from 'vitest';

import {
  buildDiscoveryMetadataSearchParams,
  discoveryMetadataSearchTimeout,
  mapDiscoveryMetadataHit,
} from '../discoverySearch';

describe('buildDiscoveryMetadataSearchParams', () => {
  it('按当前 TMDB 来源和电影 Feed 构造元数据请求', () => {
    expect(
      buildDiscoveryMetadataSearchParams({
        feed: 'popular_movies',
        keyword: '  沙丘  ',
        provider: 'tmdb',
        providerInfo: { capabilities: ['search'] },
      }),
    ).toEqual({
      limit: 24,
      media_type: 'movie',
      provider: 'tmdb',
      query: '沙丘',
      strict_provider: true,
    });
  });

  it('Bangumi 搜索携带 anime 内容画像和剧集类型', () => {
    expect(
      buildDiscoveryMetadataSearchParams({
        feed: 'seasonal',
        keyword: '芙莉莲',
        provider: 'bangumi',
        providerInfo: { capabilities: ['search'] },
      }),
    ).toMatchObject({
      content_profile: 'anime',
      media_type: 'tv',
      provider: 'bangumi',
    });
  });

  it('插件来源使用自描述内容画像', () => {
    expect(
      buildDiscoveryMetadataSearchParams({
        feed: 'latest',
        keyword: 'ABC123',
        provider: 'private-provider',
        providerInfo: {
          capabilities: ['search'],
          content_profiles: ['private-profile'],
          default_provider_media_type: 'tv',
        },
      }),
    ).toMatchObject({
      content_profile: 'private-profile',
      media_type: 'tv',
      provider: 'private-provider',
    });
  });

  it('拒绝空关键词和不支持搜索的来源', () => {
    expect(
      buildDiscoveryMetadataSearchParams({
        feed: 'trending',
        keyword: ' ',
        provider: 'tmdb',
        providerInfo: { capabilities: ['search'] },
      }),
    ).toBeNull();
    expect(
      buildDiscoveryMetadataSearchParams({
        feed: 'trending',
        keyword: '沙丘',
        provider: 'private-provider',
        providerInfo: { capabilities: ['discovery'] },
      }),
    ).toBeNull();
  });
});

describe('discoveryMetadataSearchTimeout', () => {
  it('为需要浏览器抓取的私有来源保留 60 秒搜索预算', () => {
    expect(discoveryMetadataSearchTimeout('private')).toBe(60000);
    expect(discoveryMetadataSearchTimeout('public')).toBe(30000);
  });
});

describe('mapDiscoveryMetadataHit', () => {
  it('保留内容锚点、画像、评分和卡片搜索动作', () => {
    expect(
      mapDiscoveryMetadataHit(
        {
          provider: 'tmdb',
          ref: { provider: 'tmdb', external_id: '1001', media_type: 'movie' },
          title: '沙丘',
          year: '2021',
          media_type: 'movie',
          content_profile: 'default',
          poster: '/poster.jpg',
          score: 0.9,
          extra: { rating: 8.2 },
        },
        'tmdb',
      ),
    ).toMatchObject({
      provider: 'tmdb',
      ref: { provider: 'tmdb', external_id: '1001', media_type: 'movie' },
      anchor_ref: { provider: 'tmdb', external_id: '1001' },
      title: '沙丘',
      year: '2021',
      rating: { tmdb: 8.2 },
      actions: ['search'],
    });
  });
});

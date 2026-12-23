import { describe, expect, it } from 'vitest';

import { collectScrapablePaths, isScrapableMediaItem } from '../media-file';

type ScrapItem = Parameters<typeof collectScrapablePaths>[0][number];

function item(overrides: Partial<ScrapItem> = {}): ScrapItem {
  return {
    ext: 'mkv',
    is_dir: false,
    name: 'episode.mkv',
    path: '/media/episode.mkv',
    ...overrides,
  };
}

describe('media-file scrape helpers', () => {
  it('识别视频文件和目录，忽略字幕等非视频文件', () => {
    expect(isScrapableMediaItem(item())).toBe(true);
    expect(isScrapableMediaItem(item({ ext: 'MKV' }))).toBe(true);
    expect(
      isScrapableMediaItem(item({ ext: undefined, name: 'movie.mp4' })),
    ).toBe(true);
    expect(
      isScrapableMediaItem(item({ ext: 'ass', name: 'subtitle.ass' })),
    ).toBe(false);
    expect(isScrapableMediaItem(item({ ext: 'nfo', name: 'movie.nfo' }))).toBe(
      false,
    );
    expect(isScrapableMediaItem(item({ is_dir: true, name: 'Season 1' }))).toBe(
      true,
    );
  });

  it('批量刮削路径过滤非视频并去重', () => {
    const paths = collectScrapablePaths([
      item({ path: '/media/A.mkv' }),
      item({ ext: 'ass', name: 'A.ass', path: '/media/A.ass' }),
      item({ path: '/media/A.mkv' }),
      item({ is_dir: true, name: 'Season 1', path: '/media/Season 1' }),
    ]);

    expect(paths).toEqual(['/media/A.mkv', '/media/Season 1']);
  });

  it('没有可刮削文件时返回空列表', () => {
    expect(
      collectScrapablePaths([
        item({ ext: 'ass', name: 'A.ass', path: '/media/A.ass' }),
        item({ ext: 'srt', name: 'A.srt', path: '/media/A.srt' }),
      ]),
    ).toEqual([]);
  });
});

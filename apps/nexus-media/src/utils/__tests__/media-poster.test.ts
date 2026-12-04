import { beforeEach, describe, expect, it, vi } from 'vitest';

const { getContentProfileImageUrl } = vi.hoisted(() => ({
  getContentProfileImageUrl: vi.fn((_profile, url) => url),
}));

vi.mock('#/plugin-framework/loader', () => ({
  getContentProfileImageUrl,
  getContentProfilePosterPosition: vi.fn(() => ''),
}));

import { resolveMediaPoster } from '../media-poster';

describe('resolveMediaPoster', () => {
  beforeEach(() => getContentProfileImageUrl.mockClear());

  it('把内容 ID 和分类传给插件图片变换', () => {
    resolveMediaPoster('/poster.jpg', 'adult', {
      category: 'FC2',
      contentId: 'FC2-PPV-1000000',
    });

    expect(getContentProfileImageUrl).toHaveBeenCalledWith(
      'adult',
      '/poster.jpg',
      { category: 'FC2', contentId: 'FC2-PPV-1000000' },
    );
  });
});

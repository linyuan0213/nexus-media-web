import { describe, expect, it } from 'vitest';

import { withImageServerId } from '../image';

const libraryImage =
  '/img/library/http%3A%2F%2F192.168.50.151%3A8003%2Fv%2Fapi%2Fv1%2Fsys%2Fimg%2Fcover.jpg';

describe('withImageServerId', () => {
  it('为媒体库代理图片补充 server_id', () => {
    expect(withImageServerId(libraryImage, 3)).toBe(
      `${libraryImage}?server_id=3`,
    );
  });

  it('已有查询参数时追加 server_id', () => {
    expect(withImageServerId(`${libraryImage}?X-Plex-Token=abc`, 2)).toBe(
      `${libraryImage}?X-Plex-Token=abc&server_id=2`,
    );
  });

  it('不重复添加 server_id', () => {
    expect(withImageServerId(`${libraryImage}?server_id=1`, 2)).toBe(
      `${libraryImage}?server_id=1`,
    );
  });

  it('只处理媒体库代理路径', () => {
    expect(withImageServerId('/img/tmdb/w500/a.jpg', 2)).toBe(
      '/img/tmdb/w500/a.jpg',
    );
    expect(withImageServerId('https://example.com/a.jpg', 2)).toBe(
      'https://example.com/a.jpg',
    );
  });

  it('未提供 serverId 或空地址时保持原样', () => {
    expect(withImageServerId(libraryImage)).toBe(libraryImage);
    expect(withImageServerId('', 2)).toBe('');
    expect(withImageServerId(null, 2)).toBe('');
  });
});

import { describe, expect, it } from 'vitest';

import { resolveMediaServerUrl } from '../media-server';

const browser = {
  hostname: '192.168.50.10',
  protocol: 'https:',
};

describe('resolveMediaServerUrl', () => {
  it('替换 {scheme} 和 {host} 占位符', () => {
    expect(
      resolveMediaServerUrl('{scheme}://{host}:5666/v/library/demo', browser),
    ).toBe('https://192.168.50.10:5666/v/library/demo');
  });

  it('兼容后端补全协议的 {host} 占位符', () => {
    expect(
      resolveMediaServerUrl('http://{host}:8096/web/index.html', browser),
    ).toBe('http://192.168.50.10:8096/web/index.html');
  });

  it('本地网桥地址自动替换为当前访问主机并保留媒体服务器端口', () => {
    expect(
      resolveMediaServerUrl('http://172.17.0.1:5666/v/library/demo', browser),
    ).toBe('http://192.168.50.10:5666/v/library/demo');
    expect(
      resolveMediaServerUrl('http://127.0.0.1:8096/web/index.html', browser),
    ).toBe('http://192.168.50.10:8096/web/index.html');
    expect(
      resolveMediaServerUrl('https://localhost:8920/web/index.html', browser),
    ).toBe('https://192.168.50.10:8920/web/index.html');
  });

  it('替换本地网桥主机时保留 hash 路由和查询参数', () => {
    expect(
      resolveMediaServerUrl(
        'http://172.17.0.1:8096/web/index.html#!/item?id=1&serverId=2',
        browser,
      ),
    ).toBe('http://192.168.50.10:8096/web/index.html#!/item?id=1&serverId=2');
  });

  it('固定的外部地址和相对代理地址保持不变', () => {
    const fixed = 'https://media.example.com/web/index.html';
    const relative = '/img/library/http%3A%2F%2Fexample.com%2Fcover.jpg';

    expect(resolveMediaServerUrl(fixed, browser)).toBe(fixed);
    expect(resolveMediaServerUrl(relative, browser)).toBe(relative);
  });

  it('空地址返回空字符串', () => {
    expect(resolveMediaServerUrl('', browser)).toBe('');
    expect(resolveMediaServerUrl(null, browser)).toBe('');
  });
});

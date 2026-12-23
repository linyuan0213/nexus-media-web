const LOCAL_BRIDGE_HOSTS = new Set([
  '0.0.0.0',
  '127.0.0.1',
  '172.17.0.1',
  '::1',
  'gateway.docker.internal',
  'host.docker.internal',
  'localhost',
]);

export interface MediaServerBrowserLocation {
  hostname: string;
  protocol: string;
}

function normalizeHostname(hostname: string): string {
  return hostname
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
    .replace(/\.$/, '');
}

function formatHostname(hostname: string): string {
  return hostname.includes(':') ? `[${hostname}]` : hostname;
}

function isLocalBridgeHost(hostname: string): boolean {
  const host = normalizeHostname(hostname);
  return LOCAL_BRIDGE_HOSTS.has(host) || host.startsWith('127.');
}

/**
 * 解析媒体服务器 URL：
 * 1. {scheme}/{host} 由当前浏览器访问地址替换；
 * 2. 127.0.0.1、localhost、172.17.0.1 等本地/网桥地址自动替换为当前访问主机，
 *    同时保留媒体服务器端口。
 */
export function resolveMediaServerUrl(
  url?: null | string,
  browserLocation: MediaServerBrowserLocation = window.location,
): string {
  if (!url) return '';

  const protocol = (browserLocation.protocol || 'http:').replace(/:$/, '');
  const hostname = normalizeHostname(browserLocation.hostname || 'localhost');
  const hostForUrl = formatHostname(hostname);
  const replaced = url
    .replace(/\{scheme\}/gi, protocol)
    .replace(/\{host\}/gi, hostForUrl);
  const absolute = replaced.startsWith('//')
    ? `${protocol}:${replaced}`
    : replaced;

  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(absolute)) return replaced;

  try {
    const parsed = new URL(absolute);
    if (isLocalBridgeHost(parsed.hostname)) {
      parsed.hostname = hostForUrl;
      return parsed.toString();
    }
  } catch {
    return replaced;
  }

  return replaced;
}

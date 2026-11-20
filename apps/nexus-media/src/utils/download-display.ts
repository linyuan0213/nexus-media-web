/** 下载任务展示用的动态颜色与统一状态。 */

const DOWNLOADER_COLOR_PALETTE = [
  'var(--tblr-indigo)',
  'var(--tblr-teal)',
  'var(--tblr-yellow)',
  'var(--tblr-orange)',
  'var(--tblr-cyan)',
  'var(--tblr-purple)',
  'var(--tblr-pink)',
  'var(--tblr-lime)',
];

export type DownloadDisplayState =
  | 'checking'
  | 'completed'
  | 'downloading'
  | 'error'
  | 'paused'
  | 'queued'
  | 'seeding'
  | 'unknown';

/** 下载器由插件动态注册，颜色不能按已知 client_id 写死。 */
export function getDownloaderColor(clientId?: string): string {
  const key = String(clientId || 'unknown');
  let hash = 0;
  for (const char of key) {
    hash = (hash * 31 + char.charCodeAt(0)) | 0;
  }
  return DOWNLOADER_COLOR_PALETTE[
    Math.abs(hash) % DOWNLOADER_COLOR_PALETTE.length
  ] as string;
}

/** 将各下载器原始状态统一为前端展示状态。 */
export function normalizeDownloadState(raw?: string): DownloadDisplayState {
  const state = String(raw || '')
    .trim()
    .toLowerCase()
    .replaceAll(/[\s_-]/g, '');
  if (!state) return 'unknown';
  if (state.includes('paused') || state.includes('stopped')) return 'paused';
  if (state.includes('queued') || state.includes('waiting')) return 'queued';
  if (state.includes('checking') || state.includes('verifying'))
    return 'checking';
  if (state.includes('error') || state.includes('missing')) return 'error';
  if (state.includes('seed') || state.includes('upload')) return 'seeding';
  if (state.includes('complete') || state.includes('finish'))
    return 'completed';
  if (
    state.includes('download') ||
    state.includes('activedl') ||
    state.includes('metadl') ||
    state === 'dl'
  )
    return 'downloading';
  return 'unknown';
}

export function downloadStateLabel(raw?: string): string {
  const state = normalizeDownloadState(raw);
  const labels: Record<DownloadDisplayState, string> = {
    checking: '校验中',
    completed: '已完成',
    downloading: '下载中',
    error: '异常',
    paused: '已暂停',
    queued: '排队中',
    seeding: '做种中',
    unknown: String(raw || ''),
  };
  return labels[state];
}

export function downloadStateIcon(raw?: string): string {
  const state = normalizeDownloadState(raw);
  const icons: Record<DownloadDisplayState, string> = {
    checking: 'lucide:shield-check',
    completed: 'lucide:check-circle-2',
    downloading: 'lucide:download',
    error: 'lucide:triangle-alert',
    paused: 'lucide:pause',
    queued: 'lucide:clock-3',
    seeding: 'lucide:upload',
    unknown: 'lucide:circle',
  };
  return icons[state];
}

export function downloadStateClass(raw?: string): string {
  return `state-${normalizeDownloadState(raw)}`;
}

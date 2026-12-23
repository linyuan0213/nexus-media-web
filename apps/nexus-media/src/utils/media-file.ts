import type { DirListItem } from '#/api/modules/media';

const MEDIA_EXTENSIONS = new Set([
  '3gp',
  'asf',
  'avi',
  'flv',
  'iso',
  'm2ts',
  'm4v',
  'mkv',
  'mov',
  'mp4',
  'mpeg',
  'mpg',
  'rmvb',
  'strm',
  'tp',
  'ts',
  'wmv',
]);

function extensionOf(item: Pick<DirListItem, 'ext' | 'name'>): string {
  const ext = String(item.ext || '')
    .trim()
    .replace(/^\./, '')
    .toLowerCase();
  if (ext) return ext;
  const name = String(item.name || '').trim();
  const dot = name.lastIndexOf('.');
  return dot >= 0 ? name.slice(dot + 1).toLowerCase() : '';
}

export function isScrapableMediaItem(
  item: Pick<DirListItem, 'ext' | 'is_dir' | 'name'>,
): boolean {
  if (item.is_dir) return true;
  return MEDIA_EXTENSIONS.has(extensionOf(item));
}

export function collectScrapablePaths(
  items: Array<Pick<DirListItem, 'ext' | 'is_dir' | 'name' | 'path'>>,
): string[] {
  return [
    ...new Set(
      items
        .filter((item) => isScrapableMediaItem(item))
        .map((item) => String(item.path || '').trim())
        .filter(Boolean),
    ),
  ];
}

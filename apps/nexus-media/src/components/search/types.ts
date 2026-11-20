export interface TorrentItem {
  id: string;
  seeders: number;
  enclosure: string;
  site: string;
  torrent_name: string;
  description: string;
  pageurl: string;
  uploadvalue: number;
  downloadvalue: number;
  size: string;
  respix: string;
  restype: string;
  reseffect: string;
  releasegroup: string;
  video_encode: string;
  labels: string[];
  seeds_season?: number;
  seeds_episode?: number;
  seeds_end_episode?: number;
}

export interface UniqueGroup {
  unique_info: Record<string, any>;
  torrent_list: TorrentItem[];
}

export interface GroupItem {
  group_info: { respix: string; restype: string };
  group_total: number;
  group_torrents: Record<string, UniqueGroup>;
}

export interface FilterState {
  season: string[];
  episode: string[];
  site: string[];
  releasegroup: string[];
  free: string[];
  video: string[];
  resolution: string[];
}

export interface SearchResult {
  title: string;
  key: string;
  tmdbid: string;
  type: string;
  type_key?: string;
  media_type_name?: string;
  year: string;
  vote: string;
  content_profile?: string;
  metadata_ref?: string;
  provider?: string;
  anchor_provider?: string;
  anchor_external_id?: string;
  identity_id?: string;
  poster: string;
  overview: string;
  fav: string;
  rssid: null | string;
  seeds_season?: null | number;
  seeds_episode?: null | number;
  seeds_end_episode?: null | number;
  filter: {
    episode?: string[];
    free: Array<{ name: string; value: string }>;
    releasegroup: string[];
    resolution?: string[];
    season?: string[];
    site: string[];
    video?: string[];
  };
  torrent_dict: Array<[string, Record<string, GroupItem>]>;
}

export interface SearchResultWithFilter extends SearchResult {
  activeFilters: FilterState;
}

export interface AdvancedSearchSiteOption {
  builtin: boolean;
  disabled: boolean;
  label: string;
  permissions: string[];
  plugin: boolean;
  source: string;
  sourceLabel: string;
  value: string;
  warning?: string;
}

export interface AdvancedSearchSourceOption {
  label: string;
  plugin: boolean;
  profile: string;
  value: string;
}

export interface AdvancedIndexerGroup {
  count: number;
  label: string;
  plugin: boolean;
  value: string;
  warning?: string;
  warningCount: number;
}

export interface MediaItem {
  id: number | string;
  title: string;
  year?: string;
  type?: string;
  media_type?: string;
  media_type_name?: string;
  content_profile?: string;
  metadata_ref?: string;
  provider?: string;
  anchor_provider?: string;
  anchor_external_id?: string;
  search_query?: string;
  studio?: string;
  vote?: number | string;
  image?: string;
  poster?: string;
  overview?: string;
  tmdb_id?: number | string;
  douban_id?: string;
  link?: string;
  links?: Array<{ label: string; url: string }>;
  sources?: string[];
  score?: number;
  fav?: string;
  rssid?: string;
}

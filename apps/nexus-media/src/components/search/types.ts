export interface TorrentItem {
  id: string;
  seeders: number;
  leechers?: number;
  enclosure: string;
  site: string;
  torrent_name: string;
  description: string;
  pageurl: string;
  uploadvalue: number;
  downloadvalue: number;
  size: string;
  size_bytes?: number;
  respix: string;
  restype: string;
  reseffect: string;
  releasegroup: string;
  video_encode: string;
  labels: string[];
  season_number: null | number;
  episode_number: null | number;
  episode_end: null | number;
  season_label: string;
  episode_label: string;
  seeds_season?: number;
  seeds_episode?: number;
  seeds_end_episode?: number;
}

export interface FacetPromo {
  name: string;
  value: string;
}

export interface FacetNumberOption {
  label: string;
  number: number;
}

export interface SearchFacets {
  episodes: FacetNumberOption[];
  promos: FacetPromo[];
  release_groups: string[];
  resolutions: string[];
  seasons: FacetNumberOption[];
  sites: string[];
  videos: string[];
}

export interface FilterState {
  episode: number[];
  free: string[];
  releasegroup: string[];
  resolution: string[];
  season: number[];
  site: string[];
  video: string[];
}

export interface SearchResult {
  title: string;
  key: string;
  tmdbid: string;
  type: string;
  type_key?: string;
  media_type_name?: string;
  media_kind?: string;
  year: string;
  vote: string;
  content_profile?: string;
  metadata_ref?: string;
  provider?: string;
  anchor_provider?: string;
  anchor_external_id?: string;
  identity_id?: string;
  poster: string;
  backdrop?: string;
  image?: string;
  overview: string;
  fav: string;
  rssid: null | string;
  seeds_season?: null | number;
  seeds_episode?: null | number;
  seeds_end_episode?: null | number;
  facets: SearchFacets;
  torrents: TorrentItem[];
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

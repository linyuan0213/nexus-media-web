export interface SiteForm {
  id?: number | string;
  name: string;
  pri: string;
  signurl: string;
  cookie: string;
  api_key: string;
  bearer_token: string;
  api_profile: string;
  spa_bearer_token: string;
  spa_visitor_id: string;
  spa_source: string;
  spa_updated_at: number;
  spa_configured: boolean;
  spa_synced: boolean;
  rssurl: string;
  public: boolean;
  site_public: boolean;
  rss_enable: boolean;
  brush_enable: boolean;
  statistic_enable: boolean;
  parse: boolean;
  unread_msg_notify: boolean;
  chrome: boolean;
  browser_persistent: boolean;
  fingerprint_source: 'fixed' | 'native' | 'user';
  fingerprint_profile_id: string;
  fingerprint_allow_simulated: boolean;
  fingerprint_on_incompatible: 'fallback_native' | 'reject';
  proxy: boolean;
  subtitle: boolean;
  tag: boolean;
  ua: string;
  headers: string;
  rule: string;
  download_setting: string;
  rate_limit: string;
  rate_burst: string;
  search_enabled: boolean;
}

export type SiteId = number | string;

export interface SiteItem {
  id: SiteId;
  name: string;
  display_name?: string;
  source_label?: string;
  source_icon?: string;
  pri?: number | string;
  priority?: number;
  signurl?: string;
  rssurl?: string;
  cookie?: string;
  api_key?: string;
  bearer_token?: string;
  headers?: string;
  note?: Record<string, any> | string;
  api_credentials?: Record<string, any>;
  api_profiles?: string[];
  has_api_credentials?: boolean;
  spa_configured?: boolean;
  spa_synced?: boolean;
  spa_source?: string;
  spa_updated_at?: number;
  public?: boolean;
  rss_enable?: boolean;
  brush_enable?: boolean;
  statistic_enable?: boolean;
  parse?: boolean;
  unread_msg_notify?: boolean;
  chrome?: boolean;
  fingerprint_source?: 'fixed' | 'native' | 'user';
  fingerprint_profile_id?: string;
  fingerprint_allow_simulated?: boolean;
  fingerprint_on_incompatible?: 'fallback_native' | 'reject';
  proxy?: boolean;
  subtitle?: boolean;
  tag?: boolean;
  rule?: string;
  download_setting?: string;
  rate_limit?: string;
  rate_burst?: string;
  rate_status?: {
    tokens?: null | number;
    burst?: null | number;
    waiting?: number;
    last_wait_ms?: number;
    blocked?: number;
    waited?: number;
  };
  /** 站点来源：builtin / jackett / prowlarr */
  source?: string;
  /** 是否为第三方索引器站点 */
  third_party?: boolean;
  /** 第三方站点是否启用 */
  enabled?: boolean;
  /** 站点默认设置 */
  default_settings?: Record<string, any>;
  /** 站点是否为公开/BT（来自引擎定义） */
  site_public?: boolean;
}

export interface SiteSelectOption {
  label: string;
  value: string;
}

export interface SiteDefinition {
  id: string;
  name: string;
  domain: string;
  type: string;
  public: boolean;
  domain_aliases: string[];
  encoding: string;
  detail_page_url: string;
}

/** 站点是否为公开/BT：手动覆盖(note.public) > 站点定义 > 运行时推断。 */
export function isPublicSite(
  site: Pick<SiteItem, 'note' | 'public' | 'site_public'>,
): boolean {
  let note: any = site.note;
  if (typeof note === 'string') {
    try {
      note = JSON.parse(note);
    } catch {
      note = undefined;
    }
  }
  const explicit = note && typeof note === 'object' ? note.public : undefined;
  if (typeof explicit === 'boolean') return explicit;
  if (typeof site.site_public === 'boolean') return site.site_public;
  return site.public === true;
}

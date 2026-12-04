export interface MenuItem {
  id: number;
  menu_name: string;
  menu_code: string;
  parent_id?: number;
  path?: string;
  icon?: string;
  component?: string;
  sort_order: number;
  menu_level: number;
  permission_code?: string;
  status: number;
  redirect?: string;
  keep_alive?: number;
  affix_tab?: number;
  hide_in_menu?: number;
  hide_in_tab?: number;
  hide_in_breadcrumb?: number;
  active_icon?: string;
  badge?: string;
  badge_type?: string;
  children?: MenuItem[];
  meta?: { icon?: string };
}

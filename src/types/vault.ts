export interface Category {
  id: string;
  name: string;
  icon: string;
  sort_order: number;
  asset_count: number;
}

export interface Collection {
  id: string;
  category_id: string;
  parent_id: string | null;
  name: string;
  description: string;
  accent_color: string;
  icon: string | null;
  default_view_mode: "uniform" | "masonry" | "list" | string;
  sort_order: number;
  asset_count: number;
  cover_thumbs: string[];
  created_at: number;
  updated_at: number;
}

export interface CategoryTreeNode {
  category: Category;
  collections: Collection[];
}

export interface ProjectPack {
  id: string;
  name: string;
  description: string;
  accent_color: string;
  asset_count: number;
  cover_thumbs: string[];
  created_at: number;
  updated_at: number;
}

export interface WatchFolder {
  id: string;
  folder_path: string;
  default_category_id: string | null;
  default_collection_id: string | null;
  auto_subcollections: boolean;
  last_synced_at: number | null;
  is_active: boolean;
}

export interface SmartCollection {
  id: string;
  name: string;
  rules_json: string;
  icon: string;
  created_at: number;
}

export interface AssetColor {
  hex: string;
  l: number;
  a: number;
  b: number;
  weight: number;
  rank: number;
}

export interface Asset {
  id: string;
  category_id: string;
  name: string;
  ext: string;
  mime_type: string;
  storage_mode: "managed" | "watched" | "native" | string;
  file_path: string;
  resolved_path: string;
  watch_folder_id: string | null;
  blake3_hash: string | null;
  file_size: number;
  width: number | null;
  height: number | null;
  duration_ms: number | null;
  metadata_json: string;
  thumb_path: string | null;
  resolved_thumb_path: string | null;
  waveform_path: string | null;
  resolved_waveform_path: string | null;
  custom_cover_path: string | null;
  resolved_custom_cover_path: string | null;
  source_url: string;
  notes: string;
  rating: number;
  is_favorite: boolean;
  is_missing: boolean;
  use_count: number;
  last_used_at: number | null;
  created_at: number;
  updated_at: number;
  colors: AssetColor[];
  tags: string[];
  collection_ids: string[];
  project_pack_ids: string[];
}

export interface AssetQuery {
  view?: "all" | "uncategorized" | "favorites" | "recent" | "missing";
  category_id?: string;
  collection_id?: string;
  project_pack_id?: string;
  search?: string;
  color_hex?: string;
  color_tolerance?: number;
  ext?: string;
  tag?: string;
  min_rating?: number;
  storage_mode?: string;
  sort_by?: "created_at" | "name" | "file_size" | "rating" | "last_used_at";
  sort_dir?: "asc" | "desc";
  limit?: number;
  offset?: number;
}

export interface AssetQueryResult {
  assets: Asset[];
  total: number;
}

export interface ImportSummary {
  imported: Asset[];
  duplicates: string[];
  skipped: string[];
  created_collections: Collection[];
}

export interface NativeAssetInput {
  category_id: string;
  name: string;
  ext: string;
  content: string;
  metadata_json?: string;
  source_url?: string;
  notes?: string;
  tags: string[];
  collection_id?: string;
  colors_hex?: string[];
}

export interface UpdateAssetInput {
  name?: string;
  category_id?: string;
  notes?: string;
  source_url?: string;
  rating?: number;
  is_favorite?: boolean;
  tags?: string[];
  metadata_json?: string;
}

export interface VaultInfo {
  name: string;
  path: string;
  schema_version: number;
  created_at: number;
}

export interface VaultStats {
  total_assets: number;
  uncategorized_count: number;
  favorites_count: number;
  recent_count: number;
  missing_count: number;
  total_collections: number;
  total_project_packs: number;
  active_watch_folders: number;
  managed_bytes: number;
  cache_bytes: number;
  db_bytes: number;
}

export interface AppConfig {
  active_vault_path: string | null;
  recent_vaults: VaultInfo[];
}

export interface BootstrapInfo {
  config: AppConfig;
  active_vault: VaultInfo | null;
  default_vault_dir: string;
}

export interface McpConfigInfo {
  binary_path: string;
  vault_path: string;
  config_json: string;
}

export type ViewMode = "uniform" | "masonry" | "list";
export type PreviewBg = "white" | "checker" | "dark";
export type SmartView = "all" | "uncategorized" | "favorites" | "recent" | "missing";

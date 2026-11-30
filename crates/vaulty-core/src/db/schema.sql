PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
PRAGMA busy_timeout = 5000;

CREATE TABLE IF NOT EXISTS categories (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    icon TEXT NOT NULL,
    sort_order INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS collections (
    id TEXT PRIMARY KEY,
    category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
    parent_id TEXT REFERENCES collections(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    accent_color TEXT NOT NULL DEFAULT '#7C3AED',
    icon TEXT,
    default_view_mode TEXT NOT NULL DEFAULT 'uniform',
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_collections_category ON collections(category_id);
CREATE INDEX IF NOT EXISTS idx_collections_parent ON collections(parent_id);

CREATE TABLE IF NOT EXISTS project_packs (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    accent_color TEXT NOT NULL DEFAULT '#7C3AED',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS watch_folders (
    id TEXT PRIMARY KEY,
    folder_path TEXT NOT NULL UNIQUE,
    default_category_id TEXT REFERENCES categories(id) ON DELETE SET NULL,
    default_collection_id TEXT REFERENCES collections(id) ON DELETE SET NULL,
    auto_subcollections INTEGER NOT NULL DEFAULT 1,
    last_synced_at INTEGER,
    is_active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS assets (
    id TEXT PRIMARY KEY,
    category_id TEXT NOT NULL REFERENCES categories(id),
    name TEXT NOT NULL,
    ext TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    storage_mode TEXT NOT NULL,
    file_path TEXT NOT NULL,
    watch_folder_id TEXT REFERENCES watch_folders(id) ON DELETE SET NULL,
    blake3_hash TEXT,
    file_size INTEGER NOT NULL DEFAULT 0,
    width INTEGER,
    height INTEGER,
    duration_ms INTEGER,
    metadata_json TEXT NOT NULL DEFAULT '{}',
    thumb_path TEXT,
    waveform_path TEXT,
    custom_cover_path TEXT,
    source_url TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    rating INTEGER NOT NULL DEFAULT 0,
    is_favorite INTEGER NOT NULL DEFAULT 0,
    is_missing INTEGER NOT NULL DEFAULT 0,
    use_count INTEGER NOT NULL DEFAULT 0,
    last_used_at INTEGER,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_assets_category ON assets(category_id);
CREATE INDEX IF NOT EXISTS idx_assets_hash ON assets(blake3_hash);
CREATE INDEX IF NOT EXISTS idx_assets_watch ON assets(watch_folder_id);
CREATE INDEX IF NOT EXISTS idx_assets_created ON assets(created_at DESC);

CREATE TABLE IF NOT EXISTS asset_collections (
    asset_id TEXT NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
    collection_id TEXT NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
    added_at INTEGER NOT NULL,
    PRIMARY KEY (asset_id, collection_id)
);

CREATE INDEX IF NOT EXISTS idx_asset_collections_col ON asset_collections(collection_id);

CREATE TABLE IF NOT EXISTS asset_project_packs (
    asset_id TEXT NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
    pack_id TEXT NOT NULL REFERENCES project_packs(id) ON DELETE CASCADE,
    added_at INTEGER NOT NULL,
    PRIMARY KEY (asset_id, pack_id)
);

CREATE INDEX IF NOT EXISTS idx_asset_packs_pack ON asset_project_packs(pack_id);

CREATE TABLE IF NOT EXISTS asset_colors (
    asset_id TEXT NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
    hex TEXT NOT NULL,
    l REAL NOT NULL,
    a REAL NOT NULL,
    b REAL NOT NULL,
    weight REAL NOT NULL,
    rank INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_asset_colors_asset ON asset_colors(asset_id);

CREATE TABLE IF NOT EXISTS tags (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS asset_tags (
    asset_id TEXT NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
    tag_id TEXT NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
    PRIMARY KEY (asset_id, tag_id)
);

CREATE INDEX IF NOT EXISTS idx_asset_tags_tag ON asset_tags(tag_id);

CREATE TABLE IF NOT EXISTS smart_collections (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    rules_json TEXT NOT NULL,
    icon TEXT NOT NULL DEFAULT 'sparkles',
    created_at INTEGER NOT NULL
);

CREATE VIRTUAL TABLE IF NOT EXISTS assets_fts USING fts5(
    asset_id UNINDEXED,
    name,
    ext,
    notes,
    source_url,
    tags_text,
    content_text
);

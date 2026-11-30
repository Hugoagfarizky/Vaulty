use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Category {
    pub id: String,
    pub name: String,
    pub icon: String,
    pub sort_order: i64,
    pub asset_count: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Collection {
    pub id: String,
    pub category_id: String,
    pub parent_id: Option<String>,
    pub name: String,
    pub description: String,
    pub accent_color: String,
    pub icon: Option<String>,
    pub default_view_mode: String,
    pub sort_order: i64,
    pub asset_count: i64,
    pub cover_thumbs: Vec<String>,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CategoryTreeNode {
    pub category: Category,
    pub collections: Vec<Collection>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProjectPack {
    pub id: String,
    pub name: String,
    pub description: String,
    pub accent_color: String,
    pub asset_count: i64,
    pub cover_thumbs: Vec<String>,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WatchFolder {
    pub id: String,
    pub folder_path: String,
    pub default_category_id: Option<String>,
    pub default_collection_id: Option<String>,
    pub auto_subcollections: bool,
    pub last_synced_at: Option<i64>,
    pub is_active: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SmartCollection {
    pub id: String,
    pub name: String,
    pub rules_json: String,
    pub icon: String,
    pub created_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AssetColor {
    pub hex: String,
    pub l: f64,
    pub a: f64,
    pub b: f64,
    pub weight: f64,
    pub rank: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Asset {
    pub id: String,
    pub category_id: String,
    pub name: String,
    pub ext: String,
    pub mime_type: String,
    pub storage_mode: String,
    pub file_path: String,
    pub resolved_path: String,
    pub watch_folder_id: Option<String>,
    pub blake3_hash: Option<String>,
    pub file_size: i64,
    pub width: Option<i64>,
    pub height: Option<i64>,
    pub duration_ms: Option<i64>,
    pub metadata_json: String,
    pub thumb_path: Option<String>,
    pub resolved_thumb_path: Option<String>,
    pub waveform_path: Option<String>,
    pub resolved_waveform_path: Option<String>,
    pub custom_cover_path: Option<String>,
    pub resolved_custom_cover_path: Option<String>,
    pub source_url: String,
    pub notes: String,
    pub rating: i64,
    pub is_favorite: bool,
    pub is_missing: bool,
    pub use_count: i64,
    pub last_used_at: Option<i64>,
    pub created_at: i64,
    pub updated_at: i64,
    pub colors: Vec<AssetColor>,
    pub tags: Vec<String>,
    pub collection_ids: Vec<String>,
    pub project_pack_ids: Vec<String>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct AssetQuery {
    pub view: Option<String>, // "all" | "uncategorized" | "favorites" | "recent"
    pub category_id: Option<String>,
    pub collection_id: Option<String>,
    pub project_pack_id: Option<String>,
    pub search: Option<String>,
    pub color_hex: Option<String>,
    pub color_tolerance: Option<f64>,
    pub ext: Option<String>,
    pub tag: Option<String>,
    pub min_rating: Option<i64>,
    pub storage_mode: Option<String>,
    pub sort_by: Option<String>, // "created_at" | "name" | "file_size" | "rating" | "last_used_at"
    pub sort_dir: Option<String>, // "asc" | "desc"
    pub limit: Option<i64>,
    pub offset: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AssetQueryResult {
    pub assets: Vec<Asset>,
    pub total: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ImportSummary {
    pub imported: Vec<Asset>,
    pub duplicates: Vec<String>,
    pub skipped: Vec<String>,
    pub created_collections: Vec<Collection>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NativeAssetInput {
    pub category_id: String,
    pub name: String,
    pub ext: String,
    pub content: String,
    pub metadata_json: Option<String>,
    pub source_url: Option<String>,
    pub notes: Option<String>,
    pub tags: Vec<String>,
    pub collection_id: Option<String>,
    pub colors_hex: Option<Vec<String>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateAssetInput {
    pub name: Option<String>,
    pub category_id: Option<String>,
    pub notes: Option<String>,
    pub source_url: Option<String>,
    pub rating: Option<i64>,
    pub is_favorite: Option<bool>,
    pub tags: Option<Vec<String>>,
    pub metadata_json: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VaultInfo {
    pub name: String,
    pub path: String,
    pub schema_version: i64,
    pub created_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VaultStats {
    pub total_assets: i64,
    pub uncategorized_count: i64,
    pub favorites_count: i64,
    pub recent_count: i64,
    pub missing_count: i64,
    pub total_collections: i64,
    pub total_project_packs: i64,
    pub active_watch_folders: i64,
    pub managed_bytes: u64,
    pub cache_bytes: u64,
    pub db_bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppConfig {
    pub active_vault_path: Option<String>,
    pub recent_vaults: Vec<VaultInfo>,
}

impl Default for AppConfig {
    fn default() -> Self {
        Self {
            active_vault_path: None,
            recent_vaults: Vec::new(),
        }
    }
}

pub const BUILTIN_CATEGORIES: &[(&str, &str, &str, i64)] = &[
    ("design", "Design & Vector", "shapes", 1),
    ("photo", "Foto & Raster", "image", 2),
    ("audio", "Audio & SFX", "music", 3),
    ("video", "Video & Motion", "film", 4),
    ("font", "Font & Tipografi", "type", 5),
    ("3d", "3D, Texture & HDRI", "box", 6),
    ("palette", "Color & Brand Kit", "palette", 7),
    ("snippet", "Code & Shaders", "code", 8),
    ("preset", "Brush, Preset & LUT", "sliders", 9),
    ("reference", "Reference & Moodboard", "bookmark", 10),
    ("prompt", "AI Prompts & Skills", "sparkles", 11),
    ("github", "GitHub Repos", "git-branch", 12),
    ("template", "UI & Templates", "layout-template", 13),
    ("tools", "API, Tools & CLI", "terminal", 14),
    ("docs", "Docs & Proposals", "file-text", 15),
    ("dataset", "Mock Data & Datasets", "database", 16),
];

pub fn classify_extension(ext: &str) -> &'static str {
    match ext.to_lowercase().as_str() {
        "svg" | "psd" | "ai" | "eps" | "fig" | "sketch" | "xd" | "afdesign" => "design",
        "png" | "jpg" | "jpeg" | "webp" | "avif" | "bmp" | "tiff" | "tif" | "ico" | "heic"
        | "raw" | "dng" | "cr2" => "photo",
        "mp3" | "wav" | "flac" | "ogg" | "m4a" | "aiff" | "aif" | "aac" | "opus" | "wma" => "audio",
        "mp4" | "mov" | "webm" | "mkv" | "avi" | "gif" | "lottie" => "video",
        "ttf" | "otf" | "woff" | "woff2" => "font",
        "glb" | "gltf" | "obj" | "fbx" | "stl" | "blend" | "hdr" | "exr" | "usdz" | "mtl" => "3d",
        "ase" | "gpl" | "aco" | "vaulty-palette" => "palette",
        "css" | "scss" | "html" | "js" | "jsx" | "ts" | "tsx" | "rs" | "glsl" | "wgsl" | "hlsl"
        | "py" | "sql" | "toml" | "yaml" | "yml" => "snippet",
        "abr" | "cube" | "xmp" | "lrtemplate" | "ffx" | "prfpset" | "3dl" | "look" => "preset",
        "url" | "webloc" | "bookmark" => "reference",
        "prompt" | "cursorrules" | "skill" => "prompt",
        "repo" => "github",
        "pptx" | "key" | "zip" => "template",
        "sh" | "ps1" | "bat" | "cmd" | "tool" => "tools",
        "pdf" | "md" | "txt" | "docx" | "doc" | "rtf" => "docs",
        "csv" | "tsv" | "xml" | "ndjson" | "json" => "dataset",
        _ => "reference",
    }
}

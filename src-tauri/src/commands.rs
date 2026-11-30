use crate::watcher::WatchManager;
use parking_lot::Mutex;
use serde::{Deserialize, Serialize};
use serde_json::json;
use std::path::PathBuf;
use std::sync::Arc;
use tauri::{AppHandle, Emitter, State};
use vaulty_core::models::*;
use vaulty_core::vault::{
    default_vault_parent_dir, load_app_config, register_recent_vault, Vault,
};

pub struct AppState {
    pub vault: Arc<Mutex<Option<Vault>>>,
    pub watch_manager: WatchManager,
}

impl AppState {
    pub fn new() -> Self {
        Self {
            vault: Arc::new(Mutex::new(None)),
            watch_manager: WatchManager::new(),
        }
    }
}

fn with_vault<T, F>(state: &State<'_, AppState>, f: F) -> Result<T, String>
where
    F: FnOnce(&Vault) -> anyhow::Result<T>,
{
    let guard = state.vault.lock();
    let v = guard
        .as_ref()
        .ok_or_else(|| "No active Vault is open".to_string())?;
    f(v).map_err(|e| e.to_string())
}

// -----------------------------------------------------------------------------
// Vault Lifecycle & App Config
// -----------------------------------------------------------------------------

#[derive(Serialize)]
pub struct BootstrapInfo {
    pub config: AppConfig,
    pub active_vault: Option<VaultInfo>,
    pub default_vault_dir: String,
}

#[tauri::command]
pub fn get_bootstrap(app: AppHandle, state: State<'_, AppState>) -> Result<BootstrapInfo, String> {
    let cfg = load_app_config();
    let default_dir = default_vault_parent_dir().to_string_lossy().to_string();

    // Auto-open active vault if present and exists
    let mut active_info = None;
    {
        let mut guard = state.vault.lock();
        if let Some(v) = guard.as_ref() {
            active_info = Some(v.info.clone());
        } else if let Some(ref vp) = cfg.active_vault_path {
            let p = PathBuf::from(vp);
            if p.exists() {
                if let Ok(v) = Vault::open(&p) {
                    active_info = Some(v.info.clone());
                    *guard = Some(v);
                }
            }
        }
    }

    if active_info.is_some() {
        state.watch_manager.start_watching_vault(&app, &state.vault);
    }

    Ok(BootstrapInfo {
        config: cfg,
        active_vault: active_info,
        default_vault_dir: default_dir,
    })
}

#[tauri::command]
pub fn create_vault(
    app: AppHandle,
    state: State<'_, AppState>,
    path: String,
    name: String,
) -> Result<VaultInfo, String> {
    let vault = Vault::create(&PathBuf::from(&path), &name).map_err(|e| e.to_string())?;
    let info = vault.info.clone();
    let _ = register_recent_vault(&info);
    {
        let mut guard = state.vault.lock();
        *guard = Some(vault);
    }
    state.watch_manager.start_watching_vault(&app, &state.vault);
    let _ = app.emit("vaulty://library-updated", "vault-created");
    Ok(info)
}

#[tauri::command]
pub fn open_vault(
    app: AppHandle,
    state: State<'_, AppState>,
    path: String,
) -> Result<VaultInfo, String> {
    let vault = Vault::open(&PathBuf::from(&path)).map_err(|e| e.to_string())?;
    let info = vault.info.clone();
    let _ = register_recent_vault(&info);
    {
        let mut guard = state.vault.lock();
        *guard = Some(vault);
    }
    state.watch_manager.start_watching_vault(&app, &state.vault);
    let _ = app.emit("vaulty://library-updated", "vault-opened");
    Ok(info)
}

#[tauri::command]
pub fn get_vault_stats(state: State<'_, AppState>) -> Result<VaultStats, String> {
    with_vault(&state, |v| v.db.get_vault_stats())
}

#[tauri::command]
pub fn clear_vault_cache(state: State<'_, AppState>) -> Result<u64, String> {
    with_vault(&state, |v| v.clear_cache())
}

// -----------------------------------------------------------------------------
// Categories, Category-Scoped Collections & Project Packs
// -----------------------------------------------------------------------------

#[tauri::command]
pub fn list_category_tree(state: State<'_, AppState>) -> Result<Vec<CategoryTreeNode>, String> {
    with_vault(&state, |v| v.db.list_category_tree())
}

#[derive(Deserialize)]
pub struct CreateCollectionArgs {
    pub category_id: String,
    pub parent_id: Option<String>,
    pub name: String,
    pub description: Option<String>,
    pub accent_color: Option<String>,
    pub icon: Option<String>,
    pub default_view_mode: Option<String>,
}

#[tauri::command]
pub fn create_collection(
    state: State<'_, AppState>,
    args: CreateCollectionArgs,
) -> Result<Collection, String> {
    with_vault(&state, |v| {
        v.db.create_collection(
            &args.category_id,
            args.parent_id.as_deref(),
            &args.name,
            args.description.as_deref(),
            args.accent_color.as_deref(),
            args.icon.as_deref(),
            args.default_view_mode.as_deref(),
        )
    })
}

#[derive(Deserialize)]
pub struct UpdateCollectionArgs {
    pub id: String,
    pub name: Option<String>,
    pub description: Option<String>,
    pub accent_color: Option<String>,
    pub icon: Option<String>,
    pub default_view_mode: Option<String>,
}

#[tauri::command]
pub fn update_collection(
    state: State<'_, AppState>,
    args: UpdateCollectionArgs,
) -> Result<Collection, String> {
    with_vault(&state, |v| {
        v.db.update_collection(
            &args.id,
            args.name.as_deref(),
            args.description.as_deref(),
            args.accent_color.as_deref(),
            args.icon.as_deref(),
            args.default_view_mode.as_deref(),
        )
    })
}

#[tauri::command]
pub fn delete_collection(
    state: State<'_, AppState>,
    id: String,
    delete_assets: bool,
) -> Result<(), String> {
    with_vault(&state, |v| v.db.delete_collection(&id, delete_assets))
}

#[tauri::command]
pub fn list_project_packs(state: State<'_, AppState>) -> Result<Vec<ProjectPack>, String> {
    with_vault(&state, |v| v.db.list_project_packs())
}

#[tauri::command]
pub fn create_project_pack(
    state: State<'_, AppState>,
    name: String,
    description: Option<String>,
    accent_color: Option<String>,
) -> Result<ProjectPack, String> {
    with_vault(&state, |v| {
        v.db.create_project_pack(&name, description.as_deref(), accent_color.as_deref())
    })
}

#[tauri::command]
pub fn delete_project_pack(state: State<'_, AppState>, id: String) -> Result<(), String> {
    with_vault(&state, |v| v.db.delete_project_pack(&id))
}

#[tauri::command]
pub fn assign_assets_to_collection(
    state: State<'_, AppState>,
    asset_ids: Vec<String>,
    collection_id: String,
) -> Result<(), String> {
    with_vault(&state, |v| v.db.assign_assets_to_collection(&asset_ids, &collection_id))
}

#[tauri::command]
pub fn remove_assets_from_collection(
    state: State<'_, AppState>,
    asset_ids: Vec<String>,
    collection_id: String,
) -> Result<(), String> {
    with_vault(&state, |v| v.db.remove_assets_from_collection(&asset_ids, &collection_id))
}

#[tauri::command]
pub fn assign_assets_to_pack(
    state: State<'_, AppState>,
    asset_ids: Vec<String>,
    pack_id: String,
) -> Result<(), String> {
    with_vault(&state, |v| v.db.assign_assets_to_pack(&asset_ids, &pack_id))
}

#[tauri::command]
pub fn remove_assets_from_pack(
    state: State<'_, AppState>,
    asset_ids: Vec<String>,
    pack_id: String,
) -> Result<(), String> {
    with_vault(&state, |v| v.db.remove_assets_from_pack(&asset_ids, &pack_id))
}

#[tauri::command]
pub fn export_project_pack(
    state: State<'_, AppState>,
    pack_id: String,
    destination_dir: String,
) -> Result<Vec<String>, String> {
    with_vault(&state, |v| {
        let out = v.export_project_pack(&pack_id, &PathBuf::from(&destination_dir))?;
        Ok(out
            .into_iter()
            .map(|p| p.to_string_lossy().to_string())
            .collect())
    })
}

// -----------------------------------------------------------------------------
// Assets: Query, Import, Native Create, Metadata, Content, Drag-Out
// -----------------------------------------------------------------------------

#[tauri::command]
pub fn query_assets(
    state: State<'_, AppState>,
    query: AssetQuery,
) -> Result<AssetQueryResult, String> {
    with_vault(&state, |v| v.db.query_assets(&query))
}

#[tauri::command]
pub fn import_files(
    app: AppHandle,
    state: State<'_, AppState>,
    paths: Vec<String>,
    copy_to_managed: bool,
    override_category: Option<String>,
    target_collection_id: Option<String>,
) -> Result<ImportSummary, String> {
    let pb: Vec<PathBuf> = paths.into_iter().map(PathBuf::from).collect();
    let res = with_vault(&state, |v| {
        v.import_files(
            &pb,
            copy_to_managed,
            override_category.as_deref(),
            target_collection_id.as_deref(),
            None,
        )
    })?;
    let _ = app.emit("vaulty://library-updated", "import");
    Ok(res)
}

#[tauri::command]
pub fn import_folder_as_collection(
    app: AppHandle,
    state: State<'_, AppState>,
    folder_path: String,
    copy_to_managed: bool,
    category_id: String,
    parent_collection_id: Option<String>,
    auto_subcollections: bool,
) -> Result<ImportSummary, String> {
    let res = with_vault(&state, |v| {
        v.import_folder_as_collection(
            &PathBuf::from(&folder_path),
            copy_to_managed,
            &category_id,
            parent_collection_id.as_deref(),
            auto_subcollections,
            None,
        )
    })?;
    let _ = app.emit("vaulty://library-updated", "import-folder");
    Ok(res)
}

#[tauri::command]
pub fn create_native_asset(
    app: AppHandle,
    state: State<'_, AppState>,
    input: NativeAssetInput,
) -> Result<Asset, String> {
    let asset = with_vault(&state, |v| v.create_native_asset(&input))?;
    let _ = app.emit("vaulty://library-updated", "native-create");
    Ok(asset)
}

#[tauri::command]
pub fn update_asset_metadata(
    state: State<'_, AppState>,
    id: String,
    input: UpdateAssetInput,
) -> Result<Asset, String> {
    with_vault(&state, |v| v.db.update_asset_metadata(&id, &input))
}

#[tauri::command]
pub fn bulk_update_assets(
    state: State<'_, AppState>,
    asset_ids: Vec<String>,
    add_tags: Option<Vec<String>>,
    rating: Option<i64>,
    is_favorite: Option<bool>,
    collection_id: Option<String>,
) -> Result<usize, String> {
    with_vault(&state, |v| {
        if let Some(cid) = collection_id.as_deref() {
            v.db.assign_assets_to_collection(&asset_ids, cid)?;
        }
        let mut updated = 0;
        for id in &asset_ids {
            if let Some(existing) = v.db.hydrate_asset(id)? {
                let mut merged_tags = existing.tags.clone();
                if let Some(extra) = &add_tags {
                    for t in extra {
                        if !merged_tags.iter().any(|x| x.eq_ignore_ascii_case(t)) {
                            merged_tags.push(t.clone());
                        }
                    }
                }
                v.db.update_asset_metadata(
                    id,
                    &UpdateAssetInput {
                        name: None,
                        category_id: None,
                        notes: None,
                        source_url: None,
                        rating,
                        is_favorite,
                        tags: if add_tags.is_some() {
                            Some(merged_tags)
                        } else {
                            None
                        },
                        metadata_json: None,
                    },
                )?;
                updated += 1;
            }
        }
        Ok(updated)
    })
}

#[tauri::command]
pub fn set_asset_custom_cover(
    state: State<'_, AppState>,
    asset_id: String,
    cover_path: String,
) -> Result<Asset, String> {
    with_vault(&state, |v| {
        v.set_asset_custom_cover(&asset_id, &PathBuf::from(&cover_path))
    })
}

#[tauri::command]
pub fn delete_assets(
    state: State<'_, AppState>,
    asset_ids: Vec<String>,
    delete_managed_files: bool,
) -> Result<usize, String> {
    with_vault(&state, |v| v.db.delete_assets(&asset_ids, delete_managed_files))
}

#[tauri::command]
pub fn read_asset_text(state: State<'_, AppState>, asset_id: String) -> Result<String, String> {
    with_vault(&state, |v| {
        let asset = v
            .db
            .hydrate_asset(&asset_id)?
            .ok_or_else(|| anyhow::anyhow!("Asset not found"))?;
        let _ = v.db.record_asset_usage(&asset_id);
        let text = std::fs::read_to_string(&asset.resolved_path)?;
        Ok(text)
    })
}

#[tauri::command]
pub fn read_asset_waveform(
    state: State<'_, AppState>,
    asset_id: String,
) -> Result<Vec<f32>, String> {
    with_vault(&state, |v| {
        let asset = v
            .db
            .hydrate_asset(&asset_id)?
            .ok_or_else(|| anyhow::anyhow!("Asset not found"))?;
        if let Some(wf) = asset.resolved_waveform_path {
            if let Ok(raw) = std::fs::read_to_string(wf) {
                if let Ok(peaks) = serde_json::from_str::<Vec<f32>>(&raw) {
                    return Ok(peaks);
                }
            }
        }
        Ok(vec![0.25; 64])
    })
}

#[tauri::command]
pub fn record_asset_usage(state: State<'_, AppState>, asset_id: String) -> Result<(), String> {
    with_vault(&state, |v| v.db.record_asset_usage(&asset_id))
}

#[tauri::command]
pub fn copy_asset_to_project(
    state: State<'_, AppState>,
    asset_id: String,
    target_dir: String,
) -> Result<String, String> {
    with_vault(&state, |v| {
        let dest = v.copy_asset_to_project(&asset_id, &PathBuf::from(&target_dir), None)?;
        Ok(dest.to_string_lossy().to_string())
    })
}

#[tauri::command]
pub fn list_tags(state: State<'_, AppState>) -> Result<Vec<(String, i64)>, String> {
    with_vault(&state, |v| v.db.list_tags())
}

#[tauri::command]
pub fn reveal_in_explorer(path: String) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("explorer")
            .args(["/select,", &path])
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .args(["-R", &path])
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(target_os = "linux")]
    {
        if let Some(parent) = std::path::Path::new(&path).parent() {
            let _ = std::process::Command::new("xdg-open").arg(parent).spawn();
        }
    }
    Ok(())
}

#[tauri::command]
pub fn start_native_drag(
    _window: tauri::WebviewWindow,
    paths: Vec<String>,
    _icon_path: Option<String>,
) -> Result<(), String> {
    // Fallback hook kept for IPC compatibility; direct Copy to Project, Copy Path, and Reveal in Explorer handle instant transfer cleanly.
    let _ = paths;
    Ok(())
}

// -----------------------------------------------------------------------------
// Watch Folders & Smart Collections
// -----------------------------------------------------------------------------

#[tauri::command]
pub fn list_watch_folders(state: State<'_, AppState>) -> Result<Vec<WatchFolder>, String> {
    with_vault(&state, |v| v.db.list_watch_folders())
}

#[tauri::command]
pub fn add_watch_folder(
    app: AppHandle,
    state: State<'_, AppState>,
    folder_path: String,
    default_category_id: Option<String>,
    default_collection_id: Option<String>,
    auto_subcollections: bool,
) -> Result<WatchFolder, String> {
    let wf = with_vault(&state, |v| {
        let created = v.db.add_watch_folder(
            &folder_path,
            default_category_id.as_deref(),
            default_collection_id.as_deref(),
            auto_subcollections,
        )?;
        let _ = v.sync_watch_folder(&created);
        Ok(created)
    })?;
    state.watch_manager.start_watching_vault(&app, &state.vault);
    let _ = app.emit("vaulty://library-updated", "watch-added");
    Ok(wf)
}

#[tauri::command]
pub fn remove_watch_folder(
    app: AppHandle,
    state: State<'_, AppState>,
    id: String,
    remove_indexed_assets: bool,
) -> Result<(), String> {
    state.watch_manager.stop_folder(&id);
    with_vault(&state, |v| v.db.remove_watch_folder(&id, remove_indexed_assets))?;
    let _ = app.emit("vaulty://library-updated", "watch-removed");
    Ok(())
}

#[tauri::command]
pub fn rescan_watch_folder(
    app: AppHandle,
    state: State<'_, AppState>,
    id: String,
) -> Result<ImportSummary, String> {
    let res = with_vault(&state, |v| {
        let all = v.db.list_watch_folders()?;
        let wf = all
            .into_iter()
            .find(|w| w.id == id)
            .ok_or_else(|| anyhow::anyhow!("Watch folder not found"))?;
        v.sync_watch_folder(&wf)
    })?;
    let _ = app.emit("vaulty://library-updated", "watch-rescanned");
    Ok(res)
}

#[tauri::command]
pub fn list_smart_collections(state: State<'_, AppState>) -> Result<Vec<SmartCollection>, String> {
    with_vault(&state, |v| v.db.list_smart_collections())
}

#[tauri::command]
pub fn save_smart_collection(
    state: State<'_, AppState>,
    name: String,
    rules_json: String,
    icon: Option<String>,
) -> Result<SmartCollection, String> {
    with_vault(&state, |v| {
        v.db.save_smart_collection(&name, &rules_json, icon.as_deref())
    })
}

#[tauri::command]
pub fn delete_smart_collection(state: State<'_, AppState>, id: String) -> Result<(), String> {
    with_vault(&state, |v| v.db.delete_smart_collection(&id))
}

// -----------------------------------------------------------------------------
// Built-in MCP Server Config Snippet for AI Agents
// -----------------------------------------------------------------------------

#[derive(Serialize)]
pub struct McpConfigInfo {
    pub binary_path: String,
    pub vault_path: String,
    pub config_json: String,
}

#[tauri::command]
pub fn get_mcp_config(state: State<'_, AppState>) -> Result<McpConfigInfo, String> {
    let vault_path = with_vault(&state, |v| Ok(v.info.path.clone()))?;

    // Resolve vaulty-mcp.exe beside current executable or in Drive D target/release
    let exe_sibling = std::env::current_exe()
        .ok()
        .and_then(|p| p.parent().map(|d| d.join(if cfg!(windows) { "vaulty-mcp.exe" } else { "vaulty-mcp" })));

    let binary_path = if let Some(ref p) = exe_sibling {
        if p.exists() {
            p.to_string_lossy().to_string()
        } else {
            "D:\\Github\\Vaulty\\target\\release\\vaulty-mcp.exe".to_string()
        }
    } else {
        "D:\\Github\\Vaulty\\target\\release\\vaulty-mcp.exe".to_string()
    };

    let snippet = json!({
        "mcpServers": {
            "vaulty": {
                "command": binary_path,
                "args": ["--vault", vault_path]
            }
        }
    });

    Ok(McpConfigInfo {
        binary_path,
        vault_path,
        config_json: serde_json::to_string_pretty(&snippet).unwrap_or_default(),
    })
}

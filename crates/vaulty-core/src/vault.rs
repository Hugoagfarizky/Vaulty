use crate::color::hex_to_asset_color;
use crate::db::Database;
use crate::indexer::index_file;
use crate::models::*;
use anyhow::{anyhow, Context, Result};
use chrono::Utc;
use serde_json::json;
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use uuid::Uuid;

pub struct Vault {
    pub info: VaultInfo,
    pub root: PathBuf,
    pub db: Database,
}

/// Prefer Drive D on Windows so C: stays completely clean, falling back gracefully on other setups.
pub fn default_config_dir() -> PathBuf {
    if let Ok(env_dir) = std::env::var("VAULTY_CONFIG_DIR") {
        return PathBuf::from(env_dir);
    }
    if Path::new("D:\\").exists() {
        return PathBuf::from("D:\\Vaulty\\.config");
    }
    dirs::config_dir()
        .unwrap_or_else(|| PathBuf::from("."))
        .join("Vaulty")
}

pub fn default_vault_parent_dir() -> PathBuf {
    if Path::new("D:\\").exists() {
        return PathBuf::from("D:\\Vaulty");
    }
    dirs::document_dir()
        .unwrap_or_else(|| PathBuf::from("."))
        .join("Vaulty")
}

pub fn load_app_config() -> AppConfig {
    let cfg_path = default_config_dir().join("config.json");
    if let Ok(raw) = std::fs::read_to_string(&cfg_path) {
        if let Ok(cfg) = serde_json::from_str::<AppConfig>(&raw) {
            return cfg;
        }
    }
    AppConfig::default()
}

pub fn save_app_config(cfg: &AppConfig) -> Result<()> {
    let dir = default_config_dir();
    std::fs::create_dir_all(&dir)?;
    let cfg_path = dir.join("config.json");
    std::fs::write(cfg_path, serde_json::to_string_pretty(cfg)?)?;
    Ok(())
}

pub fn register_recent_vault(info: &VaultInfo) -> Result<AppConfig> {
    let mut cfg = load_app_config();
    cfg.active_vault_path = Some(info.path.clone());
    cfg.recent_vaults.retain(|v| v.path != info.path);
    cfg.recent_vaults.insert(0, info.clone());
    cfg.recent_vaults.truncate(12);
    save_app_config(&cfg)?;
    Ok(cfg)
}

impl Vault {
    fn ensure_vault_dirs(root_path: &Path) -> Result<()> {
        std::fs::create_dir_all(root_path)?;
        std::fs::create_dir_all(root_path.join("assets"))?;
        for (cat_id, _, _, _) in BUILTIN_CATEGORIES {
            std::fs::create_dir_all(root_path.join("assets").join(cat_id))?;
        }
        std::fs::create_dir_all(root_path.join("thumbnails"))?;
        std::fs::create_dir_all(root_path.join("waveforms"))?;
        std::fs::create_dir_all(root_path.join("covers"))?;
        Ok(())
    }

    pub fn create(root_path: &Path, name: &str) -> Result<Self> {
        let trimmed = name.trim();
        if trimmed.is_empty() {
            return Err(anyhow!("Vault name cannot be empty"));
        }
        Self::ensure_vault_dirs(root_path)?;

        let now = Utc::now().timestamp_millis();
        let info = VaultInfo {
            name: trimmed.to_string(),
            path: root_path.to_string_lossy().to_string(),
            schema_version: 1,
            created_at: now,
        };
        std::fs::write(
            root_path.join("vault.json"),
            serde_json::to_string_pretty(&info)?,
        )?;

        let db = Database::open(root_path)?;

        // Seed a helpful starter collection in Design & Vector so the user sees Category-Scoped Collections immediately
        let _ = db.create_collection(
            "design",
            None,
            "Software & Brand Logos",
            Some("Koleksi logo software, tools, dan brand untuk kebutuhan proyek"),
            Some("#7C3AED"),
            Some("sparkles"),
            Some("uniform"),
        );

        Ok(Self {
            info,
            root: root_path.to_path_buf(),
            db,
        })
    }

    pub fn open(root_path: &Path) -> Result<Self> {
        if !root_path.exists() {
            return Err(anyhow!("Vault folder does not exist: {}", root_path.display()));
        }
        Self::ensure_vault_dirs(root_path)?;

        let meta_path = root_path.join("vault.json");
        let info = if meta_path.exists() {
            let raw = std::fs::read_to_string(&meta_path)?;
            let mut parsed: VaultInfo = serde_json::from_str(&raw)?;
            parsed.path = root_path.to_string_lossy().to_string();
            parsed
        } else {
            let fallback_name = root_path
                .file_name()
                .and_then(|s| s.to_str())
                .unwrap_or("My Vault")
                .trim_end_matches(".vaulty")
                .to_string();
            let info = VaultInfo {
                name: fallback_name,
                path: root_path.to_string_lossy().to_string(),
                schema_version: 1,
                created_at: Utc::now().timestamp_millis(),
            };
            std::fs::write(&meta_path, serde_json::to_string_pretty(&info)?)?;
            info
        };

        let db = Database::open(root_path)?;
        let vault = Self {
            info,
            root: root_path.to_path_buf(),
            db,
        };
        let _ = vault.migrate_legacy_managed_to_category_folders();
        Ok(vault)
    }

    /// Automatically migrates any legacy `managed/<hex>/` or `managed/native/` files
    /// into human-readable per-category folders `assets/<category_id>/<name>.<ext>`.
    pub fn migrate_legacy_managed_to_category_folders(&self) -> Result<usize> {
        let legacy = self.db.list_legacy_managed_assets()?;
        let mut migrated = 0;
        for (id, category_id, name, ext, old_rel) in legacy {
            let old_abs = self.root.join(&old_rel);
            if !old_abs.exists() {
                continue;
            }
            let (new_rel, new_abs) =
                allocate_category_file_path(&self.root, &category_id, &name, &ext)?;
            if std::fs::rename(&old_abs, &new_abs).is_err() {
                std::fs::copy(&old_abs, &new_abs)?;
                let _ = std::fs::remove_file(&old_abs);
            }
            self.db.update_asset_file_path(&id, &new_rel)?;
            migrated += 1;
        }
        // Clean up empty legacy `managed/` subdirectories if nothing remains inside
        let legacy_dir = self.root.join("managed");
        if legacy_dir.exists() && crate::db::dir_size(&legacy_dir) == 0 {
            let _ = std::fs::remove_dir_all(&legacy_dir);
        }
        Ok(migrated)
    }

    /// Import one or more files into the vault (either Managed Copy or Watched reference).
    pub fn import_files(
        &self,
        paths: &[PathBuf],
        copy_to_managed: bool,
        override_category: Option<&str>,
        target_collection_id: Option<&str>,
        watch_folder_id: Option<&str>,
    ) -> Result<ImportSummary> {
        let mut imported = Vec::new();
        let mut duplicates = Vec::new();
        let mut skipped = Vec::new();

        for src in paths {
            if !src.is_file() {
                skipped.push(src.to_string_lossy().to_string());
                continue;
            }
            // Skip hidden/system junk files
            if let Some(fname) = src.file_name().and_then(|s| s.to_str()) {
                if fname.starts_with('.') || fname.eq_ignore_ascii_case("thumbs.db") || fname.eq_ignore_ascii_case("desktop.ini") {
                    continue;
                }
            }

            match self.import_single_file(
                src,
                copy_to_managed,
                override_category,
                target_collection_id,
                watch_folder_id,
            ) {
                Ok(SingleImportOutcome::Imported(asset)) => imported.push(asset),
                Ok(SingleImportOutcome::Duplicate(existing_id)) => {
                    if let Some(col_id) = target_collection_id {
                        let _ = self.db.assign_assets_to_collection(&[existing_id.clone()], col_id);
                    }
                    duplicates.push(src.to_string_lossy().to_string());
                }
                Err(_) => skipped.push(src.to_string_lossy().to_string()),
            }
        }

        Ok(ImportSummary {
            imported,
            duplicates,
            skipped,
            created_collections: Vec::new(),
        })
    }

    fn import_single_file(
        &self,
        src: &Path,
        copy_to_managed: bool,
        override_category: Option<&str>,
        target_collection_id: Option<&str>,
        watch_folder_id: Option<&str>,
    ) -> Result<SingleImportOutcome> {
        // For watched mode, check path first so re-scans are instantaneous
        if !copy_to_managed {
            let abs_str = src.to_string_lossy().to_string();
            if let Some(existing_id) = self.db.find_asset_by_path(&abs_str)? {
                return Ok(SingleImportOutcome::Duplicate(existing_id));
            }
        }

        let indexed = index_file(src, &self.root, override_category)?;

        if copy_to_managed {
            if let Some(existing_id) = self.db.find_asset_by_hash(&indexed.blake3_hash)? {
                return Ok(SingleImportOutcome::Duplicate(existing_id));
            }
        }

        let id = Uuid::new_v4().to_string();
        let display_name = src
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or("Untitled")
            .to_string();

        let (storage_mode, stored_path) = if copy_to_managed {
            let (rel_path, dest) = allocate_category_file_path(
                &self.root,
                &indexed.category_id,
                &display_name,
                &indexed.ext,
            )?;
            std::fs::copy(src, &dest)?;
            ("managed", rel_path)
        } else {
            ("watched", src.to_string_lossy().to_string())
        };

        self.db.insert_asset(
            &id,
            &indexed.category_id,
            &display_name,
            &indexed.ext,
            &indexed.mime_type,
            storage_mode,
            &stored_path,
            watch_folder_id,
            Some(&indexed.blake3_hash),
            indexed.file_size,
            indexed.width,
            indexed.height,
            indexed.duration_ms,
            &indexed.metadata_json,
            indexed.thumb_path.as_deref(),
            indexed.waveform_path.as_deref(),
            "",
            "",
            &indexed.colors,
            &[],
            &indexed.content_text,
        )?;

        if let Some(col_id) = target_collection_id {
            self.db
                .assign_assets_to_collection(std::slice::from_ref(&id), col_id)?;
        }

        let asset = self
            .db
            .hydrate_asset(&id)?
            .ok_or_else(|| anyhow!("Failed to hydrate newly imported asset"))?;
        Ok(SingleImportOutcome::Imported(asset))
    }

    /// Recursively imports a folder and automatically creates Category-Scoped Collections matching subfolder structure.
    pub fn import_folder_as_collection(
        &self,
        folder: &Path,
        copy_to_managed: bool,
        category_id: &str,
        parent_collection_id: Option<&str>,
        auto_subcollections: bool,
        watch_folder_id: Option<&str>,
    ) -> Result<ImportSummary> {
        if !folder.is_dir() {
            return Err(anyhow!("Not a directory: {}", folder.display()));
        }

        let mut summary = ImportSummary {
            imported: Vec::new(),
            duplicates: Vec::new(),
            skipped: Vec::new(),
            created_collections: Vec::new(),
        };

        let mut dir_to_col: HashMap<PathBuf, String> = HashMap::new();

        if auto_subcollections {
            let root_name = folder
                .file_name()
                .and_then(|s| s.to_str())
                .unwrap_or("Imported Collection");
            let root_col = if let Some(existing) =
                self.db
                    .find_collection_by_name(category_id, parent_collection_id, root_name)?
            {
                existing
            } else {
                let created = self.db.create_collection(
                    category_id,
                    parent_collection_id,
                    root_name,
                    None,
                    None,
                    None,
                    Some("uniform"),
                )?;
                summary.created_collections.push(created.clone());
                created
            };
            dir_to_col.insert(folder.to_path_buf(), root_col.id);
        } else if let Some(pid) = parent_collection_id {
            dir_to_col.insert(folder.to_path_buf(), pid.to_string());
        }

        for entry in walkdir::WalkDir::new(folder).min_depth(1).into_iter().flatten() {
            let path = entry.path();
            if path.is_dir() && auto_subcollections {
                let parent_col = path
                    .parent()
                    .and_then(|p| dir_to_col.get(p))
                    .map(|s| s.as_str())
                    .or(parent_collection_id);
                let name = path
                    .file_name()
                    .and_then(|s| s.to_str())
                    .unwrap_or("Subcollection");
                if name.starts_with('.') {
                    continue;
                }
                let col = if let Some(existing) =
                    self.db.find_collection_by_name(category_id, parent_col, name)?
                {
                    existing
                } else {
                    let created = self.db.create_collection(
                        category_id,
                        parent_col,
                        name,
                        None,
                        None,
                        None,
                        Some("uniform"),
                    )?;
                    summary.created_collections.push(created.clone());
                    created
                };
                dir_to_col.insert(path.to_path_buf(), col.id);
            } else if path.is_file() {
                let target_col = path
                    .parent()
                    .and_then(|p| dir_to_col.get(p))
                    .map(|s| s.as_str())
                    .or(parent_collection_id);
                let sub = self.import_files(
                    &[path.to_path_buf()],
                    copy_to_managed,
                    Some(category_id),
                    target_col,
                    watch_folder_id,
                )?;
                summary.imported.extend(sub.imported);
                summary.duplicates.extend(sub.duplicates);
                summary.skipped.extend(sub.skipped);
            }
        }

        Ok(summary)
    }

    /// Scan and synchronize a registered watch folder cleanly.
    pub fn sync_watch_folder(&self, wf: &WatchFolder) -> Result<ImportSummary> {
        let folder = Path::new(&wf.folder_path);
        if !folder.exists() {
            let _ = self.db.reconcile_missing_watched_assets(&wf.id);
            return Err(anyhow!("Watch folder missing: {}", wf.folder_path));
        }

        let summary = if let Some(cat) = wf.default_category_id.as_deref() {
            self.import_folder_as_collection(
                folder,
                false,
                cat,
                wf.default_collection_id.as_deref(),
                wf.auto_subcollections,
                Some(&wf.id),
            )?
        } else {
            let mut files = Vec::new();
            for entry in walkdir::WalkDir::new(folder).into_iter().flatten() {
                if entry.path().is_file() {
                    files.push(entry.path().to_path_buf());
                }
            }
            self.import_files(
                &files,
                false,
                None,
                wf.default_collection_id.as_deref(),
                Some(&wf.id),
            )?
        };

        let _ = self.db.reconcile_missing_watched_assets(&wf.id);
        let _ = self.db.touch_watch_folder_synced(&wf.id);
        Ok(summary)
    }

    /// Create native Vaulty assets directly (Color Palette, Code Snippet, Reference Link, or SVG code).
    pub fn create_native_asset(&self, input: &NativeAssetInput) -> Result<Asset> {
        let id = Uuid::new_v4().to_string();
        let ext = input.ext.trim().trim_start_matches('.').to_lowercase();
        let safe_ext = if ext.is_empty() { "txt".to_string() } else { ext };

        let (rel_path, abs_path) = allocate_category_file_path(
            &self.root,
            &input.category_id,
            input.name.trim(),
            &safe_ext,
        )?;
        std::fs::write(&abs_path, input.content.as_bytes())?;

        // Index the written file (gives SVG thumbs, colors, snippet metadata, BLAKE3 hash)
        let mut indexed = index_file(&abs_path, &self.root, Some(&input.category_id))?;

        let mut colors = indexed.colors;
        if let Some(hex_list) = &input.colors_hex {
            let parsed: Vec<AssetColor> = hex_list
                .iter()
                .enumerate()
                .filter_map(|(i, h)| hex_to_asset_color(h, (i + 1) as i64, 1.0))
                .collect();
            if !parsed.is_empty() {
                colors = parsed;
            }
        }

        let metadata_json = if let Some(custom_meta) = &input.metadata_json {
            custom_meta.clone()
        } else if input.category_id == "palette" {
            let swatches: Vec<String> = colors.iter().map(|c| c.hex.clone()).collect();
            json!({ "swatches": swatches }).to_string()
        } else if input.category_id == "snippet" {
            json!({
                "language": safe_ext,
                "lines": input.content.lines().count(),
                "snippet": input.content
            })
            .to_string()
        } else if input.category_id == "prompt" {
            let vars = crate::indexer::extract_prompt_variables(&input.content);
            json!({
                "variables": vars,
                "lines": input.content.lines().count(),
                "snippet": input.content
            })
            .to_string()
        } else if input.category_id == "github" {
            let parsed = input
                .source_url
                .as_deref()
                .and_then(crate::indexer::parse_github_repo_slug);
            let (owner_repo, clone_cmd) = parsed.unwrap_or_else(|| {
                (
                    input.name.trim().to_string(),
                    input
                        .source_url
                        .as_deref()
                        .map(|u| format!("git clone {u}"))
                        .unwrap_or_default(),
                )
            });
            json!({
                "owner_repo": owner_repo,
                "clone_cmd": clone_cmd,
                "snippet": input.content
            })
            .to_string()
        } else {
            indexed.metadata_json
        };

        if indexed.content_text.is_empty() {
            indexed.content_text = input.content.chars().take(65536).collect();
        }

        self.db.insert_asset(
            &id,
            &input.category_id,
            input.name.trim(),
            &safe_ext,
            &indexed.mime_type,
            "native",
            &rel_path,
            None,
            Some(&indexed.blake3_hash),
            indexed.file_size,
            indexed.width,
            indexed.height,
            indexed.duration_ms,
            &metadata_json,
            indexed.thumb_path.as_deref(),
            indexed.waveform_path.as_deref(),
            input.source_url.as_deref().unwrap_or(""),
            input.notes.as_deref().unwrap_or(""),
            &colors,
            &input.tags,
            &indexed.content_text,
        )?;

        if let Some(col_id) = input.collection_id.as_deref() {
            self.db
                .assign_assets_to_collection(std::slice::from_ref(&id), col_id)?;
        }

        self.db
            .hydrate_asset(&id)?
            .ok_or_else(|| anyhow!("Failed to hydrate native asset"))
    }

    pub fn set_asset_custom_cover(&self, asset_id: &str, cover_src: &Path) -> Result<Asset> {
        let img = image::open(cover_src).context("Failed to decode custom cover image")?;
        let resized = img.thumbnail(480, 480);
        let covers_dir = self.root.join("covers");
        std::fs::create_dir_all(&covers_dir)?;
        let rel = format!("covers/{asset_id}.webp");
        resized.save_with_format(self.root.join(&rel), image::ImageFormat::WebP)?;
        self.db.set_custom_cover(asset_id, &rel)
    }

    /// Copy an asset file directly to a target directory (or full file path) for immediate use in a project.
    pub fn copy_asset_to_project(&self, asset_id: &str, target_dir: &Path, custom_filename: Option<&str>) -> Result<PathBuf> {
        let asset = self
            .db
            .hydrate_asset(asset_id)?
            .ok_or_else(|| anyhow!("Asset not found: {asset_id}"))?;
        let src = PathBuf::from(&asset.resolved_path);
        if !src.exists() {
            return Err(anyhow!("Asset file missing on disk: {}", src.display()));
        }
        std::fs::create_dir_all(target_dir)?;
        let fname = if let Some(custom) = custom_filename {
            custom.to_string()
        } else if asset.ext.is_empty() {
            sanitize_filename(&asset.name)
        } else {
            format!("{}.{}", sanitize_filename(&asset.name), asset.ext)
        };
        let dest = target_dir.join(fname);
        std::fs::copy(&src, &dest)?;
        let _ = self.db.record_asset_usage(asset_id);
        Ok(dest)
    }

    /// Export all assets in a Project Pack into an organized folder on disk.
    pub fn export_project_pack(&self, pack_id: &str, destination_dir: &Path) -> Result<Vec<PathBuf>> {
        let assets = self.db.list_assets_in_pack(pack_id)?;
        std::fs::create_dir_all(destination_dir)?;
        let mut exported = Vec::new();
        for asset in assets {
            let cat_dir = destination_dir.join(&asset.category_id);
            if let Ok(dest) = self.copy_asset_to_project(&asset.id, &cat_dir, None) {
                exported.push(dest);
            }
        }
        Ok(exported)
    }

    /// Safely clear regenerate-able caches (thumbnails + waveforms) without touching `vault.db` or `managed/`.
    pub fn clear_cache(&self) -> Result<u64> {
        let mut freed = 0u64;
        for sub in ["thumbnails", "waveforms"] {
            let dir = self.root.join(sub);
            if dir.exists() {
                freed += crate::db::dir_size(&dir);
                let _ = std::fs::remove_dir_all(&dir);
                std::fs::create_dir_all(&dir)?;
            }
        }
        Ok(freed)
    }
}

enum SingleImportOutcome {
    Imported(Asset),
    Duplicate(String),
}

fn sanitize_filename(name: &str) -> String {
    let cleaned: String = name
        .trim()
        .chars()
        .map(|c| match c {
            '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*' => '_',
            _ => c,
        })
        .collect();
    let trimmed = cleaned.trim_matches(|c| c == '.' || c == ' ');
    if trimmed.is_empty() {
        "untitled".to_string()
    } else {
        trimmed.chars().take(120).collect()
    }
}

fn allocate_category_file_path(
    vault_root: &Path,
    category_id: &str,
    display_name: &str,
    ext: &str,
) -> Result<(String, PathBuf)> {
    let safe_cat = sanitize_filename(category_id);
    let cat_dir = vault_root.join("assets").join(&safe_cat);
    std::fs::create_dir_all(&cat_dir)?;

    let stem = sanitize_filename(display_name);
    let clean_ext = ext.trim().trim_start_matches('.').to_lowercase();

    let mut attempt: usize = 1;
    loop {
        let candidate_name = if attempt == 1 {
            if clean_ext.is_empty() {
                stem.clone()
            } else {
                format!("{stem}.{clean_ext}")
            }
        } else if clean_ext.is_empty() {
            format!("{stem}-{attempt}")
        } else {
            format!("{stem}-{attempt}.{clean_ext}")
        };

        let abs = cat_dir.join(&candidate_name);
        if !abs.exists() {
            let rel = format!("assets/{safe_cat}/{candidate_name}");
            return Ok((rel, abs));
        }
        attempt += 1;
    }
}

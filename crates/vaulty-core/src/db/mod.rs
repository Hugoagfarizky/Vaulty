use crate::color::{lab_distance, parse_hex, rgb_to_lab};
use crate::models::*;
use anyhow::{anyhow, Context, Result};
use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension};
use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use uuid::Uuid;

pub struct Database {
    conn: Connection,
    vault_root: PathBuf,
}

impl Database {
    pub fn open(vault_root: &Path) -> Result<Self> {
        let db_path = vault_root.join("vault.db");
        let conn = Connection::open(&db_path)
            .with_context(|| format!("Failed to open SQLite database at {}", db_path.display()))?;
        conn.execute_batch(include_str!("schema.sql"))
            .context("Failed to initialize Vaulty database schema")?;

        let db = Self {
            conn,
            vault_root: vault_root.to_path_buf(),
        };
        db.seed_builtin_categories()?;
        Ok(db)
    }

    pub fn vault_root(&self) -> &Path {
        &self.vault_root
    }

    fn seed_builtin_categories(&self) -> Result<()> {
        let mut stmt = self.conn.prepare(
            "INSERT OR IGNORE INTO categories (id, name, icon, sort_order) VALUES (?1, ?2, ?3, ?4)",
        )?;
        for (id, name, icon, order) in BUILTIN_CATEGORIES {
            stmt.execute(params![id, name, icon, order])?;
        }
        Ok(())
    }

    pub fn resolve_asset_path(&self, storage_mode: &str, file_path: &str) -> String {
        if storage_mode == "managed" || storage_mode == "native" {
            self.vault_root.join(file_path).to_string_lossy().to_string()
        } else {
            file_path.to_string()
        }
    }

    pub fn resolve_rel_optional(&self, rel: Option<&str>) -> Option<String> {
        rel.filter(|s| !s.is_empty())
            .map(|p| self.vault_root.join(p).to_string_lossy().to_string())
    }

    // -------------------------------------------------------------------------
    // Categories & Category-Scoped Collections
    // -------------------------------------------------------------------------

    pub fn list_categories(&self) -> Result<Vec<Category>> {
        let mut stmt = self.conn.prepare(
            "SELECT c.id, c.name, c.icon, c.sort_order,
                    (SELECT COUNT(*) FROM assets a WHERE a.category_id = c.id) AS asset_count
             FROM categories c
             ORDER BY c.sort_order ASC",
        )?;
        let rows = stmt.query_map([], |row| {
            Ok(Category {
                id: row.get(0)?,
                name: row.get(1)?,
                icon: row.get(2)?,
                sort_order: row.get(3)?,
                asset_count: row.get(4)?,
            })
        })?;
        Ok(rows.collect::<rusqlite::Result<Vec<_>>>()?)
    }

    pub fn list_category_tree(&self) -> Result<Vec<CategoryTreeNode>> {
        let categories = self.list_categories()?;
        let all_collections = self.list_collections(None)?;
        let mut by_cat: HashMap<String, Vec<Collection>> = HashMap::new();
        for col in all_collections {
            by_cat.entry(col.category_id.clone()).or_default().push(col);
        }
        Ok(categories
            .into_iter()
            .map(|cat| {
                let cols = by_cat.remove(&cat.id).unwrap_or_default();
                CategoryTreeNode {
                    category: cat,
                    collections: cols,
                }
            })
            .collect())
    }

    pub fn list_collections(&self, category_id: Option<&str>) -> Result<Vec<Collection>> {
        let mut cols = Vec::new();
        let sql = if category_id.is_some() {
            "SELECT id, category_id, parent_id, name, description, accent_color, icon,
                    default_view_mode, sort_order, created_at, updated_at
             FROM collections WHERE category_id = ?1
             ORDER BY sort_order ASC, name COLLATE NOCASE ASC"
        } else {
            "SELECT id, category_id, parent_id, name, description, accent_color, icon,
                    default_view_mode, sort_order, created_at, updated_at
             FROM collections
             ORDER BY sort_order ASC, name COLLATE NOCASE ASC"
        };
        let mut stmt = self.conn.prepare(sql)?;
        let map_row = |row: &rusqlite::Row<'_>| -> rusqlite::Result<Collection> {
            Ok(Collection {
                id: row.get(0)?,
                category_id: row.get(1)?,
                parent_id: row.get(2)?,
                name: row.get(3)?,
                description: row.get(4)?,
                accent_color: row.get(5)?,
                icon: row.get(6)?,
                default_view_mode: row.get(7)?,
                sort_order: row.get(8)?,
                asset_count: 0,
                cover_thumbs: Vec::new(),
                created_at: row.get(9)?,
                updated_at: row.get(10)?,
            })
        };

        if let Some(cid) = category_id {
            for r in stmt.query_map(params![cid], map_row)? {
                cols.push(r?);
            }
        } else {
            for r in stmt.query_map([], map_row)? {
                cols.push(r?);
            }
        }

        // Populate counts & up to 4 cover thumbnails per collection
        for col in &mut cols {
            let desc_ids = self.collect_descendant_collection_ids(&col.id)?;
            let placeholders = (0..desc_ids.len())
                .map(|_| "?")
                .collect::<Vec<_>>()
                .join(",");
            let count_sql = format!(
                "SELECT COUNT(DISTINCT asset_id) FROM asset_collections WHERE collection_id IN ({placeholders})"
            );
            let params_ref: Vec<&dyn rusqlite::ToSql> =
                desc_ids.iter().map(|s| s as &dyn rusqlite::ToSql).collect();
            col.asset_count = self
                .conn
                .query_row(&count_sql, params_ref.as_slice(), |r| r.get(0))
                .unwrap_or(0);

            let thumbs_sql = format!(
                "SELECT DISTINCT COALESCE(a.custom_cover_path, a.thumb_path) AS p
                 FROM assets a
                 JOIN asset_collections ac ON ac.asset_id = a.id
                 WHERE ac.collection_id IN ({placeholders})
                   AND COALESCE(a.custom_cover_path, a.thumb_path) IS NOT NULL
                   AND COALESCE(a.custom_cover_path, a.thumb_path) != ''
                 ORDER BY ac.added_at DESC
                 LIMIT 4"
            );
            let mut t_stmt = self.conn.prepare(&thumbs_sql)?;
            let t_rows = t_stmt.query_map(params_ref.as_slice(), |r| r.get::<_, String>(0))?;
            for tr in t_rows.flatten() {
                if let Some(resolved) = self.resolve_rel_optional(Some(&tr)) {
                    col.cover_thumbs.push(resolved);
                }
            }
        }

        Ok(cols)
    }

    pub fn collect_descendant_collection_ids(&self, root_id: &str) -> Result<Vec<String>> {
        let mut stmt = self.conn.prepare(
            "WITH RECURSIVE tree(id) AS (
                SELECT id FROM collections WHERE id = ?1
                UNION ALL
                SELECT c.id FROM collections c JOIN tree t ON c.parent_id = t.id
             )
             SELECT id FROM tree",
        )?;
        let rows = stmt.query_map(params![root_id], |r| r.get::<_, String>(0))?;
        Ok(rows.collect::<rusqlite::Result<Vec<_>>>()?)
    }

    pub fn find_collection_by_name(
        &self,
        category_id: &str,
        parent_id: Option<&str>,
        name: &str,
    ) -> Result<Option<Collection>> {
        let id: Option<String> = if let Some(pid) = parent_id {
            self.conn
                .query_row(
                    "SELECT id FROM collections WHERE category_id = ?1 AND parent_id = ?2 AND name = ?3 COLLATE NOCASE",
                    params![category_id, pid, name],
                    |r| r.get(0),
                )
                .optional()?
        } else {
            self.conn
                .query_row(
                    "SELECT id FROM collections WHERE category_id = ?1 AND parent_id IS NULL AND name = ?2 COLLATE NOCASE",
                    params![category_id, name],
                    |r| r.get(0),
                )
                .optional()?
        };
        match id {
            Some(cid) => self.get_collection(&cid),
            None => Ok(None),
        }
    }

    pub fn get_collection(&self, id: &str) -> Result<Option<Collection>> {
        let col = self
            .conn
            .query_row(
                "SELECT id, category_id, parent_id, name, description, accent_color, icon,
                        default_view_mode, sort_order, created_at, updated_at
                 FROM collections WHERE id = ?1",
                params![id],
                |row| {
                    Ok(Collection {
                        id: row.get(0)?,
                        category_id: row.get(1)?,
                        parent_id: row.get(2)?,
                        name: row.get(3)?,
                        description: row.get(4)?,
                        accent_color: row.get(5)?,
                        icon: row.get(6)?,
                        default_view_mode: row.get(7)?,
                        sort_order: row.get(8)?,
                        asset_count: 0,
                        cover_thumbs: Vec::new(),
                        created_at: row.get(9)?,
                        updated_at: row.get(10)?,
                    })
                },
            )
            .optional()?;
        Ok(col)
    }

    pub fn create_collection(
        &self,
        category_id: &str,
        parent_id: Option<&str>,
        name: &str,
        description: Option<&str>,
        accent_color: Option<&str>,
        icon: Option<&str>,
        default_view_mode: Option<&str>,
    ) -> Result<Collection> {
        let trimmed = name.trim();
        if trimmed.is_empty() {
            return Err(anyhow!("Collection name cannot be empty"));
        }
        let now = Utc::now().timestamp_millis();
        let id = Uuid::new_v4().to_string();
        let desc = description.unwrap_or("").trim().to_string();
        let color = accent_color.unwrap_or("#7C3AED").to_string();
        let view_mode = default_view_mode.unwrap_or("uniform").to_string();

        self.conn.execute(
            "INSERT INTO collections (id, category_id, parent_id, name, description, accent_color, icon, default_view_mode, sort_order, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 0, ?9, ?9)",
            params![id, category_id, parent_id, trimmed, desc, color, icon, view_mode, now],
        )?;

        Ok(Collection {
            id,
            category_id: category_id.to_string(),
            parent_id: parent_id.map(|s| s.to_string()),
            name: trimmed.to_string(),
            description: desc,
            accent_color: color,
            icon: icon.map(|s| s.to_string()),
            default_view_mode: view_mode,
            sort_order: 0,
            asset_count: 0,
            cover_thumbs: Vec::new(),
            created_at: now,
            updated_at: now,
        })
    }

    pub fn update_collection(
        &self,
        id: &str,
        name: Option<&str>,
        description: Option<&str>,
        accent_color: Option<&str>,
        icon: Option<&str>,
        default_view_mode: Option<&str>,
    ) -> Result<Collection> {
        let existing = self
            .get_collection(id)?
            .ok_or_else(|| anyhow!("Collection not found: {id}"))?;
        let now = Utc::now().timestamp_millis();
        let new_name = name.map(|s| s.trim()).filter(|s| !s.is_empty()).unwrap_or(&existing.name);
        let new_desc = description.unwrap_or(&existing.description);
        let new_color = accent_color.unwrap_or(&existing.accent_color);
        let new_icon = icon.or(existing.icon.as_deref());
        let new_view = default_view_mode.unwrap_or(&existing.default_view_mode);

        self.conn.execute(
            "UPDATE collections SET name=?1, description=?2, accent_color=?3, icon=?4, default_view_mode=?5, updated_at=?6 WHERE id=?7",
            params![new_name, new_desc, new_color, new_icon, new_view, now, id],
        )?;

        self.get_collection(id)?
            .ok_or_else(|| anyhow!("Collection missing after update"))
    }

    pub fn delete_collection(&self, id: &str, delete_assets: bool) -> Result<()> {
        if delete_assets {
            let desc = self.collect_descendant_collection_ids(id)?;
            let mut asset_ids = Vec::new();
            for cid in &desc {
                let mut stmt = self
                    .conn
                    .prepare("SELECT asset_id FROM asset_collections WHERE collection_id = ?1")?;
                let rows = stmt.query_map(params![cid], |r| r.get::<_, String>(0))?;
                for a in rows.flatten() {
                    asset_ids.push(a);
                }
            }
            if !asset_ids.is_empty() {
                self.delete_assets(&asset_ids, true)?;
            }
        }
        self.conn
            .execute("DELETE FROM collections WHERE id = ?1", params![id])?;
        Ok(())
    }

    // -------------------------------------------------------------------------
    // Cross-Category Project Packs
    // -------------------------------------------------------------------------

    pub fn list_project_packs(&self) -> Result<Vec<ProjectPack>> {
        let mut stmt = self.conn.prepare(
            "SELECT p.id, p.name, p.description, p.accent_color, p.created_at, p.updated_at,
                    (SELECT COUNT(*) FROM asset_project_packs ap WHERE ap.pack_id = p.id) AS asset_count
             FROM project_packs p
             ORDER BY p.updated_at DESC, p.name COLLATE NOCASE ASC",
        )?;
        let mut packs: Vec<ProjectPack> = stmt
            .query_map([], |row| {
                Ok(ProjectPack {
                    id: row.get(0)?,
                    name: row.get(1)?,
                    description: row.get(2)?,
                    accent_color: row.get(3)?,
                    created_at: row.get(4)?,
                    updated_at: row.get(5)?,
                    asset_count: row.get(6)?,
                    cover_thumbs: Vec::new(),
                })
            })?
            .collect::<rusqlite::Result<Vec<_>>>()?;

        for pack in &mut packs {
            let mut t_stmt = self.conn.prepare(
                "SELECT COALESCE(a.custom_cover_path, a.thumb_path)
                 FROM assets a
                 JOIN asset_project_packs ap ON ap.asset_id = a.id
                 WHERE ap.pack_id = ?1
                   AND COALESCE(a.custom_cover_path, a.thumb_path) IS NOT NULL
                   AND COALESCE(a.custom_cover_path, a.thumb_path) != ''
                 ORDER BY ap.added_at DESC
                 LIMIT 4",
            )?;
            let rows = t_stmt.query_map(params![pack.id], |r| r.get::<_, String>(0))?;
            for tr in rows.flatten() {
                if let Some(resolved) = self.resolve_rel_optional(Some(&tr)) {
                    pack.cover_thumbs.push(resolved);
                }
            }
        }
        Ok(packs)
    }

    pub fn create_project_pack(
        &self,
        name: &str,
        description: Option<&str>,
        accent_color: Option<&str>,
    ) -> Result<ProjectPack> {
        let trimmed = name.trim();
        if trimmed.is_empty() {
            return Err(anyhow!("Project Pack name cannot be empty"));
        }
        let now = Utc::now().timestamp_millis();
        let id = Uuid::new_v4().to_string();
        let desc = description.unwrap_or("").trim().to_string();
        let color = accent_color.unwrap_or("#7C3AED").to_string();

        self.conn.execute(
            "INSERT INTO project_packs (id, name, description, accent_color, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?5)",
            params![id, trimmed, desc, color, now],
        )?;

        Ok(ProjectPack {
            id,
            name: trimmed.to_string(),
            description: desc,
            accent_color: color,
            asset_count: 0,
            cover_thumbs: Vec::new(),
            created_at: now,
            updated_at: now,
        })
    }

    pub fn delete_project_pack(&self, id: &str) -> Result<()> {
        self.conn
            .execute("DELETE FROM project_packs WHERE id = ?1", params![id])?;
        Ok(())
    }

    pub fn assign_assets_to_collection(&self, asset_ids: &[String], collection_id: &str) -> Result<()> {
        let now = Utc::now().timestamp_millis();
        let mut stmt = self.conn.prepare(
            "INSERT OR IGNORE INTO asset_collections (asset_id, collection_id, added_at) VALUES (?1, ?2, ?3)",
        )?;
        for aid in asset_ids {
            stmt.execute(params![aid, collection_id, now])?;
        }
        Ok(())
    }

    pub fn remove_assets_from_collection(&self, asset_ids: &[String], collection_id: &str) -> Result<()> {
        let mut stmt = self.conn.prepare(
            "DELETE FROM asset_collections WHERE asset_id = ?1 AND collection_id = ?2",
        )?;
        for aid in asset_ids {
            stmt.execute(params![aid, collection_id])?;
        }
        Ok(())
    }

    pub fn assign_assets_to_pack(&self, asset_ids: &[String], pack_id: &str) -> Result<()> {
        let now = Utc::now().timestamp_millis();
        let mut stmt = self.conn.prepare(
            "INSERT OR IGNORE INTO asset_project_packs (asset_id, pack_id, added_at) VALUES (?1, ?2, ?3)",
        )?;
        for aid in asset_ids {
            stmt.execute(params![aid, pack_id, now])?;
        }
        self.conn.execute(
            "UPDATE project_packs SET updated_at = ?1 WHERE id = ?2",
            params![now, pack_id],
        )?;
        Ok(())
    }

    pub fn remove_assets_from_pack(&self, asset_ids: &[String], pack_id: &str) -> Result<()> {
        let mut stmt = self.conn.prepare(
            "DELETE FROM asset_project_packs WHERE asset_id = ?1 AND pack_id = ?2",
        )?;
        for aid in asset_ids {
            stmt.execute(params![aid, pack_id])?;
        }
        Ok(())
    }

    // -------------------------------------------------------------------------
    // Assets CRUD, FTS5 & Color Similarity Query
    // -------------------------------------------------------------------------

    pub fn find_asset_by_hash(&self, hash: &str) -> Result<Option<String>> {
        let id = self
            .conn
            .query_row(
                "SELECT id FROM assets WHERE blake3_hash = ?1 LIMIT 1",
                params![hash],
                |r| r.get(0),
            )
            .optional()?;
        Ok(id)
    }

    pub fn find_asset_by_path(&self, file_path: &str) -> Result<Option<String>> {
        let id = self
            .conn
            .query_row(
                "SELECT id FROM assets WHERE file_path = ?1 LIMIT 1",
                params![file_path],
                |r| r.get(0),
            )
            .optional()?;
        Ok(id)
    }

    #[allow(clippy::too_many_arguments)]
    pub fn insert_asset(
        &self,
        id: &str,
        category_id: &str,
        name: &str,
        ext: &str,
        mime_type: &str,
        storage_mode: &str,
        file_path: &str,
        watch_folder_id: Option<&str>,
        blake3_hash: Option<&str>,
        file_size: i64,
        width: Option<i64>,
        height: Option<i64>,
        duration_ms: Option<i64>,
        metadata_json: &str,
        thumb_path: Option<&str>,
        waveform_path: Option<&str>,
        source_url: &str,
        notes: &str,
        colors: &[AssetColor],
        tags: &[String],
        content_text: &str,
    ) -> Result<()> {
        let now = Utc::now().timestamp_millis();
        self.conn.execute(
            "INSERT INTO assets (
                id, category_id, name, ext, mime_type, storage_mode, file_path, watch_folder_id,
                blake3_hash, file_size, width, height, duration_ms, metadata_json,
                thumb_path, waveform_path, source_url, notes, created_at, updated_at
             ) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16,?17,?18,?19,?19)",
            params![
                id,
                category_id,
                name,
                ext,
                mime_type,
                storage_mode,
                file_path,
                watch_folder_id,
                blake3_hash,
                file_size,
                width,
                height,
                duration_ms,
                metadata_json,
                thumb_path,
                waveform_path,
                source_url,
                notes,
                now
            ],
        )?;

        self.replace_asset_colors(id, colors)?;
        self.replace_asset_tags(id, tags)?;
        self.sync_fts_row(id, name, ext, notes, source_url, tags, content_text)?;
        Ok(())
    }

    pub fn replace_asset_colors(&self, asset_id: &str, colors: &[AssetColor]) -> Result<()> {
        self.conn
            .execute("DELETE FROM asset_colors WHERE asset_id = ?1", params![asset_id])?;
        let mut stmt = self.conn.prepare(
            "INSERT INTO asset_colors (asset_id, hex, l, a, b, weight, rank) VALUES (?1,?2,?3,?4,?5,?6,?7)",
        )?;
        for c in colors {
            stmt.execute(params![asset_id, c.hex, c.l, c.a, c.b, c.weight, c.rank])?;
        }
        Ok(())
    }

    pub fn replace_asset_tags(&self, asset_id: &str, tags: &[String]) -> Result<()> {
        self.conn
            .execute("DELETE FROM asset_tags WHERE asset_id = ?1", params![asset_id])?;
        for raw in tags {
            let clean = raw.trim().trim_start_matches('#').to_lowercase();
            if clean.is_empty() {
                continue;
            }
            let tag_id: String = match self
                .conn
                .query_row("SELECT id FROM tags WHERE name = ?1", params![clean], |r| r.get(0))
                .optional()?
            {
                Some(existing) => existing,
                None => {
                    let tid = Uuid::new_v4().to_string();
                    self.conn
                        .execute("INSERT INTO tags (id, name) VALUES (?1, ?2)", params![tid, clean])?;
                    tid
                }
            };
            self.conn.execute(
                "INSERT OR IGNORE INTO asset_tags (asset_id, tag_id) VALUES (?1, ?2)",
                params![asset_id, tag_id],
            )?;
        }
        Ok(())
    }

    #[allow(clippy::too_many_arguments)]
    fn sync_fts_row(
        &self,
        asset_id: &str,
        name: &str,
        ext: &str,
        notes: &str,
        source_url: &str,
        tags: &[String],
        content_text: &str,
    ) -> Result<()> {
        self.conn
            .execute("DELETE FROM assets_fts WHERE asset_id = ?1", params![asset_id])?;
        let tags_text = tags.join(" ");
        self.conn.execute(
            "INSERT INTO assets_fts (asset_id, name, ext, notes, source_url, tags_text, content_text)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![asset_id, name, ext, notes, source_url, tags_text, content_text],
        )?;
        Ok(())
    }

    pub fn hydrate_asset(&self, id: &str) -> Result<Option<Asset>> {
        let row_opt = self
            .conn
            .query_row(
                "SELECT id, category_id, name, ext, mime_type, storage_mode, file_path, watch_folder_id,
                        blake3_hash, file_size, width, height, duration_ms, metadata_json,
                        thumb_path, waveform_path, custom_cover_path, source_url, notes,
                        rating, is_favorite, is_missing, use_count, last_used_at, created_at, updated_at
                 FROM assets WHERE id = ?1",
                params![id],
                |row| {
                    let storage_mode: String = row.get(5)?;
                    let file_path: String = row.get(6)?;
                    let thumb_path: Option<String> = row.get(14)?;
                    let waveform_path: Option<String> = row.get(15)?;
                    let custom_cover_path: Option<String> = row.get(16)?;

                    Ok(Asset {
                        id: row.get(0)?,
                        category_id: row.get(1)?,
                        name: row.get(2)?,
                        ext: row.get(3)?,
                        mime_type: row.get(4)?,
                        resolved_path: self.resolve_asset_path(&storage_mode, &file_path),
                        storage_mode,
                        file_path,
                        watch_folder_id: row.get(7)?,
                        blake3_hash: row.get(8)?,
                        file_size: row.get(9)?,
                        width: row.get(10)?,
                        height: row.get(11)?,
                        duration_ms: row.get(12)?,
                        metadata_json: row.get(13)?,
                        resolved_thumb_path: self.resolve_rel_optional(thumb_path.as_deref()),
                        thumb_path,
                        resolved_waveform_path: self.resolve_rel_optional(waveform_path.as_deref()),
                        waveform_path,
                        resolved_custom_cover_path: self.resolve_rel_optional(custom_cover_path.as_deref()),
                        custom_cover_path,
                        source_url: row.get(17)?,
                        notes: row.get(18)?,
                        rating: row.get(19)?,
                        is_favorite: row.get::<_, i64>(20)? != 0,
                        is_missing: row.get::<_, i64>(21)? != 0,
                        use_count: row.get(22)?,
                        last_used_at: row.get(23)?,
                        created_at: row.get(24)?,
                        updated_at: row.get(25)?,
                        colors: Vec::new(),
                        tags: Vec::new(),
                        collection_ids: Vec::new(),
                        project_pack_ids: Vec::new(),
                    })
                },
            )
            .optional()?;

        let Some(mut asset) = row_opt else {
            return Ok(None);
        };

        // Colors
        let mut c_stmt = self.conn.prepare(
            "SELECT hex, l, a, b, weight, rank FROM asset_colors WHERE asset_id = ?1 ORDER BY rank ASC",
        )?;
        asset.colors = c_stmt
            .query_map(params![id], |r| {
                Ok(AssetColor {
                    hex: r.get(0)?,
                    l: r.get(1)?,
                    a: r.get(2)?,
                    b: r.get(3)?,
                    weight: r.get(4)?,
                    rank: r.get(5)?,
                })
            })?
            .collect::<rusqlite::Result<Vec<_>>>()?;

        // Tags
        let mut t_stmt = self.conn.prepare(
            "SELECT t.name FROM tags t JOIN asset_tags at ON at.tag_id = t.id WHERE at.asset_id = ?1 ORDER BY t.name ASC",
        )?;
        asset.tags = t_stmt
            .query_map(params![id], |r| r.get::<_, String>(0))?
            .collect::<rusqlite::Result<Vec<_>>>()?;

        // Collections
        let mut col_stmt = self
            .conn
            .prepare("SELECT collection_id FROM asset_collections WHERE asset_id = ?1")?;
        asset.collection_ids = col_stmt
            .query_map(params![id], |r| r.get::<_, String>(0))?
            .collect::<rusqlite::Result<Vec<_>>>()?;

        // Project packs
        let mut p_stmt = self
            .conn
            .prepare("SELECT pack_id FROM asset_project_packs WHERE asset_id = ?1")?;
        asset.project_pack_ids = p_stmt
            .query_map(params![id], |r| r.get::<_, String>(0))?
            .collect::<rusqlite::Result<Vec<_>>>()?;

        Ok(Some(asset))
    }

    pub fn query_assets(&self, query: &AssetQuery) -> Result<AssetQueryResult> {
        let mut conditions: Vec<String> = Vec::new();
        let mut sql_params: Vec<rusqlite::types::Value> = Vec::new();

        if let Some(view) = query.view.as_deref() {
            match view {
                "uncategorized" => {
                    conditions.push(
                        "NOT EXISTS (SELECT 1 FROM asset_collections ac WHERE ac.asset_id = a.id)"
                            .to_string(),
                    );
                }
                "favorites" => {
                    conditions.push("a.is_favorite = 1".to_string());
                }
                "recent" => {
                    conditions.push("a.last_used_at IS NOT NULL".to_string());
                }
                "missing" => {
                    conditions.push("a.is_missing = 1".to_string());
                }
                _ => {}
            }
        }

        if let Some(cat) = query.category_id.as_deref().filter(|s| !s.is_empty()) {
            conditions.push("a.category_id = ?".to_string());
            sql_params.push(cat.to_string().into());
        }

        if let Some(col_id) = query.collection_id.as_deref().filter(|s| !s.is_empty()) {
            let desc_ids = self.collect_descendant_collection_ids(col_id)?;
            if !desc_ids.is_empty() {
                let ph = (0..desc_ids.len()).map(|_| "?").collect::<Vec<_>>().join(",");
                conditions.push(format!(
                    "EXISTS (SELECT 1 FROM asset_collections ac WHERE ac.asset_id = a.id AND ac.collection_id IN ({ph}))"
                ));
                for d in desc_ids {
                    sql_params.push(d.into());
                }
            }
        }

        if let Some(pack_id) = query.project_pack_id.as_deref().filter(|s| !s.is_empty()) {
            conditions.push(
                "EXISTS (SELECT 1 FROM asset_project_packs ap WHERE ap.asset_id = a.id AND ap.pack_id = ?)"
                    .to_string(),
            );
            sql_params.push(pack_id.to_string().into());
        }

        if let Some(ext) = query.ext.as_deref().filter(|s| !s.is_empty()) {
            conditions.push("LOWER(a.ext) = LOWER(?)".to_string());
            sql_params.push(ext.to_string().into());
        }

        if let Some(tag) = query.tag.as_deref().filter(|s| !s.is_empty()) {
            conditions.push(
                "EXISTS (SELECT 1 FROM asset_tags at JOIN tags t ON t.id = at.tag_id WHERE at.asset_id = a.id AND LOWER(t.name) = LOWER(?))"
                    .to_string(),
            );
            sql_params.push(tag.trim_start_matches('#').to_string().into());
        }

        if let Some(min_rating) = query.min_rating.filter(|&r| r > 0) {
            conditions.push("a.rating >= ?".to_string());
            sql_params.push(min_rating.into());
        }

        if let Some(mode) = query.storage_mode.as_deref().filter(|s| !s.is_empty()) {
            conditions.push("a.storage_mode = ?".to_string());
            sql_params.push(mode.to_string().into());
        }

        if let Some(search) = query.search.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
            let fts_tokens: Vec<String> = search
                .split_whitespace()
                .map(|w| {
                    let clean: String = w
                        .chars()
                        .filter(|c| c.is_alphanumeric() || *c == '_' || *c == '-')
                        .collect();
                    format!("\"{clean}\"*")
                })
                .filter(|t| t.len() > 3)
                .collect();
            if !fts_tokens.is_empty() {
                conditions.push(
                    "a.id IN (SELECT asset_id FROM assets_fts WHERE assets_fts MATCH ?)".to_string(),
                );
                sql_params.push(fts_tokens.join(" AND ").into());
            } else {
                conditions.push("a.name LIKE ?".to_string());
                sql_params.push(format!("%{search}%").into());
            }
        }

        let where_clause = if conditions.is_empty() {
            String::new()
        } else {
            format!("WHERE {}", conditions.join(" AND "))
        };

        let order_col = match query.sort_by.as_deref() {
            Some("name") => "a.name COLLATE NOCASE",
            Some("file_size") => "a.file_size",
            Some("rating") => "a.rating",
            Some("last_used_at") => "COALESCE(a.last_used_at, 0)",
            _ => {
                if query.view.as_deref() == Some("recent") {
                    "COALESCE(a.last_used_at, 0)"
                } else {
                    "a.created_at"
                }
            }
        };
        let order_dir = match query.sort_dir.as_deref() {
            Some("asc") => "ASC",
            _ => "DESC",
        };

        let sql = format!("SELECT a.id FROM assets a {where_clause} ORDER BY {order_col} {order_dir}");
        let mut stmt = self.conn.prepare(&sql)?;
        let params_refs: Vec<&dyn rusqlite::ToSql> = sql_params
            .iter()
            .map(|v| v as &dyn rusqlite::ToSql)
            .collect();
        let candidate_ids: Vec<String> = stmt
            .query_map(params_refs.as_slice(), |r| r.get::<_, String>(0))?
            .collect::<rusqlite::Result<Vec<_>>>()?;

        // Optional CIELAB color similarity filter
        let filtered_ids: Vec<String> = if let Some(hex) = query
            .color_hex
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
        {
            if let Some((r, g, b)) = parse_hex(hex) {
                let (tl, ta, tb) = rgb_to_lab(r, g, b);
                let tol = query.color_tolerance.unwrap_or(28.0);
                let mut matched: Vec<(String, f64)> = Vec::new();
                let mut c_stmt = self
                    .conn
                    .prepare("SELECT l, a, b FROM asset_colors WHERE asset_id = ?1")?;
                for aid in candidate_ids {
                    let mut best = f64::MAX;
                    let rows = c_stmt.query_map(params![aid], |row| {
                        Ok((
                            row.get::<_, f64>(0)?,
                            row.get::<_, f64>(1)?,
                            row.get::<_, f64>(2)?,
                        ))
                    })?;
                    for (l, a, bv) in rows.flatten() {
                        let dist = lab_distance(tl, ta, tb, l, a, bv);
                        if dist < best {
                            best = dist;
                        }
                    }
                    if best <= tol {
                        matched.push((aid, best));
                    }
                }
                matched.sort_by(|x, y| x.1.partial_cmp(&y.1).unwrap_or(std::cmp::Ordering::Equal));
                matched.into_iter().map(|(id, _)| id).collect()
            } else {
                candidate_ids
            }
        } else {
            candidate_ids
        };

        let total = filtered_ids.len() as i64;
        let offset = query.offset.unwrap_or(0).max(0) as usize;
        let limit = query.limit.unwrap_or(500).clamp(1, 5000) as usize;

        let mut assets = Vec::new();
        for id in filtered_ids.into_iter().skip(offset).take(limit) {
            if let Some(a) = self.hydrate_asset(&id)? {
                assets.push(a);
            }
        }

        Ok(AssetQueryResult { assets, total })
    }

    pub fn update_asset_metadata(&self, id: &str, input: &UpdateAssetInput) -> Result<Asset> {
        let existing = self
            .hydrate_asset(id)?
            .ok_or_else(|| anyhow!("Asset not found: {id}"))?;
        let now = Utc::now().timestamp_millis();

        let name = input
            .name
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .unwrap_or(&existing.name);
        let category_id = input.category_id.as_deref().unwrap_or(&existing.category_id);
        let notes = input.notes.as_deref().unwrap_or(&existing.notes);
        let source_url = input.source_url.as_deref().unwrap_or(&existing.source_url);
        let rating = input.rating.unwrap_or(existing.rating).clamp(0, 5);
        let is_favorite = if input.is_favorite.unwrap_or(existing.is_favorite) {
            1
        } else {
            0
        };
        let metadata_json = input
            .metadata_json
            .as_deref()
            .unwrap_or(&existing.metadata_json);

        self.conn.execute(
            "UPDATE assets SET name=?1, category_id=?2, notes=?3, source_url=?4, rating=?5, is_favorite=?6, metadata_json=?7, updated_at=?8 WHERE id=?9",
            params![name, category_id, notes, source_url, rating, is_favorite, metadata_json, now, id],
        )?;

        let final_tags = if let Some(tags) = &input.tags {
            self.replace_asset_tags(id, tags)?;
            tags.clone()
        } else {
            existing.tags.clone()
        };

        // Keep existing FTS content_text if any
        let existing_content: String = self
            .conn
            .query_row(
                "SELECT content_text FROM assets_fts WHERE asset_id = ?1",
                params![id],
                |r| r.get(0),
            )
            .unwrap_or_default();

        self.sync_fts_row(
            id,
            name,
            &existing.ext,
            notes,
            source_url,
            &final_tags,
            &existing_content,
        )?;

        self.hydrate_asset(id)?
            .ok_or_else(|| anyhow!("Asset missing after update"))
    }

    pub fn set_custom_cover(&self, asset_id: &str, rel_cover_path: &str) -> Result<Asset> {
        let now = Utc::now().timestamp_millis();
        self.conn.execute(
            "UPDATE assets SET custom_cover_path = ?1, updated_at = ?2 WHERE id = ?3",
            params![rel_cover_path, now, asset_id],
        )?;
        self.hydrate_asset(asset_id)?
            .ok_or_else(|| anyhow!("Asset not found"))
    }

    pub fn record_asset_usage(&self, asset_id: &str) -> Result<()> {
        let now = Utc::now().timestamp_millis();
        self.conn.execute(
            "UPDATE assets SET use_count = use_count + 1, last_used_at = ?1 WHERE id = ?2",
            params![now, asset_id],
        )?;
        Ok(())
    }

    pub fn delete_assets(&self, asset_ids: &[String], delete_managed_files: bool) -> Result<usize> {
        let mut deleted = 0;
        for id in asset_ids {
            if let Some(asset) = self.hydrate_asset(id)? {
                if delete_managed_files
                    && (asset.storage_mode == "managed" || asset.storage_mode == "native")
                {
                    let p = PathBuf::from(&asset.resolved_path);
                    let _ = std::fs::remove_file(p);
                }
                self.conn
                    .execute("DELETE FROM assets_fts WHERE asset_id = ?1", params![id])?;
                self.conn
                    .execute("DELETE FROM assets WHERE id = ?1", params![id])?;
                deleted += 1;
            }
        }
        Ok(deleted)
    }

    pub fn list_tags(&self) -> Result<Vec<(String, i64)>> {
        let mut stmt = self.conn.prepare(
            "SELECT t.name, COUNT(at.asset_id) AS cnt
             FROM tags t
             LEFT JOIN asset_tags at ON at.tag_id = t.id
             GROUP BY t.id
             HAVING cnt > 0
             ORDER BY cnt DESC, t.name ASC",
        )?;
        let rows = stmt.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, i64>(1)?)))?;
        Ok(rows.collect::<rusqlite::Result<Vec<_>>>()?)
    }

    // -------------------------------------------------------------------------
    // Watch Folders & Missing Asset Sync
    // -------------------------------------------------------------------------

    pub fn list_watch_folders(&self) -> Result<Vec<WatchFolder>> {
        let mut stmt = self.conn.prepare(
            "SELECT id, folder_path, default_category_id, default_collection_id,
                    auto_subcollections, last_synced_at, is_active
             FROM watch_folders ORDER BY folder_path ASC",
        )?;
        let rows = stmt.query_map([], |r| {
            Ok(WatchFolder {
                id: r.get(0)?,
                folder_path: r.get(1)?,
                default_category_id: r.get(2)?,
                default_collection_id: r.get(3)?,
                auto_subcollections: r.get::<_, i64>(4)? != 0,
                last_synced_at: r.get(5)?,
                is_active: r.get::<_, i64>(6)? != 0,
            })
        })?;
        Ok(rows.collect::<rusqlite::Result<Vec<_>>>()?)
    }

    pub fn add_watch_folder(
        &self,
        folder_path: &str,
        default_category_id: Option<&str>,
        default_collection_id: Option<&str>,
        auto_subcollections: bool,
    ) -> Result<WatchFolder> {
        let id = Uuid::new_v4().to_string();
        let now = Utc::now().timestamp_millis();
        self.conn.execute(
            "INSERT INTO watch_folders (id, folder_path, default_category_id, default_collection_id, auto_subcollections, last_synced_at, is_active)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, 1)",
            params![
                id,
                folder_path,
                default_category_id,
                default_collection_id,
                if auto_subcollections { 1 } else { 0 },
                now
            ],
        )?;
        Ok(WatchFolder {
            id,
            folder_path: folder_path.to_string(),
            default_category_id: default_category_id.map(|s| s.to_string()),
            default_collection_id: default_collection_id.map(|s| s.to_string()),
            auto_subcollections,
            last_synced_at: Some(now),
            is_active: true,
        })
    }

    pub fn remove_watch_folder(&self, id: &str, remove_indexed_assets: bool) -> Result<()> {
        if remove_indexed_assets {
            let mut stmt = self
                .conn
                .prepare("SELECT id FROM assets WHERE watch_folder_id = ?1")?;
            let ids: Vec<String> = stmt
                .query_map(params![id], |r| r.get::<_, String>(0))?
                .collect::<rusqlite::Result<Vec<_>>>()?;
            self.delete_assets(&ids, false)?;
        }
        self.conn
            .execute("DELETE FROM watch_folders WHERE id = ?1", params![id])?;
        Ok(())
    }

    pub fn touch_watch_folder_synced(&self, id: &str) -> Result<()> {
        let now = Utc::now().timestamp_millis();
        self.conn.execute(
            "UPDATE watch_folders SET last_synced_at = ?1 WHERE id = ?2",
            params![now, id],
        )?;
        Ok(())
    }

    pub fn reconcile_missing_watched_assets(&self, watch_folder_id: &str) -> Result<usize> {
        let mut stmt = self
            .conn
            .prepare("SELECT id, file_path FROM assets WHERE watch_folder_id = ?1")?;
        let pairs: Vec<(String, String)> = stmt
            .query_map(params![watch_folder_id], |r| Ok((r.get(0)?, r.get(1)?)))?
            .collect::<rusqlite::Result<Vec<_>>>()?;

        let mut missing_count = 0;
        let mut upd = self
            .conn
            .prepare("UPDATE assets SET is_missing = ?1 WHERE id = ?2")?;
        for (aid, fp) in pairs {
            let missing = !Path::new(&fp).exists();
            if missing {
                missing_count += 1;
            }
            upd.execute(params![if missing { 1 } else { 0 }, aid])?;
        }
        Ok(missing_count)
    }

    // -------------------------------------------------------------------------
    // Smart Collections
    // -------------------------------------------------------------------------

    pub fn list_smart_collections(&self) -> Result<Vec<SmartCollection>> {
        let mut stmt = self.conn.prepare(
            "SELECT id, name, rules_json, icon, created_at FROM smart_collections ORDER BY created_at DESC",
        )?;
        let rows = stmt.query_map([], |r| {
            Ok(SmartCollection {
                id: r.get(0)?,
                name: r.get(1)?,
                rules_json: r.get(2)?,
                icon: r.get(3)?,
                created_at: r.get(4)?,
            })
        })?;
        Ok(rows.collect::<rusqlite::Result<Vec<_>>>()?)
    }

    pub fn save_smart_collection(
        &self,
        name: &str,
        rules_json: &str,
        icon: Option<&str>,
    ) -> Result<SmartCollection> {
        let id = Uuid::new_v4().to_string();
        let now = Utc::now().timestamp_millis();
        let ic = icon.unwrap_or("sparkles").to_string();
        self.conn.execute(
            "INSERT INTO smart_collections (id, name, rules_json, icon, created_at) VALUES (?1,?2,?3,?4,?5)",
            params![id, name.trim(), rules_json, ic, now],
        )?;
        Ok(SmartCollection {
            id,
            name: name.trim().to_string(),
            rules_json: rules_json.to_string(),
            icon: ic,
            created_at: now,
        })
    }

    pub fn delete_smart_collection(&self, id: &str) -> Result<()> {
        self.conn
            .execute("DELETE FROM smart_collections WHERE id = ?1", params![id])?;
        Ok(())
    }

    // -------------------------------------------------------------------------
    // Stats & Storage Reporting
    // -------------------------------------------------------------------------

    pub fn get_vault_stats(&self) -> Result<VaultStats> {
        let total_assets: i64 =
            self.conn
                .query_row("SELECT COUNT(*) FROM assets", [], |r| r.get(0))?;
        let uncategorized_count: i64 = self.conn.query_row(
            "SELECT COUNT(*) FROM assets a WHERE NOT EXISTS (SELECT 1 FROM asset_collections ac WHERE ac.asset_id = a.id)",
            [],
            |r| r.get(0),
        )?;
        let favorites_count: i64 = self.conn.query_row(
            "SELECT COUNT(*) FROM assets WHERE is_favorite = 1",
            [],
            |r| r.get(0),
        )?;
        let recent_count: i64 = self.conn.query_row(
            "SELECT COUNT(*) FROM assets WHERE last_used_at IS NOT NULL",
            [],
            |r| r.get(0),
        )?;
        let missing_count: i64 = self.conn.query_row(
            "SELECT COUNT(*) FROM assets WHERE is_missing = 1",
            [],
            |r| r.get(0),
        )?;
        let total_collections: i64 =
            self.conn
                .query_row("SELECT COUNT(*) FROM collections", [], |r| r.get(0))?;
        let total_project_packs: i64 =
            self.conn
                .query_row("SELECT COUNT(*) FROM project_packs", [], |r| r.get(0))?;
        let active_watch_folders: i64 = self.conn.query_row(
            "SELECT COUNT(*) FROM watch_folders WHERE is_active = 1",
            [],
            |r| r.get(0),
        )?;

        let managed_bytes =
            dir_size(&self.vault_root.join("assets")) + dir_size(&self.vault_root.join("managed"));
        let cache_bytes = dir_size(&self.vault_root.join("thumbnails"))
            + dir_size(&self.vault_root.join("waveforms"));
        let db_bytes = std::fs::metadata(self.vault_root.join("vault.db"))
            .map(|m| m.len())
            .unwrap_or(0);

        Ok(VaultStats {
            total_assets,
            uncategorized_count,
            favorites_count,
            recent_count,
            missing_count,
            total_collections,
            total_project_packs,
            active_watch_folders,
            managed_bytes,
            cache_bytes,
            db_bytes,
        })
    }

    pub fn list_assets_in_pack(&self, pack_id: &str) -> Result<Vec<Asset>> {
        let mut stmt = self
            .conn
            .prepare("SELECT asset_id FROM asset_project_packs WHERE pack_id = ?1")?;
        let ids: Vec<String> = stmt
            .query_map(params![pack_id], |r| r.get::<_, String>(0))?
            .collect::<rusqlite::Result<Vec<_>>>()?;
        let mut assets = Vec::new();
        let mut seen = HashSet::new();
        for id in ids {
            if seen.insert(id.clone()) {
                if let Some(a) = self.hydrate_asset(&id)? {
                    assets.push(a);
                }
            }
        }
        Ok(assets)
    }

    pub fn list_legacy_managed_assets(&self) -> Result<Vec<(String, String, String, String, String)>> {
        let mut stmt = self.conn.prepare(
            "SELECT id, category_id, name, ext, file_path
             FROM assets
             WHERE storage_mode IN ('managed', 'native')
               AND file_path LIKE 'managed/%'",
        )?;
        let rows = stmt.query_map([], |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, String>(1)?,
                r.get::<_, String>(2)?,
                r.get::<_, String>(3)?,
                r.get::<_, String>(4)?,
            ))
        })?;
        Ok(rows.collect::<rusqlite::Result<Vec<_>>>()?)
    }

    pub fn update_asset_file_path(&self, asset_id: &str, new_file_path: &str) -> Result<()> {
        let now = Utc::now().timestamp_millis();
        self.conn.execute(
            "UPDATE assets SET file_path = ?1, updated_at = ?2 WHERE id = ?3",
            params![new_file_path, now, asset_id],
        )?;
        Ok(())
    }
}

pub fn dir_size(path: &Path) -> u64 {
    if !path.exists() {
        return 0;
    }
    walkdir::WalkDir::new(path)
        .into_iter()
        .flatten()
        .filter_map(|e| e.metadata().ok())
        .filter(|m| m.is_file())
        .map(|m| m.len())
        .sum()
}

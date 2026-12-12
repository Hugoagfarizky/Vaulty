use anyhow::{anyhow, Result};
use serde_json::{json, Value};
use std::io::{self, BufRead, Write};
use std::path::PathBuf;
use vaulty_core::models::{AssetQuery, NativeAssetInput};
use vaulty_core::vault::{load_app_config, Vault};

const PROTOCOL_VERSION: &str = "2024-11-05";

fn resolve_vault_path(cli_vault: Option<&str>) -> Result<PathBuf> {
    if let Some(p) = cli_vault.filter(|s| !s.trim().is_empty()) {
        return Ok(PathBuf::from(p));
    }
    if let Ok(env_p) = std::env::var("VAULTY_VAULT_PATH") {
        if !env_p.trim().is_empty() {
            return Ok(PathBuf::from(env_p));
        }
    }
    let cfg = load_app_config();
    if let Some(active) = cfg.active_vault_path {
        return Ok(PathBuf::from(active));
    }
    Err(anyhow!(
        "No active Vaulty vault configured. Pass --vault <path> or set VAULTY_VAULT_PATH."
    ))
}

fn tool_definitions() -> Value {
    json!([
        {
            "name": "list_vaults",
            "description": "List recent Vaulty asset vaults and the currently active vault path.",
            "annotations": {
                "readOnlyHint": true,
                "destructiveHint": false,
                "idempotentHint": true,
                "openWorldHint": false
            },
            "inputSchema": {
                "type": "object",
                "properties": {}
            }
        },
        {
            "name": "get_vault_stats",
            "description": "Return asset counts, collection counts, project packs, watch folders, and storage breakdown for the active Vaulty vault.",
            "annotations": {
                "readOnlyHint": true,
                "destructiveHint": false,
                "idempotentHint": true,
                "openWorldHint": false
            },
            "inputSchema": {
                "type": "object",
                "properties": {
                    "vault_path": { "type": "string", "description": "Optional vault directory override" }
                }
            }
        },
        {
            "name": "list_categories_and_collections",
            "description": "List all 16 curated Vaulty asset categories along with their category-scoped collections, nested sub-collections, and cross-category Project Packs.",
            "annotations": {
                "readOnlyHint": true,
                "destructiveHint": false,
                "idempotentHint": true,
                "openWorldHint": false
            },
            "inputSchema": {
                "type": "object",
                "properties": {
                    "vault_path": { "type": "string" }
                }
            }
        },
        {
            "name": "search_assets",
            "description": "Search Vaulty assets using full-text search (FTS5), category, collection, project pack, tags, file extension, or closest dominant HEX color (CIELAB).",
            "annotations": {
                "readOnlyHint": true,
                "destructiveHint": false,
                "idempotentHint": true,
                "openWorldHint": false
            },
            "inputSchema": {
                "type": "object",
                "properties": {
                    "query": { "type": "string", "description": "Search keywords (matches name, tags, notes, source URL, SVG/snippet/prompt/repo/docs/dataset content)" },
                    "category_id": { "type": "string", "description": "One of: design, photo, audio, video, font, 3d, palette, snippet, preset, reference, prompt, github, template, tools, docs, dataset" },
                    "collection_id": { "type": "string", "description": "Filter inside a specific collection (includes nested sub-collections)" },
                    "project_pack_id": { "type": "string", "description": "Filter inside a cross-category project pack" },
                    "ext": { "type": "string", "description": "File extension without dot, e.g. svg, png, wav, ttf, css, prompt, repo, csv, json" },
                    "tag": { "type": "string", "description": "Tag name without #" },
                    "color_hex": { "type": "string", "description": "Target HEX color like #7C3AED for CIELAB similarity matching" },
                    "limit": { "type": "integer", "description": "Maximum results (default 30, max 200)" },
                    "vault_path": { "type": "string" }
                }
            }
        },
        {
            "name": "get_asset_detail",
            "description": "Get complete metadata, resolved file path, dominant colors, tags, collections, and inline text content (for SVG, code snippets, AI prompts, GitHub repos, color palettes, tools, docs, CSV/JSON datasets) for a specific asset.",
            "annotations": {
                "readOnlyHint": true,
                "destructiveHint": false,
                "idempotentHint": true,
                "openWorldHint": false
            },
            "inputSchema": {
                "type": "object",
                "required": ["asset_id"],
                "properties": {
                    "asset_id": { "type": "string" },
                    "include_content": { "type": "boolean", "description": "Include raw UTF-8 text content for text-based asset files (default true)" },
                    "vault_path": { "type": "string" }
                }
            }
        },
        {
            "name": "copy_asset_to_project",
            "description": "Copy one or more Vaulty assets (or an entire Project Pack) directly into a target project directory on disk so the user can immediately use them in code or design.",
            "annotations": {
                "readOnlyHint": false,
                "destructiveHint": false,
                "idempotentHint": true,
                "openWorldHint": false
            },
            "inputSchema": {
                "type": "object",
                "required": ["target_dir"],
                "properties": {
                    "asset_ids": { "type": "array", "items": { "type": "string" }, "description": "List of asset IDs to copy" },
                    "project_pack_id": { "type": "string", "description": "Optional Project Pack ID to export all pack assets organized by category" },
                    "target_dir": { "type": "string", "description": "Destination directory inside the user's active project" },
                    "vault_path": { "type": "string" }
                }
            }
        },
        {
            "name": "create_collection",
            "description": "Create a new collection (or nested sub-collection) inside one of Vaulty's 16 curated asset categories.",
            "annotations": {
                "readOnlyHint": false,
                "destructiveHint": false,
                "idempotentHint": false,
                "openWorldHint": false
            },
            "inputSchema": {
                "type": "object",
                "required": ["category_id", "name"],
                "properties": {
                    "category_id": { "type": "string" },
                    "name": { "type": "string" },
                    "parent_id": { "type": "string" },
                    "description": { "type": "string" },
                    "accent_color": { "type": "string" },
                    "vault_path": { "type": "string" }
                }
            }
        },
        {
            "name": "assign_to_collection",
            "description": "Assign one or more existing assets to a category collection or a cross-category Project Pack without duplicating files.",
            "annotations": {
                "readOnlyHint": false,
                "destructiveHint": false,
                "idempotentHint": true,
                "openWorldHint": false
            },
            "inputSchema": {
                "type": "object",
                "required": ["asset_ids"],
                "properties": {
                    "asset_ids": { "type": "array", "items": { "type": "string" } },
                    "collection_id": { "type": "string" },
                    "project_pack_id": { "type": "string" },
                    "vault_path": { "type": "string" }
                }
            }
        },
        {
            "name": "save_native_asset",
            "description": "Save a new AI Prompt, GitHub Repo, SVG icon/logo, Color Palette, Code Snippet/Shader, UI Template, CLI Tool/Cheat Sheet, Doc/Proposal, Mock Data, or Reference Link directly into Vaulty.",
            "annotations": {
                "readOnlyHint": false,
                "destructiveHint": false,
                "idempotentHint": false,
                "openWorldHint": false
            },
            "inputSchema": {
                "type": "object",
                "required": ["category_id", "name", "ext", "content"],
                "properties": {
                    "category_id": { "type": "string", "description": "e.g. prompt, github, design, palette, snippet, template, tools, docs, dataset, reference" },
                    "name": { "type": "string" },
                    "ext": { "type": "string", "description": "e.g. prompt, repo, svg, css, ts, glsl, vaulty-palette, sh, md, csv, json" },
                    "content": { "type": "string", "description": "Raw text content of the asset" },
                    "source_url": { "type": "string" },
                    "notes": { "type": "string" },
                    "tags": { "type": "array", "items": { "type": "string" } },
                    "collection_id": { "type": "string" },
                    "colors_hex": { "type": "array", "items": { "type": "string" } },
                    "vault_path": { "type": "string" }
                }
            }
        },
        {
            "name": "import_files",
            "description": "Import one or more existing local files from disk (photos, vectors, audio, video, fonts, 3D models, docs, etc.) into Vaulty with automatic metadata/thumbnail/color extraction and BLAKE3 deduplication.",
            "annotations": {
                "readOnlyHint": false,
                "destructiveHint": false,
                "idempotentHint": true,
                "openWorldHint": false
            },
            "inputSchema": {
                "type": "object",
                "required": ["paths"],
                "properties": {
                    "paths": { "type": "array", "items": { "type": "string" }, "description": "Absolute file paths on disk to import" },
                    "copy_to_managed": { "type": "boolean", "description": "Copy into Vaulty per-category assets/ folder (default true)" },
                    "category_id": { "type": "string", "description": "Optional category override (auto-detected from extension if omitted)" },
                    "collection_id": { "type": "string", "description": "Optional collection ID to assign imported assets to" },
                    "vault_path": { "type": "string" }
                }
            }
        }
    ])
}

pub fn handle_mcp_request(req: &Value, default_vault: Option<&str>) -> Option<Value> {
    let method = req.get("method").and_then(|m| m.as_str()).unwrap_or("");
    let id = req.get("id").cloned();

    // JSON-RPC notifications (no id) require no response
    if id.is_none() && method.starts_with("notifications/") {
        return None;
    }

    let result: Result<Value> = match method {
        "initialize" => Ok(json!({
            "protocolVersion": PROTOCOL_VERSION,
            "capabilities": {
                "tools": {}
            },
            "serverInfo": {
                "name": "vaulty-mcp",
                "version": env!("CARGO_PKG_VERSION")
            }
        })),
        "ping" => Ok(json!({})),
        "tools/list" => Ok(json!({
            "tools": tool_definitions()
        })),
        "tools/call" => {
            let params = req.get("params").cloned().unwrap_or_else(|| json!({}));
            let tool_name = params.get("name").and_then(|n| n.as_str()).unwrap_or("");
            let args = params.get("arguments").cloned().unwrap_or_else(|| json!({}));
            match execute_tool(tool_name, &args, default_vault) {
                Ok(data) => Ok(json!({
                    "content": [
                        {
                            "type": "text",
                            "text": serde_json::to_string_pretty(&data).unwrap_or_else(|_| "{}".to_string())
                        }
                    ]
                })),
                Err(err) => Ok(json!({
                    "isError": true,
                    "content": [
                        {
                            "type": "text",
                            "text": format!("Vaulty MCP error: {err}")
                        }
                    ]
                })),
            }
        }
        other => Err(anyhow!("Method not found: {other}")),
    };

    let response = match result {
        Ok(res) => json!({
            "jsonrpc": "2.0",
            "id": id.unwrap_or(Value::Null),
            "result": res
        }),
        Err(err) => json!({
            "jsonrpc": "2.0",
            "id": id.unwrap_or(Value::Null),
            "error": {
                "code": -32601,
                "message": err.to_string()
            }
        }),
    };
    Some(response)
}

fn execute_tool(name: &str, args: &Value, default_vault: Option<&str>) -> Result<Value> {
    if name == "list_vaults" {
        let cfg = load_app_config();
        return Ok(serde_json::to_value(cfg)?);
    }

    let vp = args
        .get("vault_path")
        .and_then(|v| v.as_str())
        .or(default_vault);
    let vault_path = resolve_vault_path(vp)?;
    let vault = Vault::open(&vault_path)?;

    match name {
        "get_vault_stats" => {
            let stats = vault.db.get_vault_stats()?;
            Ok(json!({ "vault": vault.info, "stats": stats }))
        }
        "list_categories_and_collections" => {
            let tree = vault.db.list_category_tree()?;
            let packs = vault.db.list_project_packs()?;
            Ok(json!({ "categories": tree, "project_packs": packs }))
        }
        "search_assets" => {
            let q = AssetQuery {
                search: args.get("query").and_then(|v| v.as_str()).map(String::from),
                category_id: args.get("category_id").and_then(|v| v.as_str()).map(String::from),
                collection_id: args.get("collection_id").and_then(|v| v.as_str()).map(String::from),
                project_pack_id: args.get("project_pack_id").and_then(|v| v.as_str()).map(String::from),
                ext: args.get("ext").and_then(|v| v.as_str()).map(String::from),
                tag: args.get("tag").and_then(|v| v.as_str()).map(String::from),
                color_hex: args.get("color_hex").and_then(|v| v.as_str()).map(String::from),
                limit: Some(args.get("limit").and_then(|v| v.as_i64()).unwrap_or(30).clamp(1, 200)),
                ..Default::default()
            };
            let res = vault.db.query_assets(&q)?;
            Ok(serde_json::to_value(res)?)
        }
        "get_asset_detail" => {
            let asset_id = args
                .get("asset_id")
                .and_then(|v| v.as_str())
                .ok_or_else(|| anyhow!("asset_id is required"))?;
            let include_content = args
                .get("include_content")
                .and_then(|v| v.as_bool())
                .unwrap_or(true);
            let asset = vault
                .db
                .hydrate_asset(asset_id)?
                .ok_or_else(|| anyhow!("Asset not found: {asset_id}"))?;
            let text_content = if include_content
                && matches!(
                    asset.ext.as_str(),
                    "svg"
                        | "css"
                        | "scss"
                        | "html"
                        | "js"
                        | "jsx"
                        | "ts"
                        | "tsx"
                        | "rs"
                        | "glsl"
                        | "wgsl"
                        | "json"
                        | "md"
                        | "txt"
                        | "gpl"
                        | "vaulty-palette"
                        | "prompt"
                        | "cursorrules"
                        | "skill"
                        | "repo"
                        | "sh"
                        | "ps1"
                        | "bat"
                        | "cmd"
                        | "tool"
                        | "csv"
                        | "tsv"
                        | "xml"
                        | "ndjson"
                        | "sql"
                        | "yaml"
                        | "yml"
                        | "toml"
                ) {
                std::fs::read_to_string(&asset.resolved_path)
                    .ok()
                    .map(|s| s.chars().take(65536).collect::<String>())
            } else {
                None
            };
            Ok(json!({ "asset": asset, "text_content": text_content }))
        }
        "copy_asset_to_project" => {
            let target_dir = args
                .get("target_dir")
                .and_then(|v| v.as_str())
                .ok_or_else(|| anyhow!("target_dir is required"))?;
            let target = PathBuf::from(target_dir);
            let mut copied = Vec::new();
            if let Some(pack_id) = args.get("project_pack_id").and_then(|v| v.as_str()) {
                for p in vault.export_project_pack(pack_id, &target)? {
                    copied.push(p.to_string_lossy().to_string());
                }
            }
            if let Some(arr) = args.get("asset_ids").and_then(|v| v.as_array()) {
                for item in arr {
                    if let Some(aid) = item.as_str() {
                        let dest = vault.copy_asset_to_project(aid, &target, None)?;
                        copied.push(dest.to_string_lossy().to_string());
                    }
                }
            }
            Ok(json!({ "copied_files": copied, "count": copied.len() }))
        }
        "create_collection" => {
            let category_id = args
                .get("category_id")
                .and_then(|v| v.as_str())
                .ok_or_else(|| anyhow!("category_id is required"))?;
            let col_name = args
                .get("name")
                .and_then(|v| v.as_str())
                .ok_or_else(|| anyhow!("name is required"))?;
            let col = vault.db.create_collection(
                category_id,
                args.get("parent_id").and_then(|v| v.as_str()),
                col_name,
                args.get("description").and_then(|v| v.as_str()),
                args.get("accent_color").and_then(|v| v.as_str()),
                None,
                Some("uniform"),
            )?;
            Ok(serde_json::to_value(col)?)
        }
        "assign_to_collection" => {
            let asset_ids: Vec<String> = args
                .get("asset_ids")
                .and_then(|v| v.as_array())
                .ok_or_else(|| anyhow!("asset_ids array is required"))?
                .iter()
                .filter_map(|v| v.as_str().map(String::from))
                .collect();
            if let Some(col_id) = args.get("collection_id").and_then(|v| v.as_str()) {
                vault.db.assign_assets_to_collection(&asset_ids, col_id)?;
            }
            if let Some(pack_id) = args.get("project_pack_id").and_then(|v| v.as_str()) {
                vault.db.assign_assets_to_pack(&asset_ids, pack_id)?;
            }
            Ok(json!({ "ok": true, "assigned": asset_ids.len() }))
        }
        "save_native_asset" => {
            let input = NativeAssetInput {
                category_id: args
                    .get("category_id")
                    .and_then(|v| v.as_str())
                    .ok_or_else(|| anyhow!("category_id is required"))?
                    .to_string(),
                name: args
                    .get("name")
                    .and_then(|v| v.as_str())
                    .ok_or_else(|| anyhow!("name is required"))?
                    .to_string(),
                ext: args
                    .get("ext")
                    .and_then(|v| v.as_str())
                    .ok_or_else(|| anyhow!("ext is required"))?
                    .to_string(),
                content: args
                    .get("content")
                    .and_then(|v| v.as_str())
                    .ok_or_else(|| anyhow!("content is required"))?
                    .to_string(),
                metadata_json: None,
                source_url: args.get("source_url").and_then(|v| v.as_str()).map(String::from),
                notes: args.get("notes").and_then(|v| v.as_str()).map(String::from),
                tags: args
                    .get("tags")
                    .and_then(|v| v.as_array())
                    .map(|a| a.iter().filter_map(|x| x.as_str().map(String::from)).collect())
                    .unwrap_or_default(),
                collection_id: args.get("collection_id").and_then(|v| v.as_str()).map(String::from),
                colors_hex: args
                    .get("colors_hex")
                    .and_then(|v| v.as_array())
                    .map(|a| a.iter().filter_map(|x| x.as_str().map(String::from)).collect()),
            };
            let asset = vault.create_native_asset(&input)?;
            Ok(serde_json::to_value(asset)?)
        }
        "import_files" => {
            let paths: Vec<PathBuf> = args
                .get("paths")
                .and_then(|v| v.as_array())
                .ok_or_else(|| anyhow!("paths array is required"))?
                .iter()
                .filter_map(|v| v.as_str().map(PathBuf::from))
                .collect();
            let copy_to_managed = args
                .get("copy_to_managed")
                .and_then(|v| v.as_bool())
                .unwrap_or(true);
            let category_id = args.get("category_id").and_then(|v| v.as_str());
            let collection_id = args.get("collection_id").and_then(|v| v.as_str());
            let summary = vault.import_files(&paths, copy_to_managed, category_id, collection_id, None)?;
            Ok(serde_json::to_value(summary)?)
        }
        other => Err(anyhow!("Unknown Vaulty MCP tool: {other}")),
    }
}

fn main() -> Result<()> {
    let mut cli_vault: Option<String> = None;
    let args: Vec<String> = std::env::args().collect();
    let mut i = 1;
    while i < args.len() {
        if (args[i] == "--vault" || args[i] == "-v") && i + 1 < args.len() {
            cli_vault = Some(args[i + 1].clone());
            i += 2;
        } else {
            i += 1;
        }
    }

    let stdin = io::stdin();
    let mut stdout = io::stdout();

    for line in stdin.lock().lines() {
        let line = match line {
            Ok(l) => l,
            Err(_) => break,
        };
        let trimmed = line.trim();
        if trimmed.is_empty() {
            continue;
        }
        let Ok(req) = serde_json::from_str::<Value>(trimmed) else {
            continue;
        };
        if let Some(resp) = handle_mcp_request(&req, cli_vault.as_deref()) {
            writeln!(stdout, "{}", serde_json::to_string(&resp)?)?;
            stdout.flush()?;
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn call_tool(id: i64, name: &str, arguments: Value, vp: &str) -> Value {
        let resp = handle_mcp_request(
            &json!({
                "jsonrpc": "2.0",
                "id": id,
                "method": "tools/call",
                "params": {
                    "name": name,
                    "arguments": arguments
                }
            }),
            Some(vp),
        )
        .unwrap();
        assert!(
            resp["result"]["isError"].is_null(),
            "tool {name} returned error: {resp}"
        );
        let text = resp["result"]["content"][0]["text"].as_str().unwrap();
        serde_json::from_str(text).unwrap()
    }

    #[test]
    fn test_all_tools_declare_complete_mcp_annotations() {
        let list = handle_mcp_request(
            &json!({"jsonrpc": "2.0", "id": 1, "method": "tools/list"}),
            None,
        )
        .unwrap();
        let tools = list["result"]["tools"].as_array().unwrap();
        assert_eq!(tools.len(), 10);
        for tool in tools {
            let name = tool["name"].as_str().unwrap();
            let ann = &tool["annotations"];
            assert!(ann["readOnlyHint"].is_boolean(), "{name} missing readOnlyHint");
            assert!(ann["destructiveHint"].is_boolean(), "{name} missing destructiveHint");
            assert!(ann["idempotentHint"].is_boolean(), "{name} missing idempotentHint");
            assert!(ann["openWorldHint"].is_boolean(), "{name} missing openWorldHint");
        }
    }

    #[test]
    fn test_mcp_roundtrip_all_nine_tools() {
        let tmp = std::env::temp_dir().join(format!("vaulty_mcp_test_{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&tmp);
        let vault_path = tmp.join("Mcp.vaulty");
        let _vault = Vault::create(&vault_path, "MCP Test Vault").unwrap();
        let vp_str = vault_path.to_string_lossy().to_string();

        // 0. Initialize & tools/list
        let init = handle_mcp_request(
            &json!({"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {}}),
            Some(&vp_str),
        )
        .unwrap();
        assert_eq!(init["result"]["serverInfo"]["name"], "vaulty-mcp");

        // 1. list_vaults
        let vaults = call_tool(2, "list_vaults", json!({}), &vp_str);
        assert!(vaults["recent_vaults"].is_array());

        // 2. get_vault_stats
        let stats = call_tool(3, "get_vault_stats", json!({}), &vp_str);
        assert_eq!(stats["vault"]["name"], "MCP Test Vault");
        assert_eq!(stats["stats"]["total_assets"], 0);

        // 3. list_categories_and_collections
        let tree = call_tool(4, "list_categories_and_collections", json!({}), &vp_str);
        assert_eq!(tree["categories"].as_array().unwrap().len(), 16);

        // 4. create_collection
        let col = call_tool(
            5,
            "create_collection",
            json!({
                "category_id": "design",
                "name": "Dev Brand Icons",
                "description": "SVG icons for software projects",
                "accent_color": "#7C3AED"
            }),
            &vp_str,
        );
        let col_id = col["id"].as_str().unwrap().to_string();
        assert_eq!(col["name"], "Dev Brand Icons");

        // 5. save_native_asset
        let saved = call_tool(
            6,
            "save_native_asset",
            json!({
                "category_id": "design",
                "name": "Rust Mark",
                "ext": "svg",
                "content": "<svg xmlns='http://www.w3.org/2000/svg' width='64' height='64'><circle cx='32' cy='32' r='28' fill='#7C3AED'/></svg>",
                "tags": ["logo", "rust"]
            }),
            &vp_str,
        );
        let asset_id = saved["id"].as_str().unwrap().to_string();

        // 6. assign_to_collection
        let assign = call_tool(
            7,
            "assign_to_collection",
            json!({
                "asset_ids": [asset_id],
                "collection_id": col_id
            }),
            &vp_str,
        );
        assert_eq!(assign["ok"], true);
        assert_eq!(assign["assigned"], 1);

        // 7. search_assets
        let search = call_tool(
            8,
            "search_assets",
            json!({
                "query": "Rust",
                "category_id": "design",
                "collection_id": col_id,
                "ext": "svg"
            }),
            &vp_str,
        );
        assert_eq!(search["total"], 1);
        assert_eq!(search["assets"][0]["id"], asset_id);

        // 8. get_asset_detail
        let detail = call_tool(
            9,
            "get_asset_detail",
            json!({
                "asset_id": asset_id,
                "include_content": true
            }),
            &vp_str,
        );
        assert_eq!(detail["asset"]["name"], "Rust Mark");
        assert!(detail["text_content"].as_str().unwrap().contains("<svg"));

        // 9. copy_asset_to_project
        let out_dir = tmp.join("user_project_icons");
        let copy = call_tool(
            10,
            "copy_asset_to_project",
            json!({
                "asset_ids": [asset_id],
                "target_dir": out_dir.to_string_lossy()
            }),
            &vp_str,
        );
        assert_eq!(copy["count"], 1);
        assert!(out_dir.join("Rust Mark.svg").exists());

        // 10. import_files (from disk into collection)
        let ext_file = tmp.join("imported-sample.svg");
        std::fs::write(
            &ext_file,
            "<svg xmlns='http://www.w3.org/2000/svg' width='32' height='32'><rect width='32' height='32' fill='#10B981'/></svg>",
        )
        .unwrap();
        let imp = call_tool(
            11,
            "import_files",
            json!({
                "paths": [ext_file.to_string_lossy()],
                "copy_to_managed": true,
                "category_id": "design",
                "collection_id": col_id
            }),
            &vp_str,
        );
        assert_eq!(imp["imported"].as_array().unwrap().len(), 1);

        let _ = std::fs::remove_dir_all(&tmp);
    }
}

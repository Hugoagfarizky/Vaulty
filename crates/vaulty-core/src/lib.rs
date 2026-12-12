pub mod color;
pub mod db;
pub mod indexer;
pub mod models;
pub mod vault;

#[cfg(test)]
mod tests {
    use crate::models::{AssetQuery, NativeAssetInput, UpdateAssetInput};
    use crate::vault::Vault;
    use tempfile::tempdir;

    #[test]
    fn test_vault_category_collections_and_dedup() {
        let tmp = tempdir().unwrap();
        let vault_dir = tmp.path().join("Test.vaulty");
        let vault = Vault::create(&vault_dir, "Test Vault").unwrap();

        // 16 built-in curated categories + starter "Software & Brand Logos" collection
        let tree = vault.db.list_category_tree().unwrap();
        assert_eq!(tree.len(), 16);
        let design = tree.iter().find(|n| n.category.id == "design").unwrap();
        assert_eq!(design.collections.len(), 1);
        assert_eq!(design.collections[0].name, "Software & Brand Logos");

        // Nested sub-collection under Software & Brand Logos
        let logos_col = &design.collections[0];
        let dev_tools = vault
            .db
            .create_collection(
                "design",
                Some(&logos_col.id),
                "Dev Tools",
                Some("Rust, Figma, React"),
                Some("#6D28D9"),
                None,
                Some("uniform"),
            )
            .unwrap();

        // Create sample SVG on disk
        let svg_file = tmp.path().join("vaulty-icon.svg");
        std::fs::write(
            &svg_file,
            r##"<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128"><rect width="128" height="128" fill="#7C3AED"/></svg>"##,
        )
        .unwrap();

        // Import Managed -> into sub-collection Dev Tools
        let res1 = vault
            .import_files(&[svg_file.clone()], true, Some("design"), Some(&dev_tools.id), None)
            .unwrap();
        assert_eq!(res1.imported.len(), 1);
        assert_eq!(res1.duplicates.len(), 0);
        let asset = &res1.imported[0];
        assert_eq!(asset.ext, "svg");
        assert_eq!(asset.file_path, "assets/design/vaulty-icon.svg");
        assert!(vault_dir.join("assets").join("design").join("vaulty-icon.svg").exists());
        assert!(asset.thumb_path.is_some());
        assert!(!asset.colors.is_empty());

        // Importing a DIFFERENT file with the exact same name auto-suffixes without overwriting
        let svg_file_v2 = tmp.path().join("v2_dir").join("vaulty-icon.svg");
        std::fs::create_dir_all(svg_file_v2.parent().unwrap()).unwrap();
        std::fs::write(
            &svg_file_v2,
            r##"<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><circle cx="32" cy="32" r="24" fill="#10B981"/></svg>"##,
        )
        .unwrap();
        let res_v2 = vault
            .import_files(&[svg_file_v2], true, Some("design"), None, None)
            .unwrap();
        assert_eq!(res_v2.imported.len(), 1);
        assert_eq!(res_v2.imported[0].file_path, "assets/design/vaulty-icon-2.svg");

        // Importing exact same file again triggers BLAKE3 deduplication
        let res2 = vault
            .import_files(&[svg_file], true, Some("design"), Some(&logos_col.id), None)
            .unwrap();
        assert_eq!(res2.imported.len(), 0);
        assert_eq!(res2.duplicates.len(), 1);

        // Query parent collection ("Software & Brand Logos") includes child sub-collection assets
        let q_parent = vault
            .db
            .query_assets(&AssetQuery {
                collection_id: Some(logos_col.id.clone()),
                ..Default::default()
            })
            .unwrap();
        assert_eq!(q_parent.total, 1);

        // Color similarity search for purple (#6D28D9) finds the #7C3AED SVG!
        let q_color = vault
            .db
            .query_assets(&AssetQuery {
                color_hex: Some("#6D28D9".to_string()),
                color_tolerance: Some(25.0),
                ..Default::default()
            })
            .unwrap();
        assert_eq!(q_color.total, 1);

        // Project Pack cross-category & Export
        let pack = vault
            .db
            .create_project_pack("Web Redesign", Some("Assets for homepage"), None)
            .unwrap();
        vault
            .db
            .assign_assets_to_pack(&[asset.id.clone()], &pack.id)
            .unwrap();
        let export_dir = tmp.path().join("exported_pack");
        let exported = vault.export_project_pack(&pack.id, &export_dir).unwrap();
        assert_eq!(exported.len(), 1);
        assert!(exported[0].exists());

        // Native Code Snippet + FTS5 Search + Tagging
        let snippet = vault
            .create_native_asset(&NativeAssetInput {
                category_id: "snippet".to_string(),
                name: "Purple Glass Button".to_string(),
                ext: "css".to_string(),
                content: ".btn-vaulty { background: #7C3AED; backdrop-filter: blur(12px); }".to_string(),
                metadata_json: None,
                source_url: Some("https://vaulty.local".to_string()),
                notes: Some("Primary CTA glass style".to_string()),
                tags: vec!["css".to_string(), "button".to_string()],
                collection_id: None,
                colors_hex: None,
            })
            .unwrap();

        let fts = vault
            .db
            .query_assets(&AssetQuery {
                search: Some("backdrop".to_string()),
                ..Default::default()
            })
            .unwrap();
        assert_eq!(fts.total, 1);
        assert_eq!(fts.assets[0].id, snippet.id);

        // Update metadata & verify favorite filter
        vault
            .db
            .update_asset_metadata(
                &snippet.id,
                &UpdateAssetInput {
                    name: None,
                    category_id: None,
                    notes: None,
                    source_url: None,
                    rating: Some(5),
                    is_favorite: Some(true),
                    tags: None,
                    metadata_json: None,
                },
            )
            .unwrap();
        let favs = vault
            .db
            .query_assets(&AssetQuery {
                view: Some("favorites".to_string()),
                ..Default::default()
            })
            .unwrap();
        assert_eq!(favs.total, 1);
    }

    #[test]
    fn test_audio_wav_waveform_generation() {
        let tmp = tempdir().unwrap();
        let vault = Vault::create(&tmp.path().join("Audio.vaulty"), "Audio Vault").unwrap();

        // Synthesize a valid 0.25s 16-bit PCM mono WAV file (44.1 kHz)
        let wav_path = tmp.path().join("click-sfx.wav");
        let sample_rate: u32 = 44100;
        let num_samples: u32 = sample_rate / 4;
        let data_bytes = num_samples * 2;
        let mut wav = Vec::with_capacity(44 + data_bytes as usize);
        wav.extend_from_slice(b"RIFF");
        wav.extend_from_slice(&(36 + data_bytes).to_le_bytes());
        wav.extend_from_slice(b"WAVE");
        wav.extend_from_slice(b"fmt ");
        wav.extend_from_slice(&16u32.to_le_bytes());
        wav.extend_from_slice(&1u16.to_le_bytes()); // PCM
        wav.extend_from_slice(&1u16.to_le_bytes()); // mono
        wav.extend_from_slice(&sample_rate.to_le_bytes());
        wav.extend_from_slice(&(sample_rate * 2).to_le_bytes());
        wav.extend_from_slice(&2u16.to_le_bytes());
        wav.extend_from_slice(&16u16.to_le_bytes());
        wav.extend_from_slice(b"data");
        wav.extend_from_slice(&data_bytes.to_le_bytes());
        for i in 0..num_samples {
            let t = i as f32 / sample_rate as f32;
            let s = ((2.0 * std::f32::consts::PI * 440.0 * t).sin() * 20000.0) as i16;
            wav.extend_from_slice(&s.to_le_bytes());
        }
        std::fs::write(&wav_path, wav).unwrap();

        let res = vault.import_files(&[wav_path], true, None, None, None).unwrap();
        assert_eq!(res.imported.len(), 1);
        let audio = &res.imported[0];
        assert_eq!(audio.category_id, "audio");
        assert!(audio.duration_ms.unwrap_or(0) >= 200);
        assert!(audio.resolved_waveform_path.is_some());
        let wf_raw = std::fs::read_to_string(audio.resolved_waveform_path.as_ref().unwrap()).unwrap();
        let peaks: Vec<f32> = serde_json::from_str(&wf_raw).unwrap();
        assert_eq!(peaks.len(), 96);
    }

    #[test]
    fn test_prompt_and_github_repo_categories() {
        let tmp = tempdir().unwrap();
        let vault = Vault::create(&tmp.path().join("Dev.vaulty"), "Dev Vault").unwrap();

        let prompt = vault
            .create_native_asset(&NativeAssetInput {
                category_id: "prompt".to_string(),
                name: "Rust Architecture Reviewer".to_string(),
                ext: "prompt".to_string(),
                content: "Review {{crate_name}} for {{goal}} focusing on zero-copy performance.".to_string(),
                metadata_json: None,
                source_url: None,
                notes: Some("Used with Gemini & Claude".to_string()),
                tags: vec!["rust".to_string(), "review".to_string()],
                collection_id: None,
                colors_hex: None,
            })
            .unwrap();
        assert_eq!(prompt.category_id, "prompt");
        let pmeta: serde_json::Value = serde_json::from_str(&prompt.metadata_json).unwrap();
        assert_eq!(pmeta["variables"], serde_json::json!(["crate_name", "goal"]));

        let (slug, clone_cmd) =
            crate::indexer::parse_github_repo_slug("https://github.com/tauri-apps/tauri/").unwrap();
        assert_eq!(slug, "tauri-apps/tauri");
        assert_eq!(clone_cmd, "git clone https://github.com/tauri-apps/tauri.git");
    }
}

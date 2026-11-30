mod commands;
mod watcher;

use commands::AppState;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .manage(AppState::new())
        .invoke_handler(tauri::generate_handler![
            commands::get_bootstrap,
            commands::create_vault,
            commands::open_vault,
            commands::get_vault_stats,
            commands::clear_vault_cache,
            commands::list_category_tree,
            commands::create_collection,
            commands::update_collection,
            commands::delete_collection,
            commands::list_project_packs,
            commands::create_project_pack,
            commands::delete_project_pack,
            commands::assign_assets_to_collection,
            commands::remove_assets_from_collection,
            commands::assign_assets_to_pack,
            commands::remove_assets_from_pack,
            commands::export_project_pack,
            commands::query_assets,
            commands::import_files,
            commands::import_folder_as_collection,
            commands::create_native_asset,
            commands::update_asset_metadata,
            commands::bulk_update_assets,
            commands::set_asset_custom_cover,
            commands::delete_assets,
            commands::read_asset_text,
            commands::read_asset_waveform,
            commands::record_asset_usage,
            commands::copy_asset_to_project,
            commands::list_tags,
            commands::reveal_in_explorer,
            commands::start_native_drag,
            commands::list_watch_folders,
            commands::add_watch_folder,
            commands::remove_watch_folder,
            commands::rescan_watch_folder,
            commands::list_smart_collections,
            commands::save_smart_collection,
            commands::delete_smart_collection,
            commands::get_mcp_config,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Vaulty desktop application");
}

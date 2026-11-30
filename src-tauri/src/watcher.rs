use notify::RecursiveMode;
use notify_debouncer_mini::{new_debouncer, DebouncedEventKind, Debouncer};
use parking_lot::Mutex;
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Arc;
use std::time::Duration;
use tauri::{AppHandle, Emitter};
use vaulty_core::vault::Vault;

pub struct WatchManager {
    watchers: Mutex<HashMap<String, Debouncer<notify::RecommendedWatcher>>>,
}

impl WatchManager {
    pub fn new() -> Self {
        Self {
            watchers: Mutex::new(HashMap::new()),
        }
    }

    pub fn stop_all(&self) {
        self.watchers.lock().clear();
    }

    pub fn stop_folder(&self, watch_folder_id: &str) {
        self.watchers.lock().remove(watch_folder_id);
    }

    pub fn start_watching_vault(&self, app: &AppHandle, vault: &Arc<Mutex<Option<Vault>>>) {
        self.stop_all();
        let folders = {
            let guard = vault.lock();
            match guard.as_ref() {
                Some(v) => v.db.list_watch_folders().unwrap_or_default(),
                None => return,
            }
        };

        for wf in folders {
            if !wf.is_active {
                continue;
            }
            let path = PathBuf::from(&wf.folder_path);
            if !path.exists() {
                continue;
            }
            let wf_id = wf.id.clone();
            let wf_clone = wf.clone();
            let vault_arc = Arc::clone(vault);
            let app_handle = app.clone();

            let res = new_debouncer(Duration::from_millis(800), move |events: Result<Vec<notify_debouncer_mini::DebouncedEvent>, notify::Error>| {
                if let Ok(evts) = events {
                    let relevant = evts.iter().any(|e| matches!(e.kind, DebouncedEventKind::Any | DebouncedEventKind::AnyContinuous));
                    if relevant {
                        let synced = {
                            let guard = vault_arc.lock();
                            if let Some(v) = guard.as_ref() {
                                v.sync_watch_folder(&wf_clone).is_ok()
                            } else {
                                false
                            }
                        };
                        if synced {
                            let _ = app_handle.emit("vaulty://library-updated", &wf_clone.id);
                        }
                    }
                }
            });

            if let Ok(mut debouncer) = res {
                if debouncer.watcher().watch(&path, RecursiveMode::Recursive).is_ok() {
                    self.watchers.lock().insert(wf_id, debouncer);
                }
            }
        }
    }
}

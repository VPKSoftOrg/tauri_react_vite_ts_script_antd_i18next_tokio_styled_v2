use std::path::PathBuf;

use serde_derive::{Deserialize, Serialize};
use tauri::Manager;
use tokio::fs;

/// The software settings.
///
/// Missing fields are filled from [`AppConfig::default`], so config files written by an
/// older version (before a field was added) still load instead of failing.
#[derive(Debug, Serialize, Deserialize)]
#[serde(default)]
pub struct AppConfig {
    /// The current application locale used by the i18next library
    locale: String,
    /// A value indicating whether the plugin-window-state should be used to remember the previous window state.
    save_window_state: bool,
    /// A value indicating whether to use dark mode with the application.
    dark_mode: bool,
    /// A value indicating whether a load error occurred.
    error: bool,
    /// An error message if one occurred.
    error_message: String,
}

// The default value for the application configuration.
impl ::std::default::Default for AppConfig {
    fn default() -> Self {
        Self {
            locale: "en".to_string(),
            save_window_state: false,
            error: false,
            error_message: "".to_string(),
            dark_mode: false,
        }
    }
}

impl AppConfig {
    /// Creates a new AppConfig with the given error message and config path.
    /// # Arguments
    ///
    /// * `emsg` - The error message
    /// * `cfg_path` - The config path
    ///
    /// # Returns
    /// An AppConfig value
    pub fn error(emsg: &str, cfg_path: &str) -> Self {
        Self {
            error_message: format!("{}: '{}'", emsg, cfg_path),
            error: true,
            locale: "en".to_string(),
            save_window_state: false,
            dark_mode: false,
        }
    }
}

/// Gets the application config from a file or default if one doesn't exist.
/// # Arguments
/// * `app_handle` - The tauri application handle
///
/// # Returns
/// An AppConfig value
pub async fn get_app_config(cfg_path: &str) -> AppConfig {
    if !PathBuf::from(cfg_path).exists() {
        let success = set_app_config(cfg_path, AppConfig::default()).await;
        if !success {
            return AppConfig::error("Failed to save default config", cfg_path);
        }
    }

    match fs::read(cfg_path).await {
        // The vector to string
        Ok(v) => match String::from_utf8(v) {
            Ok(v) => match serde_json::from_str(v.as_str()) {
                Ok(config) => config,
                Err(e) => AppConfig::error(&e.to_string(), cfg_path),
            },
            Err(e) => AppConfig::error(&e.to_string(), cfg_path),
        },
        Err(e) => AppConfig::error(&e.to_string(), cfg_path),
    }
}

/// Saves the application config to a settings file using confy. The file format is TOML.
/// # Arguments
///
/// * `app_handle` - The tauri application handle
/// * `config` - the application configuration value.
///
/// # Returns
/// `true` if the config was successfully saved; `false` otherwise.
pub async fn set_app_config(cfg_path: &str, mut config: AppConfig) -> bool {
    // The error fields describe a load result; never persist them.
    config.error = false;
    config.error_message = String::new();

    match serde_json::to_string(&config) {
        Ok(v) => fs::write(cfg_path, v).await.is_ok(),
        Err(_) => false,
    }
}

/// Gets the application config path.
///
/// # Arguments
///
/// * `app_handle` - The tauri application handle
///
/// # Returns
/// The application config path
pub async fn get_config_path(app_handle: &tauri::AppHandle) -> String {
    let binding = match app_handle.path().app_config_dir() {
        Ok(mut v) => {
            if !v.exists() {
                // A failure surfaces later when the config file is read or written.
                let _ = fs::create_dir_all(&v).await;
            }
            v.push("config.json");
            v
        }
        Err(_) => {
            return "".to_string();
        }
    };

    let app_data_dir = match binding.to_str() {
        Some(v) => v,
        None => {
            return "".to_string();
        }
    };

    app_data_dir.to_string()
}

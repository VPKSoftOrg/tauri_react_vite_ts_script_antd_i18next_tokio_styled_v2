//! Restarts the application after the updater has installed a new version.
//!
//! On Windows the updater plugin starts the installer and exits the application right away, so the
//! frontend cannot relaunch it, and the installer's own restart doesn't bring it back. Instead,
//! [`schedule_after_update`] starts a copy of the application executable from the temporary
//! directory in a watcher mode ([`run_watcher_if_requested`], handled in `main.rs` before Tauri
//! starts). The watcher waits for the application to exit and for the installer to replace the
//! executable, then starts the new version. The copy has a different file name, so the installer,
//! which closes every running instance of the application, leaves it alone.

/// The command line switch that starts the watcher mode instead of the application.
#[cfg(any(windows, test))]
const WATCHER_SWITCH: &str = "--relaunch-after-update";

/// The suffix of the watcher copy's file name (after the executable's name) in the temporary directory.
#[cfg(windows)]
const WATCHER_FILE_SUFFIX: &str = "update_relauncher";

/// How long the watcher waits for the application to exit and for the installer to finish.
#[cfg(windows)]
const WATCHER_TIMEOUT: std::time::Duration = std::time::Duration::from_secs(10 * 60);

/// What the watcher waits for: the application's process id, the executable's modification time
/// (nanoseconds since the Unix epoch) before the update, and the executable to start.
#[cfg(any(windows, test))]
#[derive(Debug, PartialEq, Eq)]
struct WatcherArgs {
    app_pid: u32,
    modified: u128,
    exe: std::path::PathBuf,
}

/// Reads the watcher arguments from a command line (with the program name first); `None` unless
/// it asks for the watcher mode. `Some(None)` means it does, but the arguments are invalid.
#[cfg(any(windows, test))]
fn parse_watcher_args(args: &[std::ffi::OsString]) -> Option<Option<WatcherArgs>> {
    if args.get(1).is_none_or(|switch| switch != WATCHER_SWITCH) {
        return None;
    }
    if args.len() != 5 {
        return Some(None);
    }
    let app_pid = args[2].to_str().and_then(|s| s.parse::<u32>().ok());
    let modified = args[3].to_str().and_then(|s| s.parse::<u128>().ok());
    Some(match (app_pid, modified) {
        (Some(app_pid), Some(modified)) => Some(WatcherArgs {
            app_pid,
            modified,
            exe: std::path::PathBuf::from(&args[4]),
        }),
        _ => None,
    })
}

/// Starts a watcher that launches the application again once the update has been installed.
///
/// Call this right before installing the update. If the installation does not happen, the watcher
/// gives up when the application keeps running or the executable is not replaced in time.
#[cfg(windows)]
pub fn schedule_after_update() -> Result<(), String> {
    use std::os::windows::process::CommandExt;
    use std::process::{Command, Stdio};

    /// Keep the watcher out of the application's process group.
    const CREATE_NEW_PROCESS_GROUP: u32 = 0x0000_0200;

    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let modified = modified_nanos(&exe).ok_or("Cannot read the application executable")?;

    // A watcher of an earlier attempt may still be running and lock its copy, so fall back to a
    // name with the process id.
    let stem = exe
        .file_stem()
        .map(|stem| stem.to_string_lossy().to_string())
        .unwrap_or_default();
    let temp = std::env::temp_dir();
    let watcher = [
        temp.join(format!("{stem}_{WATCHER_FILE_SUFFIX}.exe")),
        temp.join(format!(
            "{stem}_{WATCHER_FILE_SUFFIX}_{}.exe",
            std::process::id()
        )),
    ]
    .into_iter()
    .find(|path| std::fs::copy(&exe, path).is_ok())
    .ok_or("Cannot copy the application executable to the temporary directory")?;

    Command::new(watcher)
        .arg(WATCHER_SWITCH)
        .arg(std::process::id().to_string())
        .arg(modified.to_string())
        .arg(&exe)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .creation_flags(CREATE_NEW_PROCESS_GROUP)
        .spawn()
        .map(|_| ())
        .map_err(|e| e.to_string())
}

/// On other platforms the frontend relaunches the application itself after the installation.
#[cfg(not(windows))]
pub fn schedule_after_update() -> Result<(), String> {
    Ok(())
}

/// Runs the watcher if the command line asks for it.
///
/// # Returns
/// `true` if this process was a watcher and must exit instead of starting the application.
#[cfg(windows)]
pub fn run_watcher_if_requested() -> bool {
    let args: Vec<std::ffi::OsString> = std::env::args_os().collect();
    match parse_watcher_args(&args) {
        None => false,
        Some(watcher) => {
            if let Some(watcher) = watcher {
                watch(&watcher);
            }
            true
        }
    }
}

/// The watcher mode exists on Windows only.
#[cfg(not(windows))]
pub fn run_watcher_if_requested() -> bool {
    false
}

/// Waits for the application to exit and the installer to replace its executable, then starts it.
#[cfg(windows)]
fn watch(args: &WatcherArgs) {
    use std::thread::sleep;
    use std::time::{Duration, Instant};

    let deadline = Instant::now() + WATCHER_TIMEOUT;
    let poll = Duration::from_millis(500);

    // The application exits as soon as the installer has started.
    while running_processes().iter().any(|p| p.pid == args.app_pid) {
        if Instant::now() > deadline {
            return;
        }
        sleep(poll);
    }

    // The installer has replaced the executable once its modification time changes.
    while modified_nanos(&args.exe).is_none_or(|current| current == args.modified) {
        if Instant::now() > deadline {
            return;
        }
        sleep(poll);
    }

    // Let the installer finish writing the rest of the files.
    sleep(Duration::from_secs(3));

    let exe_name = args
        .exe
        .file_name()
        .map(|name| name.to_string_lossy().to_string())
        .unwrap_or_default();
    let already_running = running_processes()
        .iter()
        .any(|p| p.exe_name.eq_ignore_ascii_case(&exe_name));
    if !already_running {
        let _ = std::process::Command::new(&args.exe).spawn();
    }
}

/// A running process.
#[cfg(windows)]
struct ProcessInfo {
    pid: u32,
    /// The executable's file name.
    exe_name: String,
}

/// Lists the running processes with a ToolHelp snapshot, which needs no access to the processes.
#[cfg(windows)]
fn running_processes() -> Vec<ProcessInfo> {
    use windows_sys::Win32::Foundation::{CloseHandle, INVALID_HANDLE_VALUE};
    use windows_sys::Win32::System::Diagnostics::ToolHelp::{
        CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W,
        TH32CS_SNAPPROCESS,
    };

    let mut result = Vec::new();
    // SAFETY: the snapshot handle is checked before use and closed once; the entry is a plain C
    // struct with its size set as the API requires.
    unsafe {
        let snapshot = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
        if snapshot == INVALID_HANDLE_VALUE {
            return result;
        }
        let mut entry: PROCESSENTRY32W = std::mem::zeroed();
        entry.dwSize = std::mem::size_of::<PROCESSENTRY32W>() as u32;
        if Process32FirstW(snapshot, &mut entry) != 0 {
            loop {
                let length = entry
                    .szExeFile
                    .iter()
                    .position(|c| *c == 0)
                    .unwrap_or(entry.szExeFile.len());
                result.push(ProcessInfo {
                    pid: entry.th32ProcessID,
                    exe_name: String::from_utf16_lossy(&entry.szExeFile[..length]),
                });
                if Process32NextW(snapshot, &mut entry) == 0 {
                    break;
                }
            }
        }
        CloseHandle(snapshot);
    }
    result
}

/// The modification time of `path` in nanoseconds since the Unix epoch.
#[cfg(windows)]
fn modified_nanos(path: &std::path::Path) -> Option<u128> {
    std::fs::metadata(path)
        .and_then(|m| m.modified())
        .ok()
        .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
        .map(|d| d.as_nanos())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::ffi::OsString;

    fn args(values: &[&str]) -> Vec<OsString> {
        values.iter().map(OsString::from).collect()
    }

    #[test]
    fn normal_launches_are_not_watchers() {
        assert_eq!(parse_watcher_args(&args(&["tauri_template.exe"])), None);
        assert_eq!(
            parse_watcher_args(&args(&["tauri_template.exe", "C:\\data\\file.bin"])),
            None
        );
    }

    #[test]
    fn watcher_arguments_are_read() {
        assert_eq!(
            parse_watcher_args(&args(&[
                "relauncher.exe",
                WATCHER_SWITCH,
                "1234",
                "1700000000000000000",
                "C:\\Program Files\\TauriTemplate\\tauri_template.exe"
            ])),
            Some(Some(WatcherArgs {
                app_pid: 1234,
                modified: 1_700_000_000_000_000_000,
                exe: "C:\\Program Files\\TauriTemplate\\tauri_template.exe".into(),
            }))
        );
    }

    #[test]
    fn invalid_watcher_arguments_still_stop_the_app_from_starting() {
        assert_eq!(
            parse_watcher_args(&args(&["relauncher.exe", WATCHER_SWITCH])),
            Some(None)
        );
        assert_eq!(
            parse_watcher_args(&args(&[
                "relauncher.exe",
                WATCHER_SWITCH,
                "x",
                "1",
                "a.exe"
            ])),
            Some(None)
        );
    }
}

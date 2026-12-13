// Tauri sidecar lifecycle.
//
// Tauri spawns the Go server as a sidecar, reads its ephemeral port off
// a stdout handshake, waits for GET /api/health, points the "main" webview at
// the served origin, exposes a thin native bridge (invoke('native_ping')), and
// reaps the child on window close, app exit, and panic.

use std::io::{Read, Write};
use std::net::TcpStream;
use std::sync::Mutex;
use std::time::Duration;

use tauri::{Manager, RunEvent, WindowEvent};
use tauri_plugin_shell::process::{CommandChild, CommandEvent};
use tauri_plugin_shell::ShellExt;
use url::Url;

/// Shared handle to the running sidecar. The child is stashed so we can call
/// `.kill()` on it deterministically (dropping it does NOT kill the process —
/// see research §6). `port` is filled in once the handshake arrives so the
/// native bridge can report it back to the served page.
#[derive(Default)]
struct Sidecar {
    child: Mutex<Option<CommandChild>>,
    port: Mutex<Option<u16>>,
}

#[derive(serde::Serialize)]
struct NativeInfo {
    version: String,
    platform: String,
    sidecar_port: Option<u16>,
}

/// The thin native bridge the served SPA calls to prove the served origin can
/// still reach Rust.
#[tauri::command]
fn native_ping(state: tauri::State<Sidecar>) -> NativeInfo {
    NativeInfo {
        version: env!("CARGO_PKG_VERSION").to_string(),
        platform: std::env::consts::OS.to_string(),
        sidecar_port: *state.port.lock().unwrap(),
    }
}

/// Parse the server's first stdout line: `{"port":<n>,"ready":true}`.
fn parse_handshake(line: &str) -> Option<u16> {
    let v: serde_json::Value = serde_json::from_str(line.trim()).ok()?;
    if v.get("ready")?.as_bool()? {
        return v.get("port")?.as_u64().map(|p| p as u16);
    }
    None
}

/// Blocking readiness probe: GET /api/health until it answers 200, ~5s budget.
/// The Go server only prints its handshake after `net.Listen` succeeds, so this
/// almost always passes on the first try — but we honour the ticket's explicit
/// "wait on /api/health before loadURL" contract.
fn wait_for_health(port: u16) -> bool {
    let addr = format!("127.0.0.1:{port}");
    let req = format!("GET /api/health HTTP/1.0\r\nHost: {addr}\r\nConnection: close\r\n\r\n");
    for _ in 0..50 {
        if let Ok(mut stream) = TcpStream::connect(&addr) {
            let _ = stream.set_read_timeout(Some(Duration::from_millis(500)));
            if stream.write_all(req.as_bytes()).is_ok() {
                let mut buf = String::new();
                let _ = stream.read_to_string(&mut buf);
                if buf.starts_with("HTTP/1.0 200") || buf.starts_with("HTTP/1.1 200") {
                    return true;
                }
            }
        }
        std::thread::sleep(Duration::from_millis(100));
    }
    false
}

fn kill_sidecar(app: &tauri::AppHandle) {
    if let Some(child) = app.state::<Sidecar>().child.lock().unwrap().take() {
        let _ = child.kill();
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_opener::init())
        .manage(Sidecar::default())
        .invoke_handler(tauri::generate_handler![native_ping])
        .setup(|app| {
            // In a debug build (`tauri dev`) the webview loads the Vite dev origin
            // (devUrl) for HMR and reaches PocketBase through Vite's /api proxy —
            // the shared local dev loop `pnpm dev` starts (wayfinder #10). The
            // bundled sidecar is a RELEASE concern: spawning it here would navigate
            // the webview off the hot-reloading dev origin onto the stale embedded
            // build. A runtime `cfg!` guard (not `#[cfg]`) keeps both branches
            // compiled, so the sidecar helpers never go dead-code in a dev build.
            if cfg!(debug_assertions) {
                eprintln!(
                    "[tauri] dev build — webview uses the Vite dev origin; \
                     sidecar not spawned (PocketBase runs via `pnpm dev`)"
                );
                return Ok(());
            }

            let handle = app.handle().clone();

            // Spawn the sidecar and stash the child for deterministic reaping.
            let (mut rx, child) = app.shell().sidecar("server")?.spawn()?;
            app.state::<Sidecar>().child.lock().unwrap().replace(child);

            // Read the sidecar's events. The first stdout line is the handshake;
            // on it we probe health and navigate the webview to the served origin.
            tauri::async_runtime::spawn(async move {
                let mut navigated = false;
                while let Some(event) = rx.recv().await {
                    match event {
                        CommandEvent::Stdout(bytes) => {
                            let line = String::from_utf8_lossy(&bytes).into_owned();
                            if !navigated {
                                if let Some(port) = parse_handshake(&line) {
                                    navigated = true;
                                    handle.state::<Sidecar>().port.lock().unwrap().replace(port);
                                    ready_and_navigate(handle.clone(), port);
                                }
                            }
                        }
                        CommandEvent::Stderr(bytes) => {
                            eprint!("[sidecar] {}", String::from_utf8_lossy(&bytes));
                        }
                        CommandEvent::Terminated(payload) => {
                            eprintln!(
                                "[tauri] sidecar terminated: code={:?} signal={:?}",
                                payload.code, payload.signal
                            );
                            break;
                        }
                        CommandEvent::Error(err) => {
                            eprintln!("[tauri] sidecar error: {err}");
                            break;
                        }
                        _ => {}
                    }
                }
            });

            // Reap the child even on an unexpected panic (research §6).
            let panic_handle = app.handle().clone();
            let default_hook = std::panic::take_hook();
            std::panic::set_hook(Box::new(move |info| {
                kill_sidecar(&panic_handle);
                default_hook(info);
            }));

            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { .. } = event {
                kill_sidecar(window.app_handle());
            }
        })
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|app, event| {
            // A quit that bypasses window close still reaps the child.
            if let RunEvent::ExitRequested { .. } = event {
                kill_sidecar(app);
            }
        });
}

/// Health-probe on a background thread, then navigate the main webview on the
/// main thread (GTK/WebKit webview ops must run there).
fn ready_and_navigate(handle: tauri::AppHandle, port: u16) {
    std::thread::spawn(move || {
        if !wait_for_health(port) {
            eprintln!("[tauri] sidecar health never became ready on port {port}");
            return;
        }
        let url = match Url::parse(&format!("http://127.0.0.1:{port}/")) {
            Ok(u) => u,
            Err(e) => {
                eprintln!("[tauri] bad url: {e}");
                return;
            }
        };
        let nav_handle = handle.clone();
        let _ = handle.run_on_main_thread(move || {
            if let Some(window) = nav_handle.get_webview_window("main") {
                if let Err(e) = window.navigate(url) {
                    eprintln!("[tauri] navigate failed: {e}");
                }
            }
        });
    });
}

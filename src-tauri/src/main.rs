#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::{Arc, Mutex};
use tauri::{Manager, State};
use tauri_plugin_dialog::init as dialog_init;

struct AppState {
  sidecar: SidecarRegistry,
  sidecar_child: Mutex<Option<std::process::Child>>,
  http_client: reqwest::Client,
}

/// The sidecar's lifecycle.
///
/// `handle` is the running sidecar, if there is one. `start_lock` is held
/// for the whole start sequence: the webview can ask for the sidecar twice
/// (React runs effects twice in development), and two concurrent starts
/// would spawn two sidecars. The loser of the port bind dies, but its
/// token is the one a caller may keep — and then every request that
/// caller makes is refused.
struct SidecarRegistry {
  handle: Mutex<Option<SidecarHandle>>,
  start_lock: Arc<tokio::sync::Mutex<()>>,
}

impl SidecarRegistry {
  fn new() -> Self {
    Self {
      handle: Mutex::new(None),
      start_lock: Arc::new(tokio::sync::Mutex::new(())),
    }
  }

  /// The running sidecar, if there is one.
  fn current(&self) -> Option<SidecarHandle> {
    self.handle.lock().unwrap().clone()
  }

  /// The running sidecar, starting one if there is none.
  ///
  /// Concurrent callers share a single start: the second one waits and then
  /// gets the same handle — and therefore the same token — as the first.
  async fn get_or_start<F, Fut>(&self, start: F) -> Result<StartSidecar, String>
  where
    F: FnOnce() -> Fut,
    Fut: std::future::Future<Output = Result<SidecarHandle, String>>,
  {
    let _guard = self.start_lock.lock().await;
    let existing = self.current();
    if let Some(existing) = existing {
      return Ok(StartSidecar {
        port: existing.port,
        token: existing.token,
      });
    }
    let handle = start().await?;
    *self.handle.lock().unwrap() = Some(handle.clone());
    Ok(StartSidecar {
      port: handle.port,
      token: handle.token,
    })
  }

  /// Forget the handle: the sidecar is going away.
  fn clear(&self) {
    *self.handle.lock().unwrap() = None;
  }
}

#[derive(Clone)]
struct SidecarHandle {
  port: u16,
  /// Read the corpus and chat. This one is handed to the webview, so it
  /// must not be able to reach the file system.
  token: String,
  /// Index files. Never leaves this process.
  index_token: String,
}

impl Default for AppState {
  fn default() -> Self {
    Self {
      sidecar: SidecarRegistry::new(),
      sidecar_child: Mutex::new(None),
      http_client: reqwest::Client::builder()
        .pool_max_idle_per_host(10)
        .tcp_keepalive(std::time::Duration::from_secs(60))
        .connect_timeout(std::time::Duration::from_secs(5))
        .timeout(std::time::Duration::from_secs(120))
        .build()
        .unwrap_or_default(),
    }
  }
}

#[derive(Debug, Serialize, Deserialize)]
struct StartSidecar {
  port: u16,
  token: String,
}

#[derive(Debug, Serialize, Deserialize)]
struct IndexRequest {
  workspace_id: String,
  paths: Vec<String>,
}

#[derive(Debug, Serialize)]
struct DeleteWorkspaceRequest {
  workspace_id: String,
}

#[derive(Debug, Serialize, Deserialize)]
struct IndexResponse {
  status: String,
  indexed: usize,
}

/// What the index command hands back to the UI: what was indexed and the
/// exact manifest it was indexed from.
#[derive(Debug, Serialize, Deserialize)]
struct IndexResult {
  status: String,
  indexed: usize,
  files: Vec<ManifestFile>,
  skipped: usize,
  truncated: bool,
}

/// One file of the reviewed manifest.
#[derive(Debug, Clone, Serialize, Deserialize)]
struct ManifestFile {
  path: String,
  name: String,
  size: u64,
}

/// The reviewed manifest: exactly the files the sidecar will be asked to
/// index, plus the number of entries that were skipped and why.
#[derive(Debug, Clone, Serialize, Deserialize)]
struct Manifest {
  files: Vec<ManifestFile>,
  skipped: usize,
  truncated: bool,
}

#[derive(Debug, Serialize, Deserialize)]
struct ChatRequest {
  workspace_id: String,
  message: String,
}

#[derive(Debug, Serialize, Deserialize)]
struct ChatResponse {
  answer: String,
  citations: Vec<Citation>,
}

#[derive(Debug, Serialize, Deserialize)]
struct Citation {
  source: String,
  snippet: String,
}

const SIDECAR_PORT: u16 = 8000;
const LOG_DIR: &str = ".pasta/logs";

// --- Manifest rules -------------------------------------------------------
// The host resolves the folder the user picked into an explicit list of
// files. The sidecar then indexes exactly that list; it never walks a
// tree of its own accord. The rules below mirror the sidecar's own
// per-file checks (app/core/indexer.py) — defence in depth, one rule
// enforced twice.

/// Extensions the sidecar can actually read.
const INDEXABLE_EXTENSIONS: &[&str] = &[
  "txt", "md", "py", "ts", "tsx", "js", "jsx", "json", "html", "css", "log", "yaml", "yml", "toml", "ini",
  "csv", "tsv", "pdf", "docx", "doc",
];

/// Directories that hold build output, caches or credentials.
const EXCLUDED_DIR_NAMES: &[&str] = &[
  "node_modules",
  ".git",
  ".venv",
  "venv",
  "dist",
  "build",
  "target",
  "__pycache__",
  ".next",
  ".cache",
  ".idea",
  ".vscode",
  ".turbo",
  "coverage",
  ".pytest_cache",
  ".mypy_cache",
  ".ruff_cache",
  ".ssh",
  ".gnupg",
  ".aws",
  ".kube",
  ".docker",
  ".azure",
  ".gcloud",
  ".config",
  ".password-store",
  "keyrings",
];

/// Well-known secret files that are not themselves hidden.
const SECRET_FILE_NAMES: &[&str] = &[
  "credentials",
  "hosts.yml",
  "known_hosts",
  "id_rsa",
  "id_ed25519",
  ".netrc",
  ".npmrc",
  ".pypirc",
  ".git-credentials",
  "secrets.json",
  "application_default_credentials.json",
  "service-account.json",
  "keystore.jks",
  "truststore.jks",
  "credentials.json",
];

/// Extensions that only ever carry key material.
const SECRET_FILE_EXTENSIONS: &[&str] = &[
  "pem", "key", "p12", "pfx", "crt", "cer", "der", "jks", "keystore", "kdbx", "ppk", "asc", "gpg", "env",
];

const MAX_FILE_BYTES: u64 = 5 * 1024 * 1024;
const MAX_MANIFEST_FILES: usize = 500;
const MAX_MANIFEST_BYTES: u64 = 100 * 1024 * 1024;
const MAX_WALK_DEPTH: usize = 24;

fn get_sidecar_port() -> u16 {
  std::env::var("PASTA_SIDECAR_PORT")
    .ok()
    .and_then(|p| p.parse::<u16>().ok())
    .unwrap_or(SIDECAR_PORT)
}

/// 256-bit OS-entropy token passed to the sidecar as PASTA_SIDECAR_TOKEN.
/// Local clients must echo it back as the X-Pasta-Token header, which
/// blocks other local processes and DNS-rebinding pages from driving the
/// indexing/chat endpoints.
fn generate_token() -> String {
  let mut buf = [0u8; 32];
  getrandom::fill(&mut buf).expect("OS entropy unavailable");
  buf.iter().map(|b| format!("{:02x}", b)).collect()
}

fn extension_of(path: &Path) -> String {
  path
    .extension()
    .and_then(|ext| ext.to_str())
    .unwrap_or("")
    .to_ascii_lowercase()
}

fn is_excluded_name(name: &str) -> bool {
  name.starts_with('.') || EXCLUDED_DIR_NAMES.contains(&name)
}

/// True when every component of the path is safe and the file itself is a
/// type the sidecar can read.
fn is_indexable_file(path: &Path) -> bool {
  for component in path.components() {
    if let std::path::Component::Normal(name) = component {
      if is_excluded_name(&name.to_string_lossy().as_ref()) {
        return false;
      }
    }
  }
  let file_name = path
    .file_name()
    .map(|name| name.to_string_lossy().to_string())
    .unwrap_or_default();
  if SECRET_FILE_NAMES.contains(&file_name.as_str()) {
    return false;
  }
  let extension = extension_of(path);
  if SECRET_FILE_EXTENSIONS.contains(&extension.as_str()) {
    return false;
  }
  INDEXABLE_EXTENSIONS.contains(&extension.as_str())
}

fn walk_dir(
  dir: &Path,
  files: &mut Vec<(PathBuf, u64)>,
  skipped: &mut usize,
  truncated: &mut bool,
  depth: usize,
  total_bytes: &mut u64,
) {
  if depth > MAX_WALK_DEPTH {
    return;
  }
  if files.len() >= MAX_MANIFEST_FILES || *total_bytes >= MAX_MANIFEST_BYTES {
    *truncated = true;
    return;
  }
  let Ok(entries) = std::fs::read_dir(dir) else {
    return;
  };
  let mut children: Vec<PathBuf> = entries
    .filter_map(|entry| entry.ok())
    .map(|entry| entry.path())
    .collect();
  children.sort();
  for child in children {
    if files.len() >= MAX_MANIFEST_FILES || *total_bytes >= MAX_MANIFEST_BYTES {
      *truncated = true;
      return;
    }
    let Ok(meta) = std::fs::symlink_metadata(&child) else {
      *skipped += 1;
      continue;
    };
    if meta.file_type().is_symlink() {
      // Never follow a link: it could point anywhere, including a
      // credential store outside the folder the user picked.
      *skipped += 1;
      continue;
    }
    if meta.is_dir() {
      let name = child
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_default();
      if is_excluded_name(&name) {
        *skipped += 1;
        continue;
      }
      walk_dir(&child, files, skipped, truncated, depth + 1, total_bytes);
    } else if meta.is_file() {
      if meta.len() > MAX_FILE_BYTES || !is_indexable_file(&child) {
        *skipped += 1;
        continue;
      }
      if *total_bytes + meta.len() > MAX_MANIFEST_BYTES {
        *truncated = true;
        return;
      }
      *total_bytes += meta.len();
      files.push((child, meta.len()));
    }
  }
}

/// Resolve the picked paths into the manifest of files to index.
fn resolve_manifest(paths: &[String]) -> Manifest {
  let mut files: Vec<(PathBuf, u64)> = Vec::new();
  let mut skipped = 0usize;
  let mut truncated = false;
  let mut total_bytes = 0u64;

  for raw in paths {
    let path = PathBuf::from(raw);
    let Ok(meta) = std::fs::symlink_metadata(&path) else {
      skipped += 1;
      continue;
    };
    if meta.file_type().is_symlink() {
      skipped += 1;
      continue;
    }
    if meta.is_dir() {
      walk_dir(&path, &mut files, &mut skipped, &mut truncated, 0, &mut total_bytes);
    } else if meta.is_file() {
      if meta.len() > MAX_FILE_BYTES || !is_indexable_file(&path) {
        skipped += 1;
      } else if files.len() >= MAX_MANIFEST_FILES || total_bytes + meta.len() > MAX_MANIFEST_BYTES {
        truncated = true;
        break;
      } else {
        total_bytes += meta.len();
        files.push((path, meta.len()));
      }
    }
  }

  files.sort();
  files.dedup_by(|a, b| a.0 == b.0);

  Manifest {
    files: files
      .into_iter()
      .map(|(path, size)| ManifestFile {
        name: path
          .file_name()
          .map(|n| n.to_string_lossy().to_string())
          .unwrap_or_default(),
        path: path.to_string_lossy().to_string(),
        size,
      })
      .collect(),
    skipped,
    truncated,
  }
}

fn sidecar_binary() -> Option<PathBuf> {
  let exe_name = if cfg!(windows) { "pasta-sidecar.exe" } else { "pasta-sidecar" };
  let exe = std::env::current_exe().ok()?;
  let mut dir = exe.parent()?.to_path_buf();
  for _ in 0..6 {
    let candidates = [
      dir.join("resources").join("sidecar").join("runtime").join("pasta-sidecar").join(exe_name),
      dir.join("Resources").join("sidecar").join("runtime").join("pasta-sidecar").join(exe_name),
      dir.join("sidecar").join("runtime").join("pasta-sidecar").join(exe_name),
    ];
    for candidate in &candidates {
      if candidate.is_file() {
        return Some(candidate.clone());
      }
    }
    if !dir.pop() {
      break;
    }
  }
  None
}

fn sidecar_script() -> Option<PathBuf> {
  if let Ok(exe) = std::env::current_exe() {
    let mut dir = exe.parent()?.to_path_buf();
    for _ in 0..6 {
      // Dev: sidecar/ next to the repo's src-tauri dir; Prod: bundled resources/sidecar/
      let candidates = [
        dir.join("sidecar").join("run.py"),
        dir.join("resources").join("sidecar").join("run.py"),
        dir.join("Resources").join("sidecar").join("run.py"),
      ];
      for candidate in &candidates {
        if candidate.exists() {
          return Some(candidate.clone());
        }
      }
      if !dir.pop() {
        break;
      }
    }
  }
  None
}

fn venv_python() -> Option<PathBuf> {
  if let Some(script) = sidecar_script() {
    let venv = script.parent()?.join(".venv").join("Scripts").join("python.exe");
    if venv.exists() {
      if let Ok(status) = Command::new(&venv).arg("-c").arg("import uvicorn").status() {
        if status.success() {
          return Some(venv);
        }
      }
    }
    let venv = script.parent()?.join(".venv").join("bin").join("python");
    if venv.exists() {
      if let Ok(status) = Command::new(&venv).arg("-c").arg("import uvicorn").status() {
        if status.success() {
          return Some(venv);
        }
      }
    }
  }
  Some(PathBuf::from("python"))
}

fn log_file() -> std::io::Result<PathBuf> {
  let home = std::env::var("HOME")
    .or_else(|_| std::env::var("USERPROFILE"))
    .map_err(|_| std::io::Error::new(std::io::ErrorKind::NotFound, "home dir not found"))?;
  let dir = Path::new(&home).join(LOG_DIR);
  std::fs::create_dir_all(&dir)?;
  Ok(dir.join("sidecar.log"))
}

#[tauri::command]
async fn start_sidecar(state: State<'_, AppState>) -> Result<StartSidecar, String> {
  let port = get_sidecar_port();
  let state_ref = state.inner();
  // One start at a time: a second caller waits for the first and then gets
  // the same handle, so two sidecars can never race for the port.
  state_ref
    .sidecar
    .get_or_start(|| async move { spawn_sidecar(state_ref, port).await })
    .await
}

/// Spawn the sidecar process and wait until it serves our token.
async fn spawn_sidecar(state: &AppState, port: u16) -> Result<SidecarHandle, String> {
  let token = generate_token();
  // Two capabilities, two tokens: the webview gets the read/chat token,
  // the index token never leaves this process.
  let index_token = generate_token();
  let (mut process, model_dir) = if let Some(binary) = sidecar_binary() {
    let parent = binary.parent().map(Path::to_path_buf);
    (Command::new(binary), parent.map(|path| path.join("models").join("all-MiniLM-L6-v2")))
  } else {
    let script = sidecar_script().ok_or_else(|| {
      "Could not locate the bundled sidecar or development sidecar/run.py".to_string()
    })?;
    let python = venv_python().ok_or_else(|| "Could not locate python executable".to_string())?;
    let mut command = Command::new(python);
    command.arg(script);
    (command, None)
  };

  // Pipe sidecar stdout/stderr to a log file so failures are diagnosable.
  let log_path = log_file().map_err(|e| format!("Could not create log dir: {}", e))?;
  let log_file = std::fs::OpenOptions::new()
    .create(true)
    .append(true)
    .open(&log_path)
    .map_err(|e| format!("Could not open log file: {}", e))?;

  process
    .env("PASTA_SIDECAR_PORT", port.to_string())
    .env("PASTA_SIDECAR_TOKEN", &token)
    .env("PASTA_SIDECAR_INDEX_TOKEN", &index_token);
  if let Some(model_path) = model_dir.filter(|path| path.is_dir()) {
    process.env("PASTA_EMBEDDING_MODEL_PATH", model_path);
  }
  let child = process
    .stdout(Stdio::from(log_file.try_clone().map_err(|e| e.to_string())?))
    .stderr(log_file)
    .spawn()
    .map_err(|e| format!("Failed to spawn sidecar: {}", e))?;

  // Keep a reference so we can terminate the sidecar when the app exits.
  {
    let mut guard = state.sidecar_child.lock().unwrap();
    *guard = Some(child);
  }

  // Wait for it to serve. The probe carries the token, so a sidecar left
  // over from an earlier run cannot answer for this one.
  let client = &state.http_client;
  let mut healthy = false;
  let mut died = false;
  for _ in 0..40 {
    tokio::time::sleep(std::time::Duration::from_millis(250)).await;
    {
      let mut guard = state.sidecar_child.lock().unwrap();
      if let Some(child) = guard.as_mut() {
        if matches!(child.try_wait(), Ok(Some(_))) {
          died = true;
        }
      }
    }
    if died {
      break;
    }
    match client
      .get(format!("http://localhost:{}/health/ready", port))
      .header("X-Pasta-Token", token.as_str())
      .send()
      .await
    {
      Ok(resp) if resp.status().is_success() => {
        healthy = true;
        break;
      }
      _ => {}
    }
  }

  if !healthy {
    let mut guard = state.sidecar_child.lock().unwrap();
    if let Some(mut child) = guard.take() {
      let _ = child.kill();
      drop(guard);
      let _ = child.wait();
    }
    if died {
      return Err(
        "Sidecar exited during startup — one may already be running. \
         See ~/.pasta/logs/sidecar.log"
          .to_string(),
      );
    }
    return Err("Sidecar did not become healthy. See ~/.pasta/logs/sidecar.log".to_string());
  }

  Ok(SidecarHandle {
    port,
    token: token.clone(),
    index_token,
  })
}

/// The files that would be indexed for the given paths, resolved by the
/// host. The UI shows this list before anything is read, so the user
/// approves the exact manifest the sidecar will receive.
#[tauri::command]
fn preview_manifest(paths: Vec<String>) -> Result<Manifest, String> {
  Ok(resolve_manifest(&paths))
}

#[tauri::command]
async fn index_workspace(state: State<'_, AppState>, payload: IndexRequest) -> Result<IndexResult, String> {
  // `payload` is the command's only argument, so the webview sends the request
  // under that name: invoke("index_workspace", { payload: req }). Passing the
  // fields flat is rejected by the host with "missing required key payload".
  let handle = state
    .inner()
    .sidecar
    .current()
    .ok_or_else(|| "Sidecar is not running. Call start_sidecar first.".to_string())?;
  // The host resolves the manifest; the sidecar never walks a tree itself.
  let manifest = resolve_manifest(&payload.paths);
  let request = IndexRequest {
    workspace_id: payload.workspace_id,
    paths: manifest.files.iter().map(|file| file.path.clone()).collect(),
  };
  let res = state
    .inner()
    .http_client
    .post(format!("http://localhost:{}/index", handle.port))
    .header("X-Pasta-Token", handle.index_token.as_str())
    .timeout(std::time::Duration::from_secs(600))
    .json(&request)
    .send()
    .await
    .map_err(|e| format!("Sidecar request failed: {}", e))?;
  let status = res.status();
  let body = res.text().await.map_err(|e| e.to_string())?;
  if !status.is_success() {
    // Surface the sidecar's own error instead of a JSON parse failure.
    let snippet: String = body.chars().take(300).collect();
    return Err(format!("Sidecar returned {}: {}", status, snippet));
  }
  let json: IndexResponse =
    serde_json::from_str(&body).map_err(|e| format!("Malformed sidecar response: {}", e))?;
  Ok(IndexResult {
    status: json.status,
    indexed: json.indexed,
    files: manifest.files,
    skipped: manifest.skipped,
    truncated: manifest.truncated,
  })
}

#[tauri::command]
async fn chat(state: State<'_, AppState>, payload: ChatRequest) -> Result<ChatResponse, String> {
  let handle = state
    .inner()
    .sidecar
    .current()
    .ok_or_else(|| "Sidecar is not running. Call start_sidecar first.".to_string())?;
  let res = state
    .inner()
    .http_client
    .post(format!("http://localhost:{}/chat", handle.port))
    .header("X-Pasta-Token", handle.token.as_str())
    .json(&payload)
    .send()
    .await
    .map_err(|e| format!("Sidecar request failed: {}", e))?;
  let status = res.status();
  let body = res.text().await.map_err(|e| e.to_string())?;
  if !status.is_success() {
    let snippet: String = body.chars().take(300).collect();
    return Err(format!("Sidecar returned {}: {}", status, snippet));
  }
  let json: ChatResponse =
    serde_json::from_str(&body).map_err(|e| format!("Malformed sidecar response: {}", e))?;
  Ok(json)
}

#[tauri::command]
async fn delete_workspace(state: State<'_, AppState>, workspace_id: String) -> Result<(), String> {
  let port = get_sidecar_port();
  let state_ref = state.inner();
  state_ref
    .sidecar
    .get_or_start(|| async move { spawn_sidecar(state_ref, port).await })
    .await?;
  let handle = state_ref
    .sidecar
    .current()
    .ok_or_else(|| "Sidecar is not running after startup.".to_string())?;
  let response = state
    .inner()
    .http_client
    .post(format!("http://localhost:{}/workspace/delete", handle.port))
    .header("X-Pasta-Token", handle.index_token.as_str())
    .json(&DeleteWorkspaceRequest { workspace_id })
    .send()
    .await
    .map_err(|e| format!("Workspace cleanup request failed: {}", e))?;
  if !response.status().is_success() {
    return Err(format!("Workspace cleanup failed: {}", response.status()));
  }
  Ok(())
}

#[tauri::command]
async fn stop_sidecar(state: State<'_, AppState>) -> Result<(), String> {
  let mut guard = state.inner().sidecar_child.lock().unwrap();
  if let Some(mut child) = guard.take() {
    let _ = child.kill();
    drop(guard);
    let _ = child.wait();
  }
  state.inner().sidecar.clear();
  Ok(())
}

fn main() {
  tauri::Builder::default()
    .plugin(dialog_init())
    .manage(AppState::default())
    .invoke_handler(tauri::generate_handler![
      start_sidecar,
      preview_manifest,
      index_workspace,
      chat,
      delete_workspace,
      stop_sidecar
    ])
    .setup(|app| {
      let window = app.get_webview_window("main").expect("main window not found");
      let app_handle = app.handle().clone();
      window.on_window_event(move |event| {
        if matches!(event, tauri::WindowEvent::CloseRequested { .. }) {
          // Best-effort: kill the sidecar when the window closes.
          let state = app_handle.state::<AppState>();
          let mut guard = state.sidecar_child.lock().unwrap();
          if let Some(mut child) = guard.take() {
            let _ = child.kill();
            drop(guard);
            let _ = child.wait();
          }
          state.sidecar.clear();
        }
      });
      Ok(())
    })
    .run(tauri::generate_context!())
    .expect("error while running tauri application");
}

#[cfg(test)]
mod tests {
  use super::*;

  fn temp_dir(name: &str) -> PathBuf {
    let mut dir = std::env::temp_dir();
    dir.push(format!("pasta-manifest-test-{}-{}", std::process::id(), name));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).expect("temp dir");
    dir
  }

  #[test]
  fn hidden_and_secret_paths_are_not_indexable() {
    assert!(!is_indexable_file(Path::new("/home/u/.aws/credentials")));
    assert!(!is_indexable_file(Path::new("/home/u/.config/gh/hosts.yml")));
    assert!(!is_indexable_file(Path::new("/home/u/project/.env")));
    assert!(!is_indexable_file(Path::new("/home/u/project/server.pem")));
    assert!(!is_indexable_file(Path::new("/home/u/project/id_rsa")));
    assert!(!is_indexable_file(Path::new(
      "/home/u/project/node_modules/pkg/index.js"
    )));
    assert!(!is_indexable_file(Path::new("/home/u/project/blob.bin")));
    assert!(is_indexable_file(Path::new("/home/u/project/notes.md")));
    assert!(is_indexable_file(Path::new("/home/u/project/report.pdf")));
  }

  #[test]
  fn resolve_manifest_selects_readable_files_only() {
    let dir = temp_dir("resolve");
    std::fs::write(dir.join("notes.md"), "hello").unwrap();
    std::fs::write(dir.join("data.csv"), "a,b").unwrap();
    std::fs::write(dir.join(".env"), "SECRET=1").unwrap();
    std::fs::write(dir.join("id_rsa"), "key").unwrap();
    std::fs::create_dir_all(dir.join(".ssh")).unwrap();
    std::fs::write(dir.join(".ssh/known_hosts"), "host").unwrap();
    std::fs::create_dir_all(dir.join("sub")).unwrap();
    std::fs::write(dir.join("sub/deep.txt"), "deep").unwrap();

    let manifest = resolve_manifest(&[dir.to_string_lossy().to_string()]);
    let names: Vec<&str> = manifest.files.iter().map(|file| file.name.as_str()).collect();

    assert!(names.contains(&"notes.md"));
    assert!(names.contains(&"data.csv"));
    assert!(names.contains(&"deep.txt"));
    assert!(!names.contains(&".env"));
    assert!(!names.contains(&"id_rsa"));
    assert!(!names.contains(&"known_hosts"));
    assert!(manifest.skipped >= 3, "skipped: {}", manifest.skipped);
  }

  #[test]
  fn manifest_is_bounded_and_reports_truncation() {
    let dir = temp_dir("truncated");
    for i in 0..=MAX_MANIFEST_FILES {
      std::fs::write(dir.join(format!("file-{i:04}.txt")), "x").unwrap();
    }

    let manifest = resolve_manifest(&[dir.to_string_lossy().to_string()]);
    assert_eq!(manifest.files.len(), MAX_MANIFEST_FILES);
    assert!(manifest.truncated);
  }

  #[test]
  fn missing_paths_are_skipped_not_fatal() {
    let manifest = resolve_manifest(&["/definitely/not/here".to_string()]);
    assert!(manifest.files.is_empty());
    assert_eq!(manifest.skipped, 1);
  }

  /// Two starts at once must not spawn two sidecars.
  ///
  /// React runs effects twice in development, so the webview asks for the
  /// sidecar twice. When both starts raced, the sidecar that lost the port
  /// bind died but its token was the one the webview kept — and every
  /// request it then made was refused.
  #[tokio::test]
  async fn two_concurrent_starts_spawn_one_sidecar() {
    use std::sync::atomic::{AtomicUsize, Ordering};

    let registry = SidecarRegistry::new();
    let starts = Arc::new(AtomicUsize::new(0));

    let make = |starts: Arc<AtomicUsize>| {
      move || {
        let starts = Arc::clone(&starts);
        async move {
          starts.fetch_add(1, Ordering::SeqCst);
          // A real spawn takes a moment; the race needs that window.
          tokio::time::sleep(std::time::Duration::from_millis(50)).await;
          Ok(SidecarHandle {
            port: 8000,
            token: "chat-token".to_string(),
            index_token: "index-token".to_string(),
          })
        }
      }
    };

    let (first, second) = tokio::join!(
      registry.get_or_start(make(Arc::clone(&starts))),
      registry.get_or_start(make(Arc::clone(&starts))),
    );

    assert_eq!(starts.load(Ordering::SeqCst), 1, "the sidecar was spawned twice");
    let first = first.expect("first start failed");
    let second = second.expect("second start failed");
    assert_eq!(first.token, second.token, "the two callers got different tokens");
    assert_eq!(registry.current().map(|h| h.token), Some(first.token));
  }

  /// A start that fails must not leave a half-started sidecar behind.
  #[tokio::test]
  async fn a_failed_start_leaves_no_handle() {
    let registry = SidecarRegistry::new();
    let result = registry
      .get_or_start(|| async { Err("no python".to_string()) })
      .await;
    assert!(result.is_err());
    assert!(registry.current().is_none());
  }
}

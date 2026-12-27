mod ai;
use reqwest::{header, Client, Url};
use rusqlite::{params, Connection, OptionalExtension};
use serde_json::{json, Value};
use std::{sync::Mutex, time::Duration};
use tauri::{Manager, State};

struct Store(Mutex<Connection>, Client);
type Result<T> = std::result::Result<T, String>;

fn local_error<T>(_: T) -> String {
    "Không thể đọc hoặc ghi SQLite trên thiết bị.".into()
}

#[tauri::command]
fn load_snapshot(store: State<'_, Store>) -> Result<Option<String>> {
    store
        .0
        .lock()
        .map_err(local_error)?
        .query_row("SELECT body FROM snapshot WHERE id=1", [], |r| r.get(0))
        .optional()
        .map_err(local_error)
}

#[tauri::command]
fn save_snapshot(
    store: State<'_, Store>,
    body: Option<String>,
    previous: Option<String>,
) -> Result<()> {
    let mut db = store.0.lock().map_err(local_error)?;
    let tx = db.transaction().map_err(local_error)?;
    let old: Option<String> = tx
        .query_row("SELECT body FROM snapshot WHERE id=1", [], |r| r.get(0))
        .optional()
        .map_err(local_error)?;
    if previous != old {
        return Err("Dữ liệu đã đổi. Hãy mở lại ứng dụng.".into());
    }
    if let Some(value) = body {
        tx.execute("INSERT OR REPLACE INTO snapshot VALUES(1,?1)", [value])
            .map_err(local_error)?;
    } else {
        tx.execute_batch("DELETE FROM snapshot; DELETE FROM session;")
            .map_err(local_error)?;
    }
    tx.commit().map_err(local_error)
}

fn endpoint(origin: &str, route: &str) -> Result<Url> {
    let url = Url::parse(origin).map_err(|_| "Địa chỉ không hợp lệ")?;
    if url.scheme() != "https"
        || url.origin().ascii_serialization() != origin
        || !matches!(
            route,
            "state" | "login" | "register" | "logout" | "assistant"
        )
    {
        return Err("Chỉ dùng tên miền HTTPS và API WorkoutSmart.".into());
    }
    url.join(&format!("/api/account/{route}"))
        .map_err(local_error)
}

#[tauri::command]
async fn account_request(
    store: State<'_, Store>,
    origin: String,
    route: String,
    body: Option<Value>,
) -> Result<Value> {
    let url = endpoint(&origin, &route)?;
    let mut request = if let Some(data) = body {
        store
            .1
            .post(url)
            .header("X-Workout-Request", "1")
            .json(&data)
    } else {
        store.1.get(url)
    };
    let cookie: Option<String> = store
        .0
        .lock()
        .map_err(local_error)?
        .query_row(
            "SELECT cookie FROM session WHERE origin=?1",
            [&origin],
            |r| r.get(0),
        )
        .optional()
        .map_err(local_error)?;
    if let Some(token) = cookie {
        request = request.header(header::COOKIE, token);
    }
    let mut response = request
        .send()
        .await
        .map_err(|_| "Không thể kết nối máy chủ HTTPS.")?;
    let status = response.status();
    let cookie = response
        .headers()
        .get(header::SET_COOKIE)
        .and_then(|v| v.to_str().ok())
        .and_then(|s| s.split(';').next())
        .map(str::to_owned);
    let mut bytes = Vec::new();
    while let Some(chunk) = response.chunk().await.map_err(|_| "Mất kết nối")? {
        if bytes.len() + chunk.len() > 10 * 1024 * 1024 {
            return Err("Phản hồi quá lớn".into());
        }
        bytes.extend_from_slice(&chunk);
    }
    let data: Value =
        serde_json::from_slice(&bytes).map_err(|_| "Máy chủ không trả về JSON WorkoutSmart.")?;
    if status.is_success() && matches!(route.as_str(), "login" | "register") {
        let token = cookie
            .filter(|s| {
                s.strip_prefix("workout_session=")
                    .is_some_and(|v| v.len() == 64 && v.bytes().all(|b| b.is_ascii_hexdigit()))
            })
            .ok_or("Thiếu phiên đăng nhập")?;
        store
            .0
            .lock()
            .map_err(local_error)?
            .execute(
                "INSERT OR REPLACE INTO session VALUES(1,?1,?2)",
                params![origin, token],
            )
            .map_err(local_error)?;
    }
    if status.is_success() && route == "logout" {
        store
            .0
            .lock()
            .map_err(local_error)?
            .execute("DELETE FROM session", [])
            .map_err(local_error)?;
    }
    Ok(json!({"status":status.as_u16(),"data":data}))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default().setup(|app| {
        let dir = app.path().app_data_dir()?;
        std::fs::create_dir_all(&dir)?;
        let db = Connection::open(dir.join("sync.sqlite"))?;
        db.execute_batch("PRAGMA secure_delete=ON;
            CREATE TABLE IF NOT EXISTS snapshot(id INTEGER PRIMARY KEY CHECK(id=1),body TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS session(id INTEGER PRIMARY KEY CHECK(id=1),origin TEXT NOT NULL,cookie TEXT NOT NULL);")?;
        let client = Client::builder().https_only(true).redirect(reqwest::redirect::Policy::none())
            .timeout(Duration::from_secs(25)).build()?;
        app.manage(Store(Mutex::new(db),client));
        Ok(())
    }).invoke_handler(tauri::generate_handler![load_snapshot,save_snapshot,account_request,ai::ask_provider])
        .run(tauri::generate_context!()).expect("WorkoutSmart Sync");
}

#[test]
fn limits_endpoints() {
    assert!(endpoint("https://fit.example.org", "state").is_ok());
    for origin in ["http://host", "https://host/path", "https://a@host"] {
        assert!(endpoint(origin, "login").is_err());
    }
    assert!(endpoint("https://host", "../other").is_err());
}

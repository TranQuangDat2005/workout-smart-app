mod ai;
use reqwest::{header, Client, Url};
use rusqlite::{params, Connection, OptionalExtension};
use serde_json::{json, Value};
use std::{sync::Mutex, time::Duration};
use tauri::{Manager, State};

struct Store(Mutex<Connection>, Client, std::sync::OnceLock<String>);
type Result<T> = std::result::Result<T, String>;

fn local_error<T>(_: T) -> String {
    "Không thể đọc hoặc ghi SQLite trên thiết bị.".into()
}

// Only the operator can set the service. Never take a destination from login input.
const DISCOVERY: &str = "https://raw.githubusercontent.com/TranQuangDat2005/workout-smart-app/refs/heads/main/deploy/workoutsmart-client.json";
const UNAVAILABLE: &str = "Dịch vụ WorkoutSmart chưa sẵn sàng. Vui lòng thử lại sau.";

fn service_url(value: &str) -> Result<String> {
    let origin = value.trim().trim_end_matches('/');
    endpoint(origin, "state")?;
    Ok(origin.to_owned())
}

#[tauri::command]
async fn service_origin(store: State<'_, Store>) -> Result<String> {
    if let Some(origin) = store.2.get() {
        return Ok(origin.clone());
    }
    let configured = option_env!("WORKOUTSMART_API_ORIGIN").unwrap_or("").trim();
    let origin = if configured.is_empty() {
        // Public deployment metadata only. No user credentials or account data.
        let mut res = store
            .1
            .get(DISCOVERY)
            .send()
            .await
            .map_err(|_| UNAVAILABLE)?
            .error_for_status()
            .map_err(|_| UNAVAILABLE)?;
        let mut bytes = Vec::new();
        while let Some(part) = res.chunk().await.map_err(|_| UNAVAILABLE)? {
            if bytes.len() + part.len() > 2048 {
                return Err(UNAVAILABLE.into());
            }
            bytes.extend_from_slice(&part);
        }
        let config: Value = serde_json::from_slice(&bytes).map_err(|_| UNAVAILABLE)?;
        service_url(config["apiOrigin"].as_str().ok_or(UNAVAILABLE)?).map_err(|_| UNAVAILABLE)?
    } else {
        service_url(configured).map_err(|_| UNAVAILABLE)?
    };
    Ok(store.2.get_or_init(|| origin).clone())
}

fn endpoint(origin: &str, route: &str) -> Result<Url> {
    let url = Url::parse(origin).map_err(|_| "Địa chỉ không hợp lệ")?;
    if url.scheme() != "https"
        || url.origin().ascii_serialization() != origin
        || !matches!(
            route,
            "state"
                | "login"
                | "register"
                | "logout"
                | "assistant"
                | "ai-status"
                | "billing"
                | "admin"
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
    route: String,
    body: Option<Value>,
) -> Result<Value> {
    let origin = store.2.get().ok_or(UNAVAILABLE)?.clone();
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
            CREATE TABLE IF NOT EXISTS session(id INTEGER PRIMARY KEY CHECK(id=1),origin TEXT NOT NULL,cookie TEXT NOT NULL);")?;
        let client = Client::builder().https_only(true).redirect(reqwest::redirect::Policy::none())
            .timeout(Duration::from_secs(25)).build()?;
        app.manage(Store(Mutex::new(db),client,Default::default()));
        Ok(())
    }).invoke_handler(tauri::generate_handler![service_origin,account_request,ai::ask_provider])
        .run(tauri::generate_context!()).expect("WorkoutSmart");
}

#[test]
fn limits_endpoints() {
    assert!(endpoint("https://fit.example.org", "state").is_ok());
    assert_eq!(
        service_url("https://fit.example.org/").unwrap(),
        "https://fit.example.org"
    );
    for route in ["ai-status", "admin", "billing"] {
        assert!(endpoint("https://fit.example.org", route).is_ok());
    }
    for origin in [
        "",
        "http://host",
        "https://host/path",
        "https://a@host",
        "https://host?query",
        "https://host#fragment",
    ] {
        assert!(endpoint(origin, "login").is_err());
    }
    assert!(endpoint("https://host", "../other").is_err());
}

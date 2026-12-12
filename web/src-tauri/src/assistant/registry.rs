use crate::{CommandError, Database};
use reqwest::Url;
use secrecy::{ExposeSecret, SecretString};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use std::net::IpAddr;
#[cfg(test)]
use std::{collections::HashMap, sync::Mutex};
use uuid::Uuid;

const SERVICE: &str = "com.workoutsmart.desktop";
const LEGACY_OPENAI_ID: &str = "00000000-0000-0000-0000-000000000001";
const LEGACY_OPENAI_ACCOUNT: &str = "assistant/provider/openai";
const FORBIDDEN_HEADERS: &[&str] = &[
    "authorization",
    "proxy-authorization",
    "x-api-key",
    "api-key",
    "cookie",
    "set-cookie",
    "host",
];

pub(crate) trait ProviderSecretStore: Send + Sync {
    fn set(&self, provider_id: &str, value: SecretString) -> Result<(), CommandError>;
    fn get(&self, provider_id: &str) -> Result<Option<SecretString>, CommandError>;
    fn delete(&self, provider_id: &str) -> Result<(), CommandError>;
}

pub(crate) struct KeyringProviderSecretStore;

impl KeyringProviderSecretStore {
    fn entry(provider_id: &str) -> Result<keyring::Entry, CommandError> {
        keyring::Entry::new(SERVICE, &format!("assistant/provider/{provider_id}")).map_err(|_| {
            CommandError::typed(
                "credential_store_unavailable",
                "Không thể mở kho bí mật hệ điều hành",
            )
        })
    }

    fn legacy_entry() -> Result<keyring::Entry, CommandError> {
        keyring::Entry::new(SERVICE, LEGACY_OPENAI_ACCOUNT).map_err(|_| {
            CommandError::typed(
                "credential_store_unavailable",
                "Không thể mở kho bí mật hệ điều hành",
            )
        })
    }
}

impl ProviderSecretStore for KeyringProviderSecretStore {
    fn set(&self, provider_id: &str, value: SecretString) -> Result<(), CommandError> {
        validate_uuid(provider_id)?;
        Self::entry(provider_id)?
            .set_password(value.expose_secret())
            .map_err(|_| {
                CommandError::typed("credential_store_unavailable", "Không thể lưu khóa API")
            })
    }

    fn get(&self, provider_id: &str) -> Result<Option<SecretString>, CommandError> {
        validate_uuid(provider_id)?;
        match Self::entry(provider_id)?.get_password() {
            Ok(value) => Ok(Some(SecretString::from(value))),
            Err(keyring::Error::NoEntry) if provider_id == LEGACY_OPENAI_ID => {
                match Self::legacy_entry()?.get_password() {
                    Ok(value) => Ok(Some(SecretString::from(value))),
                    Err(keyring::Error::NoEntry) => Ok(None),
                    Err(_) => Err(credential_read_error()),
                }
            }
            Err(keyring::Error::NoEntry) => Ok(None),
            Err(_) => Err(credential_read_error()),
        }
    }

    fn delete(&self, provider_id: &str) -> Result<(), CommandError> {
        validate_uuid(provider_id)?;
        delete_entry(Self::entry(provider_id)?)?;
        if provider_id == LEGACY_OPENAI_ID {
            delete_entry(Self::legacy_entry()?)?;
        }
        Ok(())
    }
}

fn delete_entry(entry: keyring::Entry) -> Result<(), CommandError> {
    match entry.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(_) => Err(CommandError::typed(
            "credential_store_unavailable",
            "Không thể xóa khóa API",
        )),
    }
}

fn credential_read_error() -> CommandError {
    CommandError::typed(
        "credential_store_unavailable",
        "Không thể đọc trạng thái khóa API",
    )
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ModelSummary {
    pub(crate) model_id: String,
    pub(crate) display_name: String,
    pub(crate) context_window: Option<i64>,
    pub(crate) max_output_tokens: Option<i64>,
    pub(crate) supports_tools: bool,
    pub(crate) supports_streaming: bool,
    pub(crate) is_default: bool,
    pub(crate) source: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ProviderSummary {
    pub(crate) id: String,
    pub(crate) kind: String,
    pub(crate) name: String,
    pub(crate) base_url: String,
    pub(crate) enabled: bool,
    pub(crate) is_default: bool,
    pub(crate) credential_required: bool,
    pub(crate) configured: bool,
    pub(crate) custom_headers: Map<String, Value>,
    pub(crate) models: Vec<ModelSummary>,
    pub(crate) selected_model_id: Option<String>,
    pub(crate) last_success_at_utc: Option<String>,
    pub(crate) last_error_code: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct SaveProviderInput {
    pub(crate) id: Option<String>,
    pub(crate) kind: String,
    pub(crate) name: String,
    pub(crate) base_url: String,
    pub(crate) enabled: bool,
    pub(crate) is_default: bool,
    pub(crate) credential_required: bool,
    #[serde(default)]
    pub(crate) custom_headers: Map<String, Value>,
    pub(crate) model_id: String,
    pub(crate) model_display_name: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ProviderCredentialInput {
    pub(crate) provider_id: String,
    pub(crate) api_key: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ProviderDeleteInput {
    pub(crate) provider_id: String,
    pub(crate) confirmation: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct SelectModelInput {
    pub(crate) provider_id: String,
    pub(crate) model_id: String,
}

pub(crate) fn list(
    db: &Database,
    secrets: &dyn ProviderSecretStore,
) -> Result<Vec<ProviderSummary>, CommandError> {
    let connection = db.0.lock().map_err(|_| CommandError::database())?;
    let mut statement = connection
        .prepare("SELECT id,kind,name,base_url,enabled,is_default,credential_required,custom_headers_json,last_success_at_utc,last_error_code FROM llm_providers ORDER BY is_default DESC,name COLLATE NOCASE")
        .map_err(|_| CommandError::database())?;
    let rows = statement
        .query_map([], |row| {
            Ok((
                row.get::<_, String>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, String>(2)?,
                row.get::<_, String>(3)?,
                row.get::<_, bool>(4)?,
                row.get::<_, bool>(5)?,
                row.get::<_, bool>(6)?,
                row.get::<_, String>(7)?,
                row.get::<_, Option<String>>(8)?,
                row.get::<_, Option<String>>(9)?,
            ))
        })
        .map_err(|_| CommandError::database())?;
    let mut output = Vec::new();
    for row in rows {
        let (
            id,
            kind,
            name,
            base_url,
            enabled,
            is_default,
            credential_required,
            headers,
            last_success,
            last_error,
        ) = row.map_err(|_| CommandError::database())?;
        let models = models_for(&connection, &id)?;
        let selected_model_id = models
            .iter()
            .find(|model| model.is_default)
            .map(|model| model.model_id.clone());
        let configured = !credential_required || secrets.get(&id)?.is_some();
        output.push(ProviderSummary {
            id,
            kind,
            name,
            base_url,
            enabled,
            is_default,
            credential_required,
            configured,
            custom_headers: serde_json::from_str(&headers).unwrap_or_default(),
            models,
            selected_model_id,
            last_success_at_utc: last_success,
            last_error_code: last_error,
        });
    }
    Ok(output)
}

fn models_for(
    connection: &rusqlite::Connection,
    provider_id: &str,
) -> Result<Vec<ModelSummary>, CommandError> {
    let mut statement = connection.prepare("SELECT model_id,display_name,context_window,max_output_tokens,supports_tools,supports_streaming,is_default,source FROM llm_models WHERE provider_id=?1 ORDER BY is_default DESC,display_name COLLATE NOCASE").map_err(|_| CommandError::database())?;
    let models = statement
        .query_map([provider_id], |row| {
            Ok(ModelSummary {
                model_id: row.get(0)?,
                display_name: row.get(1)?,
                context_window: row.get(2)?,
                max_output_tokens: row.get(3)?,
                supports_tools: row.get(4)?,
                supports_streaming: row.get(5)?,
                is_default: row.get(6)?,
                source: row.get(7)?,
            })
        })
        .map_err(|_| CommandError::database())?
        .collect::<rusqlite::Result<Vec<_>>>()
        .map_err(|_| CommandError::database())?;
    Ok(models)
}

pub(crate) fn save(
    db: &Database,
    secrets: &dyn ProviderSecretStore,
    input: SaveProviderInput,
) -> Result<ProviderSummary, CommandError> {
    validate_kind(&input.kind)?;
    let name = bounded(&input.name, 1, 80, "Tên provider")?;
    let model_id = bounded(&input.model_id, 1, 200, "Model ID")?;
    let display_name = bounded(
        input.model_display_name.as_deref().unwrap_or(&model_id),
        1,
        200,
        "Tên model",
    )?;
    let base_url = validate_base_url(&input.kind, &input.base_url)?;
    validate_headers(&input.custom_headers)?;
    let id = input.id.unwrap_or_else(|| Uuid::new_v4().to_string());
    validate_uuid(&id)?;
    let headers = serde_json::to_string(&input.custom_headers)
        .map_err(|_| CommandError::validation("Headers không hợp lệ"))?;
    let mut connection = db.0.lock().map_err(|_| CommandError::database())?;
    let transaction = connection
        .transaction()
        .map_err(|_| CommandError::database())?;
    if input.is_default {
        transaction
            .execute("UPDATE llm_providers SET is_default=0", [])
            .map_err(|_| CommandError::database())?;
    }
    transaction.execute(
        "INSERT INTO llm_providers(id,kind,name,base_url,enabled,is_default,credential_required,custom_headers_json) VALUES(?1,?2,?3,?4,?5,?6,?7,?8) ON CONFLICT(id) DO UPDATE SET kind=excluded.kind,name=excluded.name,base_url=excluded.base_url,enabled=excluded.enabled,is_default=excluded.is_default,credential_required=excluded.credential_required,custom_headers_json=excluded.custom_headers_json,updated_at_utc=CURRENT_TIMESTAMP",
        rusqlite::params![id, input.kind, name, base_url, input.enabled, input.is_default, input.credential_required, headers],
    ).map_err(|_| CommandError::database())?;
    transaction
        .execute(
            "UPDATE llm_models SET is_default=0 WHERE provider_id=?1",
            [&id],
        )
        .map_err(|_| CommandError::database())?;
    transaction.execute(
        "INSERT INTO llm_models(provider_id,model_id,display_name,is_default,source) VALUES(?1,?2,?3,1,'custom') ON CONFLICT(provider_id,model_id) DO UPDATE SET display_name=excluded.display_name,is_default=1",
        rusqlite::params![id, model_id, display_name],
    ).map_err(|_| CommandError::database())?;
    transaction.commit().map_err(|_| CommandError::database())?;
    drop(connection);
    list(db, secrets)?
        .into_iter()
        .find(|item| item.id == id)
        .ok_or_else(CommandError::database)
}

pub(crate) fn set_credential(
    db: &Database,
    secrets: &dyn ProviderSecretStore,
    input: ProviderCredentialInput,
) -> Result<ProviderSummary, CommandError> {
    validate_uuid(&input.provider_id)?;
    ensure_provider(db, &input.provider_id)?;
    let key = bounded(&input.api_key, 8, 8192, "Khóa API")?;
    secrets.set(&input.provider_id, SecretString::from(key))?;
    provider_by_id(db, secrets, &input.provider_id)
}

pub(crate) fn delete_credential(
    db: &Database,
    secrets: &dyn ProviderSecretStore,
    input: ProviderDeleteInput,
) -> Result<(), CommandError> {
    confirm_delete(&input)?;
    ensure_provider(db, &input.provider_id)?;
    secrets.delete(&input.provider_id)
}

pub(crate) fn delete_provider(
    db: &Database,
    secrets: &dyn ProviderSecretStore,
    input: ProviderDeleteInput,
) -> Result<(), CommandError> {
    confirm_delete(&input)?;
    ensure_provider(db, &input.provider_id)?;
    secrets.delete(&input.provider_id)?;
    let mut connection = db.0.lock().map_err(|_| CommandError::database())?;
    let transaction = connection
        .transaction()
        .map_err(|_| CommandError::database())?;
    let was_default: bool = transaction
        .query_row(
            "SELECT is_default FROM llm_providers WHERE id=?1",
            [&input.provider_id],
            |row| row.get(0),
        )
        .map_err(|_| CommandError::database())?;
    transaction
        .execute(
            "DELETE FROM llm_providers WHERE id=?1",
            [&input.provider_id],
        )
        .map_err(|_| CommandError::database())?;
    if was_default {
        transaction.execute("UPDATE llm_providers SET is_default=1 WHERE id=(SELECT id FROM llm_providers WHERE enabled=1 ORDER BY created_at_utc LIMIT 1)", []).map_err(|_| CommandError::database())?;
    }
    transaction.commit().map_err(|_| CommandError::database())
}

pub(crate) fn select_model(
    db: &Database,
    secrets: &dyn ProviderSecretStore,
    input: SelectModelInput,
) -> Result<ProviderSummary, CommandError> {
    validate_uuid(&input.provider_id)?;
    bounded(&input.model_id, 1, 200, "Model ID")?;
    let mut connection = db.0.lock().map_err(|_| CommandError::database())?;
    let transaction = connection
        .transaction()
        .map_err(|_| CommandError::database())?;
    let exists: bool = transaction
        .query_row(
            "SELECT EXISTS(SELECT 1 FROM llm_models WHERE provider_id=?1 AND model_id=?2)",
            rusqlite::params![input.provider_id, input.model_id],
            |row| row.get(0),
        )
        .map_err(|_| CommandError::database())?;
    if !exists {
        return Err(CommandError::typed(
            "model_not_found",
            "Model không tồn tại trong provider",
        ));
    }
    transaction
        .execute(
            "UPDATE llm_models SET is_default=0 WHERE provider_id=?1",
            [&input.provider_id],
        )
        .map_err(|_| CommandError::database())?;
    transaction
        .execute(
            "UPDATE llm_models SET is_default=1 WHERE provider_id=?1 AND model_id=?2",
            rusqlite::params![input.provider_id, input.model_id],
        )
        .map_err(|_| CommandError::database())?;
    transaction
        .execute("UPDATE llm_providers SET is_default=0", [])
        .map_err(|_| CommandError::database())?;
    transaction
        .execute(
            "UPDATE llm_providers SET is_default=1,updated_at_utc=CURRENT_TIMESTAMP WHERE id=?1",
            [&input.provider_id],
        )
        .map_err(|_| CommandError::database())?;
    transaction.commit().map_err(|_| CommandError::database())?;
    drop(connection);
    provider_by_id(db, secrets, &input.provider_id)
}

pub(crate) fn save_discovered_models(
    db: &Database,
    provider_id: &str,
    models: &[(String, String)],
) -> Result<(), CommandError> {
    validate_uuid(provider_id)?;
    if models.len() > 200 {
        return Err(CommandError::validation("Model catalog vượt giới hạn"));
    }
    let mut connection = db.0.lock().map_err(|_| CommandError::database())?;
    let transaction = connection
        .transaction()
        .map_err(|_| CommandError::database())?;
    for (model_id, display_name) in models {
        let model_id = bounded(model_id, 1, 200, "Model ID")?;
        let display_name = bounded(display_name, 1, 200, "Tên model")?;
        transaction.execute("INSERT INTO llm_models(provider_id,model_id,display_name,is_default,source) VALUES(?1,?2,?3,0,'discovered') ON CONFLICT(provider_id,model_id) DO UPDATE SET display_name=excluded.display_name,source=CASE WHEN llm_models.source='custom' THEN 'custom' ELSE 'discovered' END",rusqlite::params![provider_id,model_id,display_name]).map_err(|_|CommandError::database())?;
    }
    transaction.commit().map_err(|_| CommandError::database())
}

pub(crate) fn provider_by_id(
    db: &Database,
    secrets: &dyn ProviderSecretStore,
    id: &str,
) -> Result<ProviderSummary, CommandError> {
    list(db, secrets)?
        .into_iter()
        .find(|provider| provider.id == id)
        .ok_or_else(|| CommandError::typed("provider_config_invalid", "Provider không tồn tại"))
}

fn ensure_provider(db: &Database, id: &str) -> Result<(), CommandError> {
    validate_uuid(id)?;
    let connection = db.0.lock().map_err(|_| CommandError::database())?;
    let exists: bool = connection
        .query_row(
            "SELECT EXISTS(SELECT 1 FROM llm_providers WHERE id=?1)",
            [id],
            |row| row.get(0),
        )
        .map_err(|_| CommandError::database())?;
    if exists {
        Ok(())
    } else {
        Err(CommandError::typed(
            "provider_config_invalid",
            "Provider không tồn tại",
        ))
    }
}

fn confirm_delete(input: &ProviderDeleteInput) -> Result<(), CommandError> {
    validate_uuid(&input.provider_id)?;
    if input.confirmation != "DELETE" {
        return Err(CommandError::validation("Cần xác nhận DELETE"));
    }
    Ok(())
}

fn validate_uuid(value: &str) -> Result<(), CommandError> {
    Uuid::parse_str(value)
        .map(|_| ())
        .map_err(|_| CommandError::validation("Provider ID không hợp lệ"))
}

fn validate_kind(value: &str) -> Result<(), CommandError> {
    if [
        "openai",
        "anthropic",
        "gemini",
        "openrouter",
        "ollama",
        "openai_compatible",
    ]
    .contains(&value)
    {
        Ok(())
    } else {
        Err(CommandError::validation("Provider kind không được hỗ trợ"))
    }
}

fn bounded(value: &str, min: usize, max: usize, label: &str) -> Result<String, CommandError> {
    let value = value.trim();
    let length = value.chars().count();
    if length < min || length > max || value.chars().any(char::is_control) {
        return Err(CommandError::validation(format!("{label} không hợp lệ")));
    }
    Ok(value.to_owned())
}

fn validate_base_url(kind: &str, input: &str) -> Result<String, CommandError> {
    let value = bounded(input, 1, 2048, "Base URL")?;
    let url = Url::parse(&value).map_err(|_| CommandError::validation("Base URL không hợp lệ"))?;
    if url.username() != ""
        || url.password().is_some()
        || url.query().is_some()
        || url.fragment().is_some()
    {
        return Err(CommandError::validation(
            "Base URL không được chứa user-info, query hoặc fragment",
        ));
    }
    let host = url
        .host_str()
        .ok_or_else(|| CommandError::validation("Base URL thiếu host"))?;
    let ip_host = host.trim_start_matches('[').trim_end_matches(']');
    let loopback = host.eq_ignore_ascii_case("localhost")
        || ip_host
            .parse::<IpAddr>()
            .map(|ip| ip.is_loopback())
            .unwrap_or(false);
    let local_kind = matches!(kind, "ollama" | "openai_compatible");
    if loopback && !local_kind {
        return Err(CommandError::validation(
            "Loopback chỉ được phép cho local provider",
        ));
    }
    if url.scheme() != "https" && !(url.scheme() == "http" && loopback && local_kind) {
        return Err(CommandError::validation(
            "Remote provider bắt buộc HTTPS; HTTP chỉ cho loopback local",
        ));
    }
    if let Ok(ip) = ip_host.parse::<IpAddr>() {
        let blocked =
            !ip.is_loopback() && (ip.is_unspecified() || ip.is_multicast() || is_private(ip));
        if blocked {
            return Err(CommandError::validation(
                "Địa chỉ mạng nội bộ không được phép cho remote provider",
            ));
        }
    }
    Ok(value.trim_end_matches('/').to_owned())
}

fn is_private(ip: IpAddr) -> bool {
    match ip {
        IpAddr::V4(value) => value.is_private() || value.is_link_local(),
        IpAddr::V6(value) => value.is_unique_local() || value.is_unicast_link_local(),
    }
}

fn validate_headers(headers: &Map<String, Value>) -> Result<(), CommandError> {
    if headers.len() > 16 {
        return Err(CommandError::validation("Quá nhiều custom headers"));
    }
    for (name, value) in headers {
        let lower = name.to_ascii_lowercase();
        let valid_name = !name.is_empty()
            && name.len() <= 64
            && name
                .bytes()
                .all(|byte| byte.is_ascii_alphanumeric() || byte == b'-');
        let valid_value = value
            .as_str()
            .map(|text| text.len() <= 1024 && !text.chars().any(char::is_control))
            .unwrap_or(false);
        if !valid_name || !valid_value || FORBIDDEN_HEADERS.contains(&lower.as_str()) {
            return Err(CommandError::validation(
                "Custom header không hợp lệ hoặc chứa secret header",
            ));
        }
    }
    Ok(())
}

#[cfg(test)]
pub(crate) struct MemoryProviderSecretStore {
    values: Mutex<HashMap<String, SecretString>>,
}

#[cfg(test)]
impl MemoryProviderSecretStore {
    pub(crate) fn new() -> Self {
        Self {
            values: Mutex::new(HashMap::new()),
        }
    }
}

#[cfg(test)]
impl ProviderSecretStore for MemoryProviderSecretStore {
    fn set(&self, id: &str, value: SecretString) -> Result<(), CommandError> {
        self.values
            .lock()
            .map_err(|_| CommandError::database())?
            .insert(id.to_owned(), value);
        Ok(())
    }
    fn get(&self, id: &str) -> Result<Option<SecretString>, CommandError> {
        Ok(self
            .values
            .lock()
            .map_err(|_| CommandError::database())?
            .get(id)
            .map(|value| SecretString::from(value.expose_secret().to_owned())))
    }
    fn delete(&self, id: &str) -> Result<(), CommandError> {
        self.values
            .lock()
            .map_err(|_| CommandError::database())?
            .remove(id);
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::migrations;
    use rusqlite::Connection;

    fn database() -> Database {
        let mut connection = Connection::open_in_memory().unwrap();
        migrations::run(&mut connection).unwrap();
        Database(Mutex::new(connection), "test.db".into())
    }

    #[test]
    fn validates_remote_and_loopback_urls_and_secret_headers() {
        assert!(validate_base_url("openai", "https://api.openai.com/v1").is_ok());
        assert!(validate_base_url("ollama", "http://127.0.0.1:11434/v1").is_ok());
        assert!(validate_base_url("openai", "http://127.0.0.1:11434").is_err());
        assert!(validate_base_url("openai_compatible", "http://192.168.1.2/v1").is_err());
        assert!(validate_base_url("openai", "https://user:pass@example.com/v1").is_err());
        let mut headers = Map::new();
        headers.insert("Authorization".into(), Value::String("secret".into()));
        assert!(validate_headers(&headers).is_err());
    }

    #[test]
    fn saves_lists_selects_and_deletes_without_persisting_secret() {
        let db = database();
        let secrets = MemoryProviderSecretStore::new();
        let saved = save(
            &db,
            &secrets,
            SaveProviderInput {
                id: None,
                kind: "anthropic".into(),
                name: "Claude".into(),
                base_url: "https://api.anthropic.com/v1".into(),
                enabled: true,
                is_default: true,
                credential_required: true,
                custom_headers: Map::new(),
                model_id: "claude-test".into(),
                model_display_name: None,
            },
        )
        .unwrap();
        assert_eq!(saved.kind, "anthropic");
        assert!(!saved.configured);
        let configured = set_credential(
            &db,
            &secrets,
            ProviderCredentialInput {
                provider_id: saved.id.clone(),
                api_key: "secret-marker-value".into(),
            },
        )
        .unwrap();
        assert!(configured.configured);
        let database_text = {
            let connection = db.0.lock().unwrap();
            let mut statement = connection
                .prepare("SELECT name||base_url||custom_headers_json FROM llm_providers")
                .unwrap();
            statement
                .query_map([], |row| row.get::<_, String>(0))
                .unwrap()
                .collect::<rusqlite::Result<Vec<_>>>()
                .unwrap()
                .join("")
        };
        assert!(!database_text.contains("secret-marker-value"));
        delete_provider(
            &db,
            &secrets,
            ProviderDeleteInput {
                provider_id: saved.id,
                confirmation: "DELETE".into(),
            },
        )
        .unwrap();
        assert_eq!(list(&db, &secrets).unwrap().len(), 1);
    }

    fn save_input(kind: &str, name: &str, default: bool) -> SaveProviderInput {
        let preset = match kind {
            "ollama" => ("http://127.0.0.1:11434/v1", false),
            "anthropic" => ("https://api.anthropic.com/v1", true),
            _ => ("https://example.com/v1", true),
        };
        SaveProviderInput {
            id: None,
            kind: kind.into(),
            name: name.into(),
            base_url: preset.0.into(),
            enabled: true,
            is_default: default,
            credential_required: preset.1,
            custom_headers: Map::new(),
            model_id: "model-one".into(),
            model_display_name: Some("Model One".into()),
        }
    }

    #[test]
    fn selects_discovered_model_and_falls_back_when_default_is_deleted() {
        let db = database();
        let secrets = MemoryProviderSecretStore::new();
        let first = save(&db, &secrets, save_input("anthropic", "First", true)).unwrap();
        let second = save(&db, &secrets, save_input("ollama", "Local", false)).unwrap();
        save_discovered_models(&db, &second.id, &[("model-two".into(), "Model Two".into())])
            .unwrap();
        let selected = select_model(
            &db,
            &secrets,
            SelectModelInput {
                provider_id: second.id.clone(),
                model_id: "model-two".into(),
            },
        )
        .unwrap();
        assert!(selected.is_default);
        assert_eq!(selected.selected_model_id.as_deref(), Some("model-two"));
        delete_provider(
            &db,
            &secrets,
            ProviderDeleteInput {
                provider_id: second.id,
                confirmation: "DELETE".into(),
            },
        )
        .unwrap();
        assert!(provider_by_id(&db, &secrets, &first.id).unwrap().is_default);
    }

    #[test]
    fn rejects_invalid_provider_mutations_without_partial_writes() {
        let db = database();
        let secrets = MemoryProviderSecretStore::new();
        let mut invalid = save_input("unknown", "Bad", false);
        assert!(save(&db, &secrets, invalid).is_err());
        invalid = save_input("openai", "", false);
        assert!(save(&db, &secrets, invalid).is_err());
        invalid = save_input("openai", "Bad URL", false);
        invalid.base_url = "http://example.com".into();
        assert!(save(&db, &secrets, invalid).is_err());
        invalid = save_input("openai_compatible", "Bad Header", false);
        invalid
            .custom_headers
            .insert("x-api-key".into(), Value::String("secret".into()));
        assert!(save(&db, &secrets, invalid).is_err());
        let saved = save(&db, &secrets, save_input("anthropic", "Valid", false)).unwrap();
        assert!(set_credential(
            &db,
            &secrets,
            ProviderCredentialInput {
                provider_id: saved.id.clone(),
                api_key: "short".into()
            }
        )
        .is_err());
        assert!(delete_credential(
            &db,
            &secrets,
            ProviderDeleteInput {
                provider_id: saved.id.clone(),
                confirmation: "NO".into()
            }
        )
        .is_err());
        assert!(select_model(
            &db,
            &secrets,
            SelectModelInput {
                provider_id: saved.id.clone(),
                model_id: "missing".into()
            }
        )
        .is_err());
        assert!(
            save_discovered_models(&db, &saved.id, &vec![("x".into(), "x".into()); 201]).is_err()
        );
        assert!(provider_by_id(&db, &secrets, "00000000-0000-0000-0000-000000000099").is_err());
    }

    #[test]
    fn credential_delete_is_idempotent_and_headers_are_bounded() {
        let db = database();
        let secrets = MemoryProviderSecretStore::new();
        let saved = save(&db, &secrets, save_input("anthropic", "Cred", false)).unwrap();
        set_credential(
            &db,
            &secrets,
            ProviderCredentialInput {
                provider_id: saved.id.clone(),
                api_key: "long-enough-key".into(),
            },
        )
        .unwrap();
        delete_credential(
            &db,
            &secrets,
            ProviderDeleteInput {
                provider_id: saved.id.clone(),
                confirmation: "DELETE".into(),
            },
        )
        .unwrap();
        delete_credential(
            &db,
            &secrets,
            ProviderDeleteInput {
                provider_id: saved.id,
                confirmation: "DELETE".into(),
            },
        )
        .unwrap();
        let mut too_many = Map::new();
        for index in 0..17 {
            too_many.insert(format!("x-{index}"), Value::String("v".into()));
        }
        assert!(validate_headers(&too_many).is_err());
        let mut valid = Map::new();
        valid.insert("x-client".into(), Value::String("WorkoutSmart".into()));
        assert!(validate_headers(&valid).is_ok());
    }

    #[test]
    fn rejects_url_edge_cases_and_non_string_headers() {
        assert!(validate_base_url("openai", "https://example.com/v1?key=secret").is_err());
        assert!(validate_base_url("openai", "https://[::1]/v1").is_err());
        assert!(validate_base_url("openai", "not-a-url").is_err());
        assert!(validate_uuid("not-a-uuid").is_err());
        let mut headers = Map::new();
        headers.insert("x-number".into(), Value::from(3));
        assert!(validate_headers(&headers).is_err());
    }
}

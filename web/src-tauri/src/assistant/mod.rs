mod conversations;
mod credentials;
mod proposals;
mod provider;
mod providers_v2;
mod registry;
mod sse;

use crate::{CommandError, Database};
use secrecy::SecretString;
use serde::{Deserialize, Serialize};
use std::{
    collections::{HashMap, HashSet},
    sync::{
        atomic::{AtomicBool, Ordering},
        Arc, Mutex,
    },
};

pub(crate) use conversations::{
    CreateThreadInput, RecordExchangeInput, RenameThreadInput, ThreadActionInput, ThreadDetail,
    ThreadSummary,
};
pub(crate) use credentials::{KeyringSecretStore, SecretStore};
pub(crate) use proposals::{CalorieProposalInput, PendingProposal};
pub(crate) use registry::{
    KeyringProviderSecretStore, ModelSummary, ProviderCredentialInput, ProviderDeleteInput,
    ProviderSecretStore, ProviderSummary, SaveProviderInput, SelectModelInput,
};

pub(crate) struct AssistantSecrets(pub(crate) Arc<dyn SecretStore>);
pub(crate) struct LlmSecrets(pub(crate) Arc<dyn ProviderSecretStore>);
pub(crate) struct AssistantRuntime {
    client: provider::OpenAiClient,
    multi_client: providers_v2::MultiProviderClient,
    cancellations: Mutex<HashMap<String, Arc<AtomicBool>>>,
    active_threads: Mutex<HashSet<String>>,
}

impl AssistantRuntime {
    pub(crate) fn new() -> Result<Self, CommandError> {
        Ok(Self {
            client: provider::OpenAiClient::new()?,
            multi_client: providers_v2::MultiProviderClient::new()?,
            cancellations: Mutex::new(HashMap::new()),
            active_threads: Mutex::new(HashSet::new()),
        })
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct SetCredentialInput {
    provider_id: String,
    api_key: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct DeleteCredentialInput {
    provider_id: String,
    confirmation: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ProviderStatus {
    provider_id: &'static str,
    configured: bool,
    enabled: bool,
    model_id: String,
    last_success_at_utc: Option<String>,
    last_error_code: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct AssistantRequest {
    conversation_id: String,
    user_text: String,
    cancellation_id: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct AssistantResponse {
    text: String,
    proposal: Option<PendingProposal>,
}

#[derive(Debug, Clone)]
pub(crate) struct ChatMessage {
    pub(crate) role: String,
    pub(crate) content: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct AssistantRequestV2 {
    conversation_id: String,
    user_text: String,
    cancellation_id: String,
    provider_id: Option<String>,
    model_id: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ConnectionTestResult {
    ok: bool,
    provider_id: String,
    model_id: String,
}

fn provider(provider_id: &str) -> Result<(), CommandError> {
    if provider_id != "openai" {
        return Err(CommandError::validation("Provider không được hỗ trợ"));
    }
    Ok(())
}

pub(crate) fn set_credential(
    store: &dyn SecretStore,
    input: SetCredentialInput,
) -> Result<ProviderStatus, CommandError> {
    provider(&input.provider_id)?;
    let key = input.api_key.trim();
    if key.len() < 8 || key.len() > 512 {
        return Err(CommandError::validation("Khóa API không hợp lệ"));
    }
    store.set(SecretString::from(key.to_owned()))?;
    Ok(ProviderStatus {
        provider_id: "openai",
        configured: true,
        enabled: false,
        model_id: "gpt-5-mini".into(),
        last_success_at_utc: None,
        last_error_code: None,
    })
}

pub(crate) fn delete_credential(
    store: &dyn SecretStore,
    input: DeleteCredentialInput,
) -> Result<(), CommandError> {
    provider(&input.provider_id)?;
    if input.confirmation != "DELETE" {
        return Err(CommandError::validation("Cần xác nhận DELETE"));
    }
    store.delete()
}

pub(crate) fn status(
    store: &dyn SecretStore,
    db: &Database,
) -> Result<ProviderStatus, CommandError> {
    let configured = store.get()?.is_some();
    let connection = db.0.lock().map_err(|_| CommandError::database())?;
    connection.query_row("SELECT enabled,model_id,last_success_at_utc,last_error_code FROM assistant_provider_settings WHERE provider_id='openai'", [], |row| Ok(ProviderStatus { provider_id: "openai", configured, enabled: row.get(0)?, model_id: row.get(1)?, last_success_at_utc: row.get(2)?, last_error_code: row.get(3)? })).map_err(|_| CommandError::database())
}

pub(crate) fn create_proposal(
    db: &Database,
    input: CalorieProposalInput,
) -> Result<PendingProposal, CommandError> {
    proposals::create(&db.0, input)
}
pub(crate) fn confirm_proposal(
    db: &Database,
    id: &str,
    key: &str,
) -> Result<CalorieProposalInput, CommandError> {
    proposals::confirm(&db.0, id, key)
}
pub(crate) fn reject_proposal(db: &Database, id: &str) -> Result<(), CommandError> {
    proposals::reject(&db.0, id)
}

pub(crate) async fn request(
    runtime: &AssistantRuntime,
    store: &dyn SecretStore,
    db: &Database,
    input: AssistantRequest,
) -> Result<AssistantResponse, CommandError> {
    if input.conversation_id.trim().is_empty()
        || input.conversation_id.len() > 128
        || input.cancellation_id.trim().is_empty()
        || input.cancellation_id.len() > 128
    {
        return Err(CommandError::validation(
            "Conversation/cancellation ID không hợp lệ",
        ));
    }
    let key = store.get()?.ok_or_else(|| {
        CommandError::typed("credential_missing", "Chưa cấu hình credential OpenAI")
    })?;
    let model = {
        let connection = db.0.lock().map_err(|_| CommandError::database())?;
        connection.query_row("SELECT model_id FROM assistant_provider_settings WHERE provider_id='openai' AND enabled=1", [], |row| row.get::<_, String>(0))
            .map_err(|_| CommandError::typed("credential_missing", "Remote assistant chưa được bật"))?
    };
    let cancelled = Arc::new(AtomicBool::new(false));
    runtime
        .cancellations
        .lock()
        .map_err(|_| CommandError::database())?
        .insert(input.cancellation_id.clone(), cancelled.clone());
    let output = runtime
        .client
        .request(&key, &input.user_text, &model, cancelled)
        .await;
    runtime
        .cancellations
        .lock()
        .map_err(|_| CommandError::database())?
        .remove(&input.cancellation_id);
    let output = output?;
    let assistant_text = if output.text.trim().is_empty() {
        "Đã nhận đề xuất để bạn xem trước.".to_owned()
    } else {
        output.text
    };
    let proposal = output
        .proposal
        .map(|proposal| create_proposal(db, proposal))
        .transpose()?;
    Ok(AssistantResponse {
        text: assistant_text,
        proposal,
    })
}

pub(crate) fn cancel(
    runtime: &AssistantRuntime,
    cancellation_id: &str,
) -> Result<(), CommandError> {
    if let Some(flag) = runtime
        .cancellations
        .lock()
        .map_err(|_| CommandError::database())?
        .get(cancellation_id)
    {
        flag.store(true, Ordering::Relaxed);
    }
    Ok(())
}

pub(crate) fn list_llm_providers(
    db: &Database,
    secrets: &dyn ProviderSecretStore,
) -> Result<Vec<ProviderSummary>, CommandError> {
    registry::list(db, secrets)
}

pub(crate) fn save_llm_provider(
    db: &Database,
    secrets: &dyn ProviderSecretStore,
    input: SaveProviderInput,
) -> Result<ProviderSummary, CommandError> {
    registry::save(db, secrets, input)
}

pub(crate) fn set_llm_credential(
    db: &Database,
    secrets: &dyn ProviderSecretStore,
    input: ProviderCredentialInput,
) -> Result<ProviderSummary, CommandError> {
    registry::set_credential(db, secrets, input)
}

pub(crate) fn delete_llm_credential(
    db: &Database,
    secrets: &dyn ProviderSecretStore,
    input: ProviderDeleteInput,
) -> Result<(), CommandError> {
    registry::delete_credential(db, secrets, input)
}

pub(crate) fn delete_llm_provider(
    db: &Database,
    secrets: &dyn ProviderSecretStore,
    input: ProviderDeleteInput,
) -> Result<(), CommandError> {
    registry::delete_provider(db, secrets, input)
}

pub(crate) fn select_llm_model(
    db: &Database,
    secrets: &dyn ProviderSecretStore,
    input: SelectModelInput,
) -> Result<ProviderSummary, CommandError> {
    registry::select_model(db, secrets, input)
}

pub(crate) async fn discover_llm_models(
    runtime: &AssistantRuntime,
    db: &Database,
    secrets: &dyn ProviderSecretStore,
    provider_id: &str,
) -> Result<Vec<ModelSummary>, CommandError> {
    let provider = registry::provider_by_id(db, secrets, provider_id)?;
    let key = secrets.get(provider_id)?;
    let discovered = runtime
        .multi_client
        .discover_models(&provider, key.as_ref())
        .await?;
    registry::save_discovered_models(db, provider_id, &discovered)?;
    Ok(registry::provider_by_id(db, secrets, provider_id)?.models)
}

pub(crate) async fn test_llm_provider(
    runtime: &AssistantRuntime,
    db: &Database,
    secrets: &dyn ProviderSecretStore,
    provider_id: &str,
) -> Result<ConnectionTestResult, CommandError> {
    let provider = registry::provider_by_id(db, secrets, provider_id)?;
    if !provider.enabled {
        return Err(CommandError::typed(
            "provider_config_invalid",
            "Provider đang bị tắt",
        ));
    }
    let model = provider
        .selected_model_id
        .clone()
        .ok_or_else(|| CommandError::typed("model_not_found", "Provider chưa có model mặc định"))?;
    let key = secrets.get(provider_id)?;
    runtime
        .multi_client
        .request(
            &provider,
            key.as_ref(),
            "Chỉ trả lời: OK",
            &model,
            Arc::new(AtomicBool::new(false)),
        )
        .await?;
    db.0.lock().map_err(|_|CommandError::database())?.execute("UPDATE llm_providers SET last_success_at_utc=CURRENT_TIMESTAMP,last_error_code=NULL WHERE id=?1",[provider_id]).map_err(|_|CommandError::database())?;
    Ok(ConnectionTestResult {
        ok: true,
        provider_id: provider_id.to_owned(),
        model_id: model,
    })
}

pub(crate) async fn request_v2(
    runtime: &AssistantRuntime,
    secrets: &dyn ProviderSecretStore,
    db: &Database,
    input: AssistantRequestV2,
) -> Result<AssistantResponse, CommandError> {
    if input.conversation_id.trim().is_empty()
        || input.conversation_id.len() > 128
        || input.cancellation_id.trim().is_empty()
        || input.cancellation_id.len() > 128
    {
        return Err(CommandError::validation(
            "Conversation/cancellation ID không hợp lệ",
        ));
    }
    let providers = registry::list(db, secrets)?;
    let provider = match input.provider_id.as_deref() {
        Some(id) => providers.into_iter().find(|item| item.id == id),
        None => providers.into_iter().find(|item| item.is_default),
    }
    .ok_or_else(|| CommandError::typed("provider_config_invalid", "Không có provider mặc định"))?;
    if !provider.enabled || !provider.configured {
        return Err(CommandError::typed(
            "credential_missing",
            "Provider chưa sẵn sàng",
        ));
    }
    let model = input
        .model_id
        .unwrap_or_else(|| provider.selected_model_id.clone().unwrap_or_default());
    if !provider.models.iter().any(|item| item.model_id == model) {
        return Err(CommandError::typed(
            "model_not_found",
            "Model không thuộc provider",
        ));
    }
    let messages = conversations::context(db, &input.conversation_id, &input.user_text)?;
    let key = secrets.get(&provider.id)?;
    let cancelled = Arc::new(AtomicBool::new(false));
    runtime
        .cancellations
        .lock()
        .map_err(|_| CommandError::database())?
        .insert(input.cancellation_id.clone(), cancelled.clone());
    runtime
        .active_threads
        .lock()
        .map_err(|_| CommandError::database())?
        .insert(input.conversation_id.clone());
    let output = runtime
        .multi_client
        .request_messages(&provider, key.as_ref(), &messages, &model, cancelled)
        .await;
    runtime
        .cancellations
        .lock()
        .map_err(|_| CommandError::database())?
        .remove(&input.cancellation_id);
    runtime
        .active_threads
        .lock()
        .map_err(|_| CommandError::database())?
        .remove(&input.conversation_id);
    let output = output?;
    let assistant_text = if output.text.trim().is_empty() {
        "Đã nhận đề xuất để bạn xem trước.".to_owned()
    } else {
        output.text
    };
    let proposal = output
        .proposal
        .map(|proposal| create_proposal(db, proposal))
        .transpose()?;
    conversations::record_exchange(
        db,
        RecordExchangeInput {
            thread_id: input.conversation_id,
            user_text: input.user_text,
            assistant_text: assistant_text.clone(),
            provider_id: Some(provider.id),
            model_id: Some(model),
        },
    )?;
    Ok(AssistantResponse {
        text: assistant_text,
        proposal,
    })
}

pub(crate) fn list_threads(db: &Database) -> Result<Vec<ThreadSummary>, CommandError> {
    conversations::list(db)
}

pub(crate) fn create_thread(
    db: &Database,
    input: CreateThreadInput,
) -> Result<ThreadDetail, CommandError> {
    conversations::create(db, input)
}

pub(crate) fn load_thread(db: &Database, thread_id: &str) -> Result<ThreadDetail, CommandError> {
    conversations::load(db, thread_id)
}

pub(crate) fn rename_thread(
    db: &Database,
    input: RenameThreadInput,
) -> Result<ThreadDetail, CommandError> {
    conversations::rename(db, input)
}

pub(crate) fn archive_thread(
    runtime: &AssistantRuntime,
    db: &Database,
    input: ThreadActionInput,
) -> Result<(), CommandError> {
    if runtime
        .active_threads
        .lock()
        .map_err(|_| CommandError::database())?
        .contains(&input.thread_id)
    {
        return Err(CommandError::typed(
            "thread_busy",
            "Thread đang tạo phản hồi",
        ));
    }
    conversations::archive(db, input)
}

pub(crate) fn delete_thread(
    runtime: &AssistantRuntime,
    db: &Database,
    input: ThreadActionInput,
) -> Result<(), CommandError> {
    if runtime
        .active_threads
        .lock()
        .map_err(|_| CommandError::database())?
        .contains(&input.thread_id)
    {
        return Err(CommandError::typed(
            "thread_busy",
            "Thread đang tạo phản hồi",
        ));
    }
    conversations::delete(db, input)
}

pub(crate) fn record_exchange(
    db: &Database,
    input: RecordExchangeInput,
) -> Result<ThreadDetail, CommandError> {
    conversations::record_exchange(db, input)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::migrations;
    use credentials::MemorySecretStore;
    use rusqlite::Connection;
    use secrecy::ExposeSecret;

    fn database() -> Database {
        let mut connection = Connection::open_in_memory().unwrap();
        migrations::run(&mut connection).unwrap();
        connection.execute("INSERT INTO personal_profile(id,display_name,age,height_cm,weight_kg,goal_type,sex,activity_level,calorie_strategy,timezone) VALUES(1,'Đạt',30,170,70,'weight_loss','male','moderate','suggested','Asia/Ho_Chi_Minh')", []).unwrap();
        Database(
            std::sync::Mutex::new(connection),
            std::path::PathBuf::from("assistant-test.db"),
        )
    }

    #[test]
    fn credential_lifecycle_never_returns_secret() {
        let store = MemorySecretStore::new();
        let result = set_credential(
            &store,
            SetCredentialInput {
                provider_id: "openai".into(),
                api_key: "secret-marker-value".into(),
            },
        )
        .unwrap();
        assert!(result.configured);
        assert_eq!(
            store.get().unwrap().unwrap().expose_secret(),
            "secret-marker-value"
        );
        delete_credential(
            &store,
            DeleteCredentialInput {
                provider_id: "openai".into(),
                confirmation: "DELETE".into(),
            },
        )
        .unwrap();
        assert!(store.get().unwrap().is_none());
    }

    #[test]
    fn proposal_confirm_is_idempotent_and_writes_outbox() {
        let db = database();
        let pending = create_proposal(
            &db,
            CalorieProposalInput {
                kind: "calorie_adjustment".into(),
                contract_version: 1,
                adjustment_kcal: -300,
                reason: "Điều chỉnh trong policy".into(),
            },
        )
        .unwrap();
        let confirmed = confirm_proposal(&db, &pending.id, &pending.idempotency_key).unwrap();
        assert_eq!(confirmed.adjustment_kcal, -300);
        assert_eq!(
            confirm_proposal(&db, &pending.id, &pending.idempotency_key)
                .unwrap()
                .adjustment_kcal,
            -300
        );
        let connection = db.0.lock().unwrap();
        assert_eq!(
            connection
                .query_row(
                    "SELECT custom_calorie_adjustment FROM personal_profile WHERE id=1",
                    [],
                    |row| row.get::<_, f64>(0)
                )
                .unwrap(),
            -300.0
        );
        assert_eq!(
            connection
                .query_row(
                    "SELECT COUNT(*) FROM sync_outbox WHERE entity_type='profile'",
                    [],
                    |row| row.get::<_, i64>(0)
                )
                .unwrap(),
            1
        );
    }

    #[test]
    fn policy_rejects_out_of_range_and_conflict_changes_no_profile() {
        let db = database();
        assert!(create_proposal(
            &db,
            CalorieProposalInput {
                kind: "calorie_adjustment".into(),
                contract_version: 1,
                adjustment_kcal: 900,
                reason: "bad".into()
            }
        )
        .is_err());
        let pending = create_proposal(
            &db,
            CalorieProposalInput {
                kind: "calorie_adjustment".into(),
                contract_version: 1,
                adjustment_kcal: -300,
                reason: "ok".into(),
            },
        )
        .unwrap();
        db.0.lock()
            .unwrap()
            .execute(
                "UPDATE personal_profile SET record_version=record_version+1 WHERE id=1",
                [],
            )
            .unwrap();
        let error = confirm_proposal(&db, &pending.id, &pending.idempotency_key).unwrap_err();
        assert_eq!(error.code, "proposal_conflict");
    }

    #[test]
    fn reject_prevents_confirmation() {
        let db = database();
        let pending = create_proposal(
            &db,
            CalorieProposalInput {
                kind: "calorie_adjustment".into(),
                contract_version: 1,
                adjustment_kcal: -300,
                reason: "ok".into(),
            },
        )
        .unwrap();
        reject_proposal(&db, &pending.id).unwrap();
        assert!(confirm_proposal(&db, &pending.id, &pending.idempotency_key).is_err());
    }

    #[test]
    fn credential_validation_and_status_cover_safe_error_paths() {
        let store = MemorySecretStore::new();
        assert_eq!(
            set_credential(
                &store,
                SetCredentialInput {
                    provider_id: "unknown".into(),
                    api_key: "long-enough-key".into(),
                },
            )
            .err()
            .unwrap()
            .code,
            "validation_error"
        );
        assert_eq!(
            set_credential(
                &store,
                SetCredentialInput {
                    provider_id: "openai".into(),
                    api_key: "short".into(),
                },
            )
            .err()
            .unwrap()
            .code,
            "validation_error"
        );
        assert_eq!(
            delete_credential(
                &store,
                DeleteCredentialInput {
                    provider_id: "openai".into(),
                    confirmation: "NO".into(),
                },
            )
            .unwrap_err()
            .code,
            "validation_error"
        );

        let db = database();
        let initial = status(&store, &db).unwrap();
        assert!(!initial.configured);
        assert!(!initial.enabled);
        set_credential(
            &store,
            SetCredentialInput {
                provider_id: "openai".into(),
                api_key: "secret-marker-value".into(),
            },
        )
        .unwrap();
        db.0.lock()
            .unwrap()
            .execute(
                "UPDATE assistant_provider_settings SET enabled=1,model_id='gpt-test' WHERE provider_id='openai'",
                [],
            )
            .unwrap();
        let configured = status(&store, &db).unwrap();
        assert!(configured.configured);
        assert!(configured.enabled);
        assert_eq!(configured.model_id, "gpt-test");
    }

    #[tokio::test]
    async fn request_validation_missing_configuration_and_cancel_are_typed() {
        let runtime = AssistantRuntime::new().unwrap();
        let store = MemorySecretStore::new();
        let db = database();
        let invalid = AssistantRequest {
            conversation_id: " ".into(),
            user_text: "Xin chào".into(),
            cancellation_id: "cancel-1".into(),
        };
        assert_eq!(
            request(&runtime, &store, &db, invalid)
                .await
                .err()
                .unwrap()
                .code,
            "validation_error"
        );
        let missing = AssistantRequest {
            conversation_id: "conversation-1".into(),
            user_text: "Xin chào".into(),
            cancellation_id: "cancel-2".into(),
        };
        assert_eq!(
            request(&runtime, &store, &db, missing)
                .await
                .err()
                .unwrap()
                .code,
            "credential_missing"
        );
        store
            .set(SecretString::from("secret-marker-value".to_owned()))
            .unwrap();
        let disabled = AssistantRequest {
            conversation_id: "conversation-2".into(),
            user_text: "Xin chào".into(),
            cancellation_id: "cancel-3".into(),
        };
        assert_eq!(
            request(&runtime, &store, &db, disabled)
                .await
                .err()
                .unwrap()
                .code,
            "credential_missing"
        );

        let flag = Arc::new(AtomicBool::new(false));
        runtime
            .cancellations
            .lock()
            .unwrap()
            .insert("active".into(), flag.clone());
        cancel(&runtime, "active").unwrap();
        assert!(flag.load(Ordering::Relaxed));
        cancel(&runtime, "missing").unwrap();
    }
}

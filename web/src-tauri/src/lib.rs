mod assistant;
mod documents;
mod exercise_media;
mod feature025;
mod migrations;
mod projection;
mod sync;

use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use std::{fs, sync::Mutex};
use tauri::{Manager, State};
use tauri_plugin_dialog::DialogExt;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CommandError {
    code: &'static str,
    message: String,
}

impl CommandError {
    fn typed(code: &'static str, message: impl Into<String>) -> Self {
        Self {
            code,
            message: message.into(),
        }
    }
    fn database() -> Self {
        Self {
            code: "database_error",
            message: "Không thể truy cập dữ liệu local".into(),
        }
    }
    fn validation(message: impl Into<String>) -> Self {
        Self {
            code: "validation_error",
            message: message.into(),
        }
    }
}

fn default_calorie_strategy() -> String {
    "suggested".into()
}

#[derive(Debug, Clone, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Profile {
    pub display_name: String,
    pub age: Option<i64>,
    pub height_cm: Option<f64>,
    pub weight_kg: Option<f64>,
    pub goal_type: String,
    pub sex: Option<String>,
    pub activity_level: Option<String>,
    #[serde(default = "default_calorie_strategy")]
    pub calorie_strategy: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub custom_calorie_adjustment: Option<f64>,
    pub timezone: String,
}

pub struct Database(Mutex<Connection>, std::path::PathBuf);

impl Database {
    fn open(path: &std::path::Path) -> Result<Self, CommandError> {
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent).map_err(|_| CommandError::database())?;
        }
        let mut connection = Connection::open(path).map_err(|_| CommandError::database())?;
        connection
            .pragma_update(None, "foreign_keys", "ON")
            .map_err(|_| CommandError::database())?;
        connection
            .pragma_update(None, "busy_timeout", 5000)
            .map_err(|_| CommandError::database())?;
        connection
            .pragma_update(None, "journal_mode", "WAL")
            .map_err(|_| CommandError::database())?;
        migrations::run(&mut connection).map_err(|_| CommandError::database())?;
        let timezone = connection
            .query_row(
                "SELECT timezone FROM personal_profile WHERE id=1",
                [],
                |row| row.get::<_, String>(0),
            )
            .optional()
            .map_err(|_| CommandError::database())?;
        feature025::compatibility::reconcile(&mut connection, timezone.as_deref())
            .map_err(|_| CommandError::database())?;
        projection::rebuild(&mut connection)?;
        Ok(Self(Mutex::new(connection), path.to_path_buf()))
    }

    fn profile(&self) -> Result<Option<Profile>, CommandError> {
        let conn = self.0.lock().map_err(|_| CommandError::database())?;
        conn.query_row(
            "SELECT display_name,age,height_cm,weight_kg,goal_type,sex,activity_level,calorie_strategy,custom_calorie_adjustment,timezone FROM personal_profile WHERE id=1",
            [],
            |row| {
                Ok(Profile {
                    display_name: row.get(0)?,
                    age: row.get(1)?,
                    height_cm: row.get(2)?,
                    weight_kg: row.get(3)?,
                    goal_type: row.get(4)?,
                    sex: row.get(5)?,
                    activity_level: row.get(6)?,
                    calorie_strategy: row.get(7)?,
                    custom_calorie_adjustment: row.get(8)?,
                    timezone: row.get(9)?,
                })
            },
        )
        .optional()
        .map_err(|_| CommandError::database())
    }

    fn save_profile(&self, input: Profile) -> Result<Profile, CommandError> {
        let profile = validate(input)?;
        let mut conn = self.0.lock().map_err(|_| CommandError::database())?;
        let tx = conn.transaction().map_err(|_| CommandError::database())?;
        tx.execute(
            "INSERT INTO personal_profile(id,display_name,age,height_cm,weight_kg,goal_type,sex,activity_level,calorie_strategy,custom_calorie_adjustment,timezone) VALUES(1,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET display_name=excluded.display_name,age=excluded.age,height_cm=excluded.height_cm,weight_kg=excluded.weight_kg,goal_type=excluded.goal_type,sex=excluded.sex,activity_level=excluded.activity_level,calorie_strategy=excluded.calorie_strategy,custom_calorie_adjustment=excluded.custom_calorie_adjustment,timezone=excluded.timezone,record_version=personal_profile.record_version+1,updated_at=CURRENT_TIMESTAMP",
            params![profile.display_name, profile.age, profile.height_cm, profile.weight_kg, profile.goal_type, profile.sex, profile.activity_level, profile.calorie_strategy, profile.custom_calorie_adjustment, profile.timezone],
        )
        .map_err(|_| CommandError::database())?;
        let snapshot = serde_json::to_string(&profile).map_err(|_| CommandError::database())?;
        tx.execute(
            "INSERT INTO profile_history(id,profile_id,snapshot_json) VALUES(?,1,?)",
            params![uuid::Uuid::new_v4().to_string(), snapshot],
        )
        .map_err(|_| CommandError::database())?;
        tx.commit().map_err(|_| CommandError::database())?;
        Ok(profile)
    }

    #[cfg(test)]
    fn history_count(&self) -> i64 {
        self.0
            .lock()
            .unwrap()
            .query_row("SELECT COUNT(*) FROM profile_history", [], |row| row.get(0))
            .unwrap()
    }

    #[cfg(test)]
    fn profile_history(&self) -> Vec<Profile> {
        let connection = self.0.lock().unwrap();
        let mut statement = connection
            .prepare("SELECT snapshot_json FROM profile_history ORDER BY recorded_at, rowid")
            .unwrap();
        statement
            .query_map([], |row| row.get::<_, String>(0))
            .unwrap()
            .map(|snapshot| serde_json::from_str(&snapshot.unwrap()).unwrap())
            .collect()
    }
}

fn validate(mut p: Profile) -> Result<Profile, CommandError> {
    p.display_name = p.display_name.trim().to_string();
    p.timezone = p.timezone.trim().to_string();
    if p.display_name.is_empty() || p.display_name.chars().count() > 80 {
        return Err(CommandError::validation("Tên phải có 1–80 ký tự"));
    }
    if p.age.is_none_or(|v| !(10..=120).contains(&v)) {
        return Err(CommandError::validation("Tuổi phải từ 10 đến 120"));
    }
    if p.height_cm
        .is_none_or(|v| !(100.0..=250.0).contains(&v) || (v * 10.0).fract() != 0.0)
    {
        return Err(CommandError::validation("Chiều cao phải từ 100 đến 250 cm"));
    }
    if p.weight_kg
        .is_none_or(|v| !(20.0..=500.0).contains(&v) || (v * 10.0).fract() != 0.0)
    {
        return Err(CommandError::validation("Cân nặng phải từ 20 đến 500 kg"));
    }
    if !["maintain", "weight_loss", "muscle_gain", "endurance"].contains(&p.goal_type.as_str()) {
        return Err(CommandError::validation("Mục tiêu không hợp lệ"));
    }
    if p.sex
        .as_deref()
        .is_none_or(|value| !["male", "female"].contains(&value))
    {
        return Err(CommandError::validation("Giới tính không hợp lệ"));
    }
    if p.activity_level.as_deref().is_none_or(|value| {
        !["sedentary", "light", "moderate", "active", "very_active"].contains(&value)
    }) {
        return Err(CommandError::validation("Mức vận động không hợp lệ"));
    }
    match p.calorie_strategy.as_str() {
        "suggested" => p.custom_calorie_adjustment = None,
        "custom" => {
            if p.custom_calorie_adjustment
                .is_none_or(|value| !value.is_finite() || !(-1000.0..=1000.0).contains(&value))
            {
                return Err(CommandError::validation(
                    "Mức điều chỉnh năng lượng phải từ -1.000 đến 1.000 kcal",
                ));
            }
        }
        _ => {
            return Err(CommandError::validation(
                "Chiến lược năng lượng không hợp lệ",
            ))
        }
    }
    if p.timezone.is_empty() {
        return Err(CommandError::validation("Thiếu múi giờ"));
    }
    Ok(p)
}

#[tauri::command]
fn get_profile(db: State<'_, Database>) -> Result<Option<Profile>, CommandError> {
    db.profile()
}

#[tauri::command]
fn save_profile(input: Profile, db: State<'_, Database>) -> Result<Profile, CommandError> {
    db.save_profile(input)
}

#[tauri::command]
fn get_document(
    key: String,
    db: State<'_, Database>,
) -> Result<Option<documents::StoredDocument>, CommandError> {
    documents::get(&db.0, &key)
}

#[tauri::command]
fn save_document(
    input: documents::DocumentInput,
    db: State<'_, Database>,
) -> Result<documents::StoredDocument, CommandError> {
    documents::save(&db.0, input)
}

#[tauri::command]
fn save_documents(
    inputs: Vec<documents::DocumentInput>,
    db: State<'_, Database>,
) -> Result<Vec<documents::StoredDocument>, CommandError> {
    documents::save_many(&db.0, inputs)
}

#[tauri::command]
fn f025_list_foods(
    query: Option<String>,
    include_archived: Option<bool>,
    db: State<'_, Database>,
) -> Result<Vec<feature025::food_repository::FoodRecord>, CommandError> {
    feature025::food_repository::list(&db.0, query, include_archived.unwrap_or(false))
}

#[tauri::command]
fn f025_upsert_food(
    input: feature025::food_repository::UpsertFoodInput,
    db: State<'_, Database>,
) -> Result<feature025::food_repository::FoodRecord, CommandError> {
    feature025::food_repository::upsert(&db.0, input)
}

#[tauri::command]
fn f025_archive_food(
    input: feature025::food_repository::ArchiveFoodInput,
    db: State<'_, Database>,
) -> Result<feature025::food_repository::FoodRecord, CommandError> {
    feature025::food_repository::archive(&db.0, input)
}

#[tauri::command]
fn f025_list_pantry(
    db: State<'_, Database>,
) -> Result<Vec<feature025::pantry::PantryItem>, CommandError> {
    feature025::pantry::list(&db.0)
}

#[tauri::command]
fn f025_adjust_pantry(
    input: feature025::pantry::AdjustPantryInput,
    db: State<'_, Database>,
) -> Result<feature025::pantry::PantryItem, CommandError> {
    feature025::pantry::adjust(&db.0, input)
}

#[tauri::command]
fn f025_get_target(
    local_date: String,
    db: State<'_, Database>,
) -> Result<Option<feature025::macro_target::TargetRevision>, CommandError> {
    feature025::macro_target::effective(&db.0, &local_date)
}

#[tauri::command]
fn f025_set_target(
    input: feature025::macro_target::SetTargetInput,
    db: State<'_, Database>,
) -> Result<feature025::macro_target::TargetRevision, CommandError> {
    feature025::macro_target::set(&db.0, input)
}

#[tauri::command]
fn f025_get_daily(
    local_date: String,
    db: State<'_, Database>,
) -> Result<feature025::meal::DailyWorkspace, CommandError> {
    feature025::meal::daily(&db.0, &local_date)
}

#[tauri::command]
fn f025_get_period(
    from: String,
    to: String,
    db: State<'_, Database>,
) -> Result<Vec<feature025::meal::SummaryView>, CommandError> {
    feature025::meal::period(&db.0, &from, &to)
}

#[tauri::command]
fn f025_get_consumption_history(
    local_date: String,
    db: State<'_, Database>,
) -> Result<Vec<feature025::meal::ConsumptionHistory>, CommandError> {
    feature025::meal::history(&db.0, &local_date)
}

#[tauri::command]
fn f025_save_meal(
    input: feature025::meal::SaveMealInput,
    db: State<'_, Database>,
) -> Result<feature025::meal::PlanView, CommandError> {
    feature025::meal::save_meal(&db.0, input)
}

#[tauri::command]
fn f025_record_consumption(
    input: feature025::meal::RecordConsumptionInput,
    db: State<'_, Database>,
) -> Result<feature025::meal::ConsumptionResult, CommandError> {
    feature025::meal::record(&db.0, input)
}

#[tauri::command]
fn f025_set_meal_state(
    input: feature025::meal::SetMealStateInput,
    db: State<'_, Database>,
) -> Result<feature025::meal::MealView, CommandError> {
    feature025::meal::set_meal_state(&db.0, input)
}

#[tauri::command]
fn f025_preview_plan(
    input: feature025::planner::PreviewInput,
    db: State<'_, Database>,
) -> Result<feature025::planner::PlanPreview, CommandError> {
    feature025::planner::preview(&db.0, input)
}

#[tauri::command]
fn set_provider_credential(
    input: assistant::SetCredentialInput,
    secrets: State<'_, assistant::AssistantSecrets>,
    db: State<'_, Database>,
) -> Result<assistant::ProviderStatus, CommandError> {
    assistant::set_credential(secrets.0.as_ref(), input)?;
    db.0.lock().map_err(|_| CommandError::database())?.execute(
        "UPDATE assistant_provider_settings SET enabled=1,last_error_code=NULL,updated_at=CURRENT_TIMESTAMP WHERE provider_id='openai'",
        [],
    ).map_err(|_| CommandError::database())?;
    assistant::status(secrets.0.as_ref(), &db)
}

#[tauri::command]
fn get_provider_status(
    secrets: State<'_, assistant::AssistantSecrets>,
    db: State<'_, Database>,
) -> Result<assistant::ProviderStatus, CommandError> {
    assistant::status(secrets.0.as_ref(), &db)
}

#[tauri::command]
fn delete_provider_credential(
    input: assistant::DeleteCredentialInput,
    secrets: State<'_, assistant::AssistantSecrets>,
    db: State<'_, Database>,
) -> Result<(), CommandError> {
    assistant::delete_credential(secrets.0.as_ref(), input)?;
    db.0.lock().map_err(|_| CommandError::database())?.execute(
        "UPDATE assistant_provider_settings SET enabled=0,updated_at=CURRENT_TIMESTAMP WHERE provider_id='openai'",
        [],
    ).map_err(|_| CommandError::database())?;
    Ok(())
}

#[tauri::command]
fn list_llm_providers(
    secrets: State<'_, assistant::LlmSecrets>,
    db: State<'_, Database>,
) -> Result<Vec<assistant::ProviderSummary>, CommandError> {
    assistant::list_llm_providers(&db, secrets.0.as_ref())
}

#[tauri::command]
fn save_llm_provider(
    input: assistant::SaveProviderInput,
    secrets: State<'_, assistant::LlmSecrets>,
    db: State<'_, Database>,
) -> Result<assistant::ProviderSummary, CommandError> {
    assistant::save_llm_provider(&db, secrets.0.as_ref(), input)
}

#[tauri::command]
fn set_llm_provider_credential(
    input: assistant::ProviderCredentialInput,
    secrets: State<'_, assistant::LlmSecrets>,
    db: State<'_, Database>,
) -> Result<assistant::ProviderSummary, CommandError> {
    assistant::set_llm_credential(&db, secrets.0.as_ref(), input)
}

#[tauri::command]
fn delete_llm_provider_credential(
    input: assistant::ProviderDeleteInput,
    secrets: State<'_, assistant::LlmSecrets>,
    db: State<'_, Database>,
) -> Result<(), CommandError> {
    assistant::delete_llm_credential(&db, secrets.0.as_ref(), input)
}

#[tauri::command]
fn delete_llm_provider(
    input: assistant::ProviderDeleteInput,
    secrets: State<'_, assistant::LlmSecrets>,
    db: State<'_, Database>,
) -> Result<(), CommandError> {
    assistant::delete_llm_provider(&db, secrets.0.as_ref(), input)
}

#[tauri::command]
fn select_llm_model(
    input: assistant::SelectModelInput,
    secrets: State<'_, assistant::LlmSecrets>,
    db: State<'_, Database>,
) -> Result<assistant::ProviderSummary, CommandError> {
    assistant::select_llm_model(&db, secrets.0.as_ref(), input)
}

#[tauri::command]
async fn discover_llm_models(
    provider_id: String,
    runtime: State<'_, assistant::AssistantRuntime>,
    secrets: State<'_, assistant::LlmSecrets>,
    db: State<'_, Database>,
) -> Result<Vec<assistant::ModelSummary>, CommandError> {
    assistant::discover_llm_models(&runtime, &db, secrets.0.as_ref(), &provider_id).await
}

#[tauri::command]
async fn test_llm_provider(
    provider_id: String,
    runtime: State<'_, assistant::AssistantRuntime>,
    secrets: State<'_, assistant::LlmSecrets>,
    db: State<'_, Database>,
) -> Result<assistant::ConnectionTestResult, CommandError> {
    assistant::test_llm_provider(&runtime, &db, secrets.0.as_ref(), &provider_id).await
}

#[tauri::command]
async fn start_assistant_request_v2(
    input: assistant::AssistantRequestV2,
    runtime: State<'_, assistant::AssistantRuntime>,
    secrets: State<'_, assistant::LlmSecrets>,
    db: State<'_, Database>,
) -> Result<assistant::AssistantResponse, CommandError> {
    assistant::request_v2(&runtime, secrets.0.as_ref(), &db, input).await
}

#[tauri::command]
fn list_assistant_threads(
    db: State<'_, Database>,
) -> Result<Vec<assistant::ThreadSummary>, CommandError> {
    assistant::list_threads(&db)
}

#[tauri::command]
fn create_assistant_thread(
    input: assistant::CreateThreadInput,
    db: State<'_, Database>,
) -> Result<assistant::ThreadDetail, CommandError> {
    assistant::create_thread(&db, input)
}

#[tauri::command]
fn load_assistant_thread(
    thread_id: String,
    db: State<'_, Database>,
) -> Result<assistant::ThreadDetail, CommandError> {
    assistant::load_thread(&db, &thread_id)
}

#[tauri::command]
fn rename_assistant_thread(
    input: assistant::RenameThreadInput,
    db: State<'_, Database>,
) -> Result<assistant::ThreadDetail, CommandError> {
    assistant::rename_thread(&db, input)
}

#[tauri::command]
fn archive_assistant_thread(
    input: assistant::ThreadActionInput,
    runtime: State<'_, assistant::AssistantRuntime>,
    db: State<'_, Database>,
) -> Result<(), CommandError> {
    assistant::archive_thread(&runtime, &db, input)
}

#[tauri::command]
fn delete_assistant_thread(
    input: assistant::ThreadActionInput,
    runtime: State<'_, assistant::AssistantRuntime>,
    db: State<'_, Database>,
) -> Result<(), CommandError> {
    assistant::delete_thread(&runtime, &db, input)
}

#[tauri::command]
fn record_assistant_exchange(
    input: assistant::RecordExchangeInput,
    db: State<'_, Database>,
) -> Result<assistant::ThreadDetail, CommandError> {
    assistant::record_exchange(&db, input)
}

#[tauri::command]
async fn start_assistant_request(
    input: assistant::AssistantRequest,
    runtime: State<'_, assistant::AssistantRuntime>,
    secrets: State<'_, assistant::AssistantSecrets>,
    db: State<'_, Database>,
) -> Result<assistant::AssistantResponse, CommandError> {
    assistant::request(&runtime, secrets.0.as_ref(), &db, input).await
}

#[tauri::command]
fn cancel_assistant_request(
    cancellation_id: String,
    runtime: State<'_, assistant::AssistantRuntime>,
) -> Result<(), CommandError> {
    assistant::cancel(&runtime, &cancellation_id)
}

#[tauri::command]
fn create_assistant_proposal(
    input: assistant::CalorieProposalInput,
    db: State<'_, Database>,
) -> Result<assistant::PendingProposal, CommandError> {
    assistant::create_proposal(&db, input)
}

#[tauri::command]
fn confirm_assistant_proposal(
    proposal_id: String,
    idempotency_key: String,
    db: State<'_, Database>,
) -> Result<assistant::CalorieProposalInput, CommandError> {
    assistant::confirm_proposal(&db, &proposal_id, &idempotency_key)
}

#[tauri::command]
fn reject_assistant_proposal(
    proposal_id: String,
    db: State<'_, Database>,
) -> Result<(), CommandError> {
    assistant::reject_proposal(&db, &proposal_id)
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ConfigureSyncInput {
    folder_path: String,
    recovery_passphrase: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ImportRecoveryInput {
    package_json: String,
    recovery_passphrase: String,
}

#[tauri::command]
async fn pick_sync_folder(app: tauri::AppHandle) -> Result<Option<String>, CommandError> {
    match app.dialog().file().blocking_pick_folder() {
        Some(path) => path
            .into_path()
            .map(|value| Some(value.to_string_lossy().into_owned()))
            .map_err(|_| CommandError::validation("Thư mục đồng bộ không hợp lệ")),
        None => Ok(None),
    }
}

#[tauri::command]
async fn pick_and_import_exercise_media(
    app: tauri::AppHandle,
    db: State<'_, Database>,
) -> Result<Option<exercise_media::MediaAsset>, CommandError> {
    match app
        .dialog()
        .file()
        .add_filter(
            "Media bài tập",
            &["jpg", "jpeg", "png", "webp", "gif", "mp4"],
        )
        .blocking_pick_file()
    {
        Some(path) => path
            .into_path()
            .map_err(|_| CommandError::validation("Đường dẫn media không hợp lệ"))
            .and_then(|path| exercise_media::import(&db, &path).map(Some)),
        None => Ok(None),
    }
}

#[tauri::command]
fn get_sync_status(
    db: State<'_, Database>,
    secrets: State<'_, sync::SyncSecrets>,
) -> Result<sync::SyncStatus, CommandError> {
    sync::status(&db, &secrets)
}

#[tauri::command]
fn configure_sync(
    input: ConfigureSyncInput,
    db: State<'_, Database>,
    secrets: State<'_, sync::SyncSecrets>,
) -> Result<sync::SyncStatus, CommandError> {
    sync::configure(
        &db,
        &secrets,
        &input.folder_path,
        &db.1,
        &input.recovery_passphrase,
    )
}

#[tauri::command]
fn import_sync_recovery(
    input: ImportRecoveryInput,
    secrets: State<'_, sync::SyncSecrets>,
) -> Result<(), CommandError> {
    sync::import_recovery(&secrets, &input.package_json, &input.recovery_passphrase)
}

#[tauri::command]
fn run_sync_now(
    db: State<'_, Database>,
    secrets: State<'_, sync::SyncSecrets>,
) -> Result<sync::SyncStatus, CommandError> {
    sync::sync_once(&db, &secrets)
}

#[tauri::command]
fn retire_sync_device(device_id: String, db: State<'_, Database>) -> Result<(), CommandError> {
    sync::retire_device(&db, &device_id)
}

#[tauri::command]
fn disable_sync(
    delete_local_key: bool,
    db: State<'_, Database>,
    secrets: State<'_, sync::SyncSecrets>,
) -> Result<sync::SyncStatus, CommandError> {
    sync::disable(&db, &secrets, delete_local_key)
}

#[tauri::command]
fn compact_sync_tombstones(db: State<'_, Database>) -> Result<usize, CommandError> {
    sync::compact_tombstones(&db)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let path = app.path().app_data_dir()?.join("workoutsmart.db");
            app.manage(Database::open(&path).map_err(|e| e.message)?);
            app.manage(assistant::AssistantSecrets(Arc::new(
                assistant::KeyringSecretStore::default(),
            )));
            app.manage(assistant::LlmSecrets(Arc::new(
                assistant::KeyringProviderSecretStore,
            )));
            app.manage(assistant::AssistantRuntime::new().map_err(|e| e.message)?);
            app.manage(sync::SyncSecrets(Arc::new(
                sync::KeyringSyncKeyStore::default(),
            )));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_profile,
            save_profile,
            get_document,
            save_document,
            save_documents,
            f025_list_foods,
            f025_upsert_food,
            f025_archive_food,
            f025_list_pantry,
            f025_adjust_pantry,
            f025_get_target,
            f025_set_target,
            f025_get_daily,
            f025_get_period,
            f025_get_consumption_history,
            f025_save_meal,
            f025_record_consumption,
            f025_set_meal_state,
            f025_preview_plan,
            set_provider_credential,
            get_provider_status,
            delete_provider_credential,
            list_llm_providers,
            save_llm_provider,
            set_llm_provider_credential,
            delete_llm_provider_credential,
            delete_llm_provider,
            select_llm_model,
            discover_llm_models,
            test_llm_provider,
            start_assistant_request,
            start_assistant_request_v2,
            list_assistant_threads,
            create_assistant_thread,
            load_assistant_thread,
            rename_assistant_thread,
            archive_assistant_thread,
            delete_assistant_thread,
            record_assistant_exchange,
            cancel_assistant_request,
            create_assistant_proposal,
            confirm_assistant_proposal,
            reject_assistant_proposal,
            pick_sync_folder,
            pick_and_import_exercise_media,
            get_sync_status,
            configure_sync,
            import_sync_recovery,
            run_sync_now,
            retire_sync_device,
            disable_sync,
            compact_sync_tombstones
        ])
        .run(tauri::generate_context!())
        .expect("failed to run WorkoutSmartApp");
}

#[cfg(test)]
mod tests {
    use super::*;

    fn valid_profile(name: &str) -> Profile {
        Profile {
            display_name: name.into(),
            age: Some(30),
            height_cm: Some(170.0),
            weight_kg: Some(70.0),
            goal_type: "maintain".into(),
            sex: Some("male".into()),
            activity_level: Some("moderate".into()),
            calorie_strategy: "suggested".into(),
            custom_calorie_adjustment: None,
            timezone: "Asia/Ho_Chi_Minh".into(),
        }
    }

    fn temporary_database() -> (tempfile::TempDir, std::path::PathBuf, Database) {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("test.db");
        let db = Database::open(&path).unwrap();
        (dir, path, db)
    }

    #[test]
    fn fresh_migration_is_idempotent() {
        let (_dir, path, db) = temporary_database();
        assert_eq!(db.profile().unwrap(), None);
        drop(db);

        let reopened = Database::open(&path).unwrap();
        let versions = reopened
            .0
            .lock()
            .unwrap()
            .prepare("SELECT version FROM schema_migrations ORDER BY version")
            .unwrap()
            .query_map([], |row| row.get::<_, i64>(0))
            .unwrap()
            .collect::<rusqlite::Result<Vec<_>>>()
            .unwrap();
        assert_eq!(
            versions,
            vec![1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17]
        );
    }

    #[test]
    fn migration_002_upgrades_legacy_profile_without_data_loss() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("legacy.db");
        let mut connection = Connection::open(&path).unwrap();
        migrations::run_registry(&mut connection, &migrations::REGISTRY[..1]).unwrap();
        connection
            .execute(
                "INSERT INTO personal_profile(id,display_name,age,height_cm,weight_kg,goal_type,sex,activity_level,timezone) VALUES(1,'Đạt',30,170,70,'maintain','male','moderate','Asia/Ho_Chi_Minh')",
                [],
            )
            .unwrap();
        connection
            .execute(
                "INSERT INTO profile_history(id,profile_id,snapshot_json) VALUES('legacy',1,?1)",
                [r#"{"displayName":"Đạt","age":30,"heightCm":170.0,"weightKg":70.0,"goalType":"maintain","sex":"male","activityLevel":"moderate","timezone":"Asia/Ho_Chi_Minh"}"#],
            )
            .unwrap();
        drop(connection);

        let database = Database::open(&path).unwrap();
        let profile = database.profile().unwrap().unwrap();
        assert_eq!(profile.calorie_strategy, "suggested");
        assert_eq!(profile.custom_calorie_adjustment, None);
        assert_eq!(database.profile_history(), vec![profile]);
    }

    #[test]
    fn profile_serde_supports_legacy_and_calorie_fields() {
        let legacy = r#"{"displayName":"Đạt","goalType":"maintain","timezone":"Asia/Ho_Chi_Minh"}"#;
        let legacy_profile: Profile = serde_json::from_str(legacy).unwrap();
        assert_eq!(legacy_profile.calorie_strategy, "suggested");
        assert_eq!(legacy_profile.custom_calorie_adjustment, None);

        let mut custom = valid_profile("Đạt");
        custom.calorie_strategy = "custom".into();
        custom.custom_calorie_adjustment = Some(-275.0);
        let json = serde_json::to_string(&custom).unwrap();
        assert!(json.contains(r#""calorieStrategy":"custom""#));
        assert!(json.contains(r#""customCalorieAdjustment":-275.0"#));
        assert_eq!(serde_json::from_str::<Profile>(&json).unwrap(), custom);
    }

    #[test]
    fn save_get_and_update_create_complete_history_snapshots() {
        let (_dir, _path, db) = temporary_database();
        let saved = db.save_profile(valid_profile("  Đạt  ")).unwrap();
        assert_eq!(saved.display_name, "Đạt");
        assert_eq!(db.profile().unwrap(), Some(saved.clone()));

        let mut update = valid_profile("Đạt mới");
        update.calorie_strategy = "custom".into();
        update.custom_calorie_adjustment = Some(-275.0);
        let updated = db.save_profile(update).unwrap();
        assert_eq!(db.profile().unwrap(), Some(updated.clone()));
        assert_eq!(db.profile_history(), vec![saved, updated]);
        let profile_count =
            db.0.lock()
                .unwrap()
                .query_row("SELECT COUNT(*) FROM personal_profile", [], |row| {
                    row.get::<_, i64>(0)
                })
                .unwrap();
        assert_eq!(profile_count, 1);
    }

    #[test]
    fn invalid_save_does_not_change_profile_or_history() {
        let (_dir, _path, db) = temporary_database();
        let original = db.save_profile(valid_profile("Đạt")).unwrap();
        let mut invalid = valid_profile("Không hợp lệ");
        invalid.age = Some(9);

        let error = db.save_profile(invalid).unwrap_err();
        assert_eq!(error.code, "validation_error");
        assert_eq!(db.profile().unwrap(), Some(original));
        assert_eq!(db.history_count(), 1);
    }

    #[test]
    fn history_failure_rolls_back_profile_update() {
        let (_dir, _path, db) = temporary_database();
        let original = db.save_profile(valid_profile("Đạt")).unwrap();
        db.0.lock()
            .unwrap()
            .execute_batch(
                "CREATE TRIGGER reject_profile_history BEFORE INSERT ON profile_history BEGIN SELECT RAISE(ABORT, 'test failure'); END;",
            )
            .unwrap();

        let error = db
            .save_profile(valid_profile("Tên không được lưu"))
            .unwrap_err();
        assert_eq!(error.code, "database_error");
        assert_eq!(db.profile().unwrap(), Some(original));
        assert_eq!(db.history_count(), 1);
    }

    #[test]
    fn validation_matches_calorie_contract() {
        let mut custom = valid_profile("Đạt");
        custom.calorie_strategy = "custom".into();
        assert!(validate(custom.clone()).is_err());
        custom.custom_calorie_adjustment = Some(-1000.0);
        assert_eq!(
            validate(custom.clone()).unwrap().custom_calorie_adjustment,
            Some(-1000.0)
        );
        custom.custom_calorie_adjustment = Some(1000.0);
        assert!(validate(custom.clone()).is_ok());
        custom.custom_calorie_adjustment = Some(1000.1);
        assert!(validate(custom.clone()).is_err());
        custom.custom_calorie_adjustment = Some(f64::NAN);
        assert!(validate(custom).is_err());

        let mut suggested = valid_profile("Đạt");
        suggested.custom_calorie_adjustment = Some(-500.0);
        assert_eq!(validate(suggested).unwrap().custom_calorie_adjustment, None);

        let mut unknown = valid_profile("Đạt");
        unknown.calorie_strategy = "fixed_preset".into();
        assert!(validate(unknown).is_err());
    }

    #[test]
    fn domain_document_save_is_transactional_with_sync_outbox() {
        let (_dir, _path, db) = temporary_database();
        let saved = documents::save(
            &db.0,
            documents::DocumentInput {
                key: "schedule".into(),
                schema_version: 2,
                payload: projection::schedule_fixture("first"),
            },
        )
        .unwrap();
        assert_eq!(saved.record_version, 1);
        assert_eq!(documents::pending_outbox_count(&db.0), 1);
        assert_eq!(documents::get(&db.0, "schedule").unwrap(), Some(saved));

        let updated = documents::save(
            &db.0,
            documents::DocumentInput {
                key: "schedule".into(),
                schema_version: 2,
                payload: projection::schedule_fixture("second"),
            },
        )
        .unwrap();
        assert_eq!(updated.record_version, 2);
        assert_eq!(documents::pending_outbox_count(&db.0), 2);
    }

    #[test]
    fn invalid_domain_document_does_not_write_data_or_outbox() {
        let (_dir, _path, db) = temporary_database();
        let error = documents::save(
            &db.0,
            documents::DocumentInput {
                key: "workouts".into(),
                schema_version: 1,
                payload: serde_json::json!({"not": "an array"}),
            },
        )
        .unwrap_err();
        assert_eq!(error.code, "validation_error");
        assert_eq!(documents::get(&db.0, "workouts").unwrap(), None);
        assert_eq!(documents::pending_outbox_count(&db.0), 0);
    }

    #[test]
    fn profile_fields_cannot_be_omitted() {
        let mut input = valid_profile("Minh");
        input.weight_kg = None;
        assert!(validate(input).is_err());
        let mut input = valid_profile("Minh");
        input.sex = None;
        assert!(validate(input).is_err());
    }

    #[test]
    fn validation_rejects_invalid_profile_values() {
        let mut input = valid_profile("Đạt");
        input.activity_level = Some("extreme".into());
        assert!(validate(input).is_err());

        let mut input = valid_profile("Đạt");
        input.goal_type = "bulk".into();
        assert!(validate(input).is_err());

        let mut input = valid_profile("Đạt");
        input.sex = Some("unknown".into());
        assert!(validate(input).is_err());

        let mut input = valid_profile("Đạt");
        input.height_cm = Some(f64::INFINITY);
        assert!(validate(input).is_err());

        let mut input = valid_profile("Đạt");
        input.timezone = "  ".into();
        assert!(validate(input).is_err());
    }
}

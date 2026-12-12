use crate::CommandError;
use rusqlite::{params, Connection, OptionalExtension, Transaction};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::sync::Mutex;

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub(crate) struct CalorieProposalInput {
    pub(crate) kind: String,
    pub(crate) contract_version: i64,
    pub(crate) adjustment_kcal: i64,
    pub(crate) reason: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct PendingProposal {
    pub(crate) id: String,
    pub(crate) status: String,
    pub(crate) adjustment_kcal: i64,
    pub(crate) reason: String,
    pub(crate) before: Option<f64>,
    pub(crate) idempotency_key: String,
    pub(crate) expires_at_utc: String,
}

struct PolicyContext {
    version: i64,
    goal: String,
    age: i64,
    height_cm: f64,
    weight_kg: f64,
    sex: String,
    activity: String,
    before: Option<f64>,
}

fn context(tx: &Transaction<'_>) -> Result<PolicyContext, CommandError> {
    tx.query_row(
        "SELECT record_version,goal_type,age,height_cm,weight_kg,sex,activity_level,custom_calorie_adjustment FROM personal_profile WHERE id=1",
        [],
        |row| Ok(PolicyContext { version: row.get(0)?, goal: row.get(1)?, age: row.get(2)?, height_cm: row.get(3)?, weight_kg: row.get(4)?, sex: row.get(5)?, activity: row.get(6)?, before: row.get(7)? }),
    ).map_err(|_| CommandError::typed("proposal_policy_rejected", "Hồ sơ chưa đủ dữ liệu để kiểm tra đề xuất"))
}

fn allowed_range(profile: &PolicyContext) -> Result<(i64, i64), CommandError> {
    let factor = match profile.activity.as_str() {
        "sedentary" => 1.2,
        "light" => 1.375,
        "moderate" => 1.55,
        "active" => 1.725,
        "very_active" => 1.9,
        _ => {
            return Err(CommandError::typed(
                "proposal_policy_rejected",
                "Mức vận động không hợp lệ",
            ))
        }
    };
    let sex_offset = match profile.sex.as_str() {
        "male" => 5.0,
        "female" => -161.0,
        _ => {
            return Err(CommandError::typed(
                "proposal_policy_rejected",
                "Giới tính sinh học không hợp lệ",
            ))
        }
    };
    let tdee = (10.0 * profile.weight_kg + 6.25 * profile.height_cm - 5.0 * profile.age as f64
        + sex_offset)
        * factor;
    if matches!(profile.goal.as_str(), "maintain" | "endurance") {
        return Ok((0, 0));
    }
    let low = ((tdee * 0.1).min(500.0) / 25.0).round() as i64 * 25;
    let high = ((tdee * 0.2).min(750.0) / 25.0).round() as i64 * 25;
    match profile.goal.as_str() {
        "weight_loss" => Ok((-high, -low)),
        "muscle_gain" => Ok((low, high)),
        _ => Err(CommandError::typed(
            "proposal_policy_rejected",
            "Mục tiêu không hợp lệ",
        )),
    }
}

fn validate(
    input: &mut CalorieProposalInput,
    profile: &PolicyContext,
) -> Result<Value, CommandError> {
    input.reason = input.reason.trim().to_owned();
    if input.kind != "calorie_adjustment"
        || input.contract_version != 1
        || input.reason.is_empty()
        || input.reason.chars().count() > 500
    {
        return Err(CommandError::typed(
            "proposal_schema_invalid",
            "Đề xuất không đúng contract v1",
        ));
    }
    let (minimum, maximum) = allowed_range(profile)?;
    if input.adjustment_kcal < minimum || input.adjustment_kcal > maximum {
        return Err(CommandError::typed(
            "proposal_policy_rejected",
            "Mức điều chỉnh nằm ngoài policy local",
        ));
    }
    Ok(json!({"minimum": minimum, "maximum": maximum, "accepted": true}))
}

pub(crate) fn create(
    connection: &Mutex<Connection>,
    mut input: CalorieProposalInput,
) -> Result<PendingProposal, CommandError> {
    let mut connection = connection.lock().map_err(|_| CommandError::database())?;
    let tx = connection
        .transaction()
        .map_err(|_| CommandError::database())?;
    let profile = context(&tx)?;
    let policy = validate(&mut input, &profile)?;
    let proposal_json = serde_json::to_string(&input).map_err(|_| CommandError::database())?;
    let input_hash = format!(
        "{:x}",
        Sha256::digest(format!("{}:{}", profile.version, proposal_json).as_bytes())
    );
    let id = uuid::Uuid::new_v4().to_string();
    let idempotency_key = uuid::Uuid::new_v4().to_string();
    tx.execute(
        "INSERT INTO assistant_proposals(id,kind,contract_version,status,input_hash,base_record_version,proposal_json,policy_json,idempotency_key,expires_at_utc) VALUES(?1,'calorie_adjustment',1,'pending',?2,?3,?4,?5,?6,datetime('now','+15 minutes'))",
        params![id, input_hash, profile.version, proposal_json, policy.to_string(), idempotency_key],
    ).map_err(|_| CommandError::database())?;
    let expires_at_utc = tx
        .query_row(
            "SELECT expires_at_utc FROM assistant_proposals WHERE id=?1",
            [&id],
            |row| row.get(0),
        )
        .map_err(|_| CommandError::database())?;
    tx.commit().map_err(|_| CommandError::database())?;
    Ok(PendingProposal {
        id,
        status: "pending".into(),
        adjustment_kcal: input.adjustment_kcal,
        reason: input.reason,
        before: profile.before,
        idempotency_key,
        expires_at_utc,
    })
}

fn proposal(tx: &Transaction<'_>, id: &str) -> Result<(String, i64, String, String), CommandError> {
    tx.query_row(
        "SELECT status,base_record_version,proposal_json,idempotency_key FROM assistant_proposals WHERE id=?1",
        [id], |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?)),
    ).optional().map_err(|_| CommandError::database())?
        .ok_or_else(|| CommandError::validation("Không tìm thấy đề xuất"))
}

pub(crate) fn confirm(
    connection: &Mutex<Connection>,
    id: &str,
    key: &str,
) -> Result<CalorieProposalInput, CommandError> {
    let mut connection = connection.lock().map_err(|_| CommandError::database())?;
    let tx = connection
        .transaction()
        .map_err(|_| CommandError::database())?;
    let (status, base_version, proposal_json, stored_key) = proposal(&tx, id)?;
    if stored_key != key {
        return Err(CommandError::validation("Idempotency key không hợp lệ"));
    }
    let input: CalorieProposalInput = serde_json::from_str(&proposal_json).map_err(|_| {
        CommandError::typed("proposal_schema_invalid", "Đề xuất đã lưu không hợp lệ")
    })?;
    if status == "confirmed" {
        return Ok(input);
    }
    if status != "pending" {
        return Err(CommandError::validation(
            "Đề xuất không còn ở trạng thái pending",
        ));
    }
    let expired: bool = tx
        .query_row(
            "SELECT expires_at_utc <= CURRENT_TIMESTAMP FROM assistant_proposals WHERE id=?1",
            [id],
            |row| row.get(0),
        )
        .map_err(|_| CommandError::database())?;
    if expired {
        tx.execute("UPDATE assistant_proposals SET status='expired',resolved_at_utc=CURRENT_TIMESTAMP WHERE id=?1", [id]).map_err(|_| CommandError::database())?;
        tx.commit().map_err(|_| CommandError::database())?;
        return Err(CommandError::typed(
            "proposal_expired",
            "Đề xuất đã hết hạn",
        ));
    }
    let profile = context(&tx)?;
    if profile.version != base_version {
        tx.execute("UPDATE assistant_proposals SET status='conflicted',resolved_at_utc=CURRENT_TIMESTAMP WHERE id=?1", [id]).map_err(|_| CommandError::database())?;
        tx.commit().map_err(|_| CommandError::database())?;
        return Err(CommandError::typed(
            "proposal_conflict",
            "Hồ sơ đã thay đổi; cần tạo preview mới",
        ));
    }
    let mut checked = input.clone();
    validate(&mut checked, &profile)?;
    tx.execute("UPDATE personal_profile SET calorie_strategy='custom',custom_calorie_adjustment=?1,record_version=record_version+1,updated_at=CURRENT_TIMESTAMP WHERE id=1 AND record_version=?2", params![checked.adjustment_kcal, base_version]).map_err(|_| CommandError::database())?;
    let snapshot: String = tx.query_row("SELECT json_object('displayName',display_name,'age',age,'heightCm',height_cm,'weightKg',weight_kg,'goalType',goal_type,'sex',sex,'activityLevel',activity_level,'calorieStrategy',calorie_strategy,'customCalorieAdjustment',custom_calorie_adjustment,'timezone',timezone) FROM personal_profile WHERE id=1", [], |row| row.get(0)).map_err(|_| CommandError::database())?;
    tx.execute(
        "INSERT INTO profile_history(id,profile_id,snapshot_json) VALUES(?1,1,?2)",
        params![uuid::Uuid::new_v4().to_string(), snapshot],
    )
    .map_err(|_| CommandError::database())?;
    tx.execute("INSERT INTO sync_outbox(change_id,entity_type,entity_id,operation,record_version,payload_json) VALUES(?1,'profile','singleton','upsert',?2,?3)", params![uuid::Uuid::new_v4().to_string(), base_version + 1, snapshot]).map_err(|_| CommandError::database())?;
    tx.execute("UPDATE assistant_proposals SET status='confirmed',resolved_at_utc=CURRENT_TIMESTAMP WHERE id=?1", [id]).map_err(|_| CommandError::database())?;
    tx.commit().map_err(|_| CommandError::database())?;
    Ok(checked)
}

pub(crate) fn reject(connection: &Mutex<Connection>, id: &str) -> Result<(), CommandError> {
    let connection = connection.lock().map_err(|_| CommandError::database())?;
    let changed = connection.execute("UPDATE assistant_proposals SET status='rejected',resolved_at_utc=CURRENT_TIMESTAMP WHERE id=?1 AND status='pending'", [id]).map_err(|_| CommandError::database())?;
    if changed == 0 {
        return Err(CommandError::validation(
            "Đề xuất không còn ở trạng thái pending",
        ));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::migrations;

    fn connection() -> Mutex<Connection> {
        let mut connection = Connection::open_in_memory().unwrap();
        migrations::run(&mut connection).unwrap();
        connection.execute("INSERT INTO personal_profile(id,display_name,age,height_cm,weight_kg,goal_type,sex,activity_level,calorie_strategy,timezone) VALUES(1,'Đạt',30,170,70,'weight_loss','male','moderate','suggested','Asia/Ho_Chi_Minh')", []).unwrap();
        Mutex::new(connection)
    }

    fn input() -> CalorieProposalInput {
        CalorieProposalInput {
            kind: "calorie_adjustment".into(),
            contract_version: 1,
            adjustment_kcal: -300,
            reason: "  Hợp lệ  ".into(),
        }
    }

    fn policy(goal: &str, sex: &str, activity: &str) -> PolicyContext {
        PolicyContext {
            version: 0,
            goal: goal.into(),
            age: 30,
            height_cm: 170.0,
            weight_kg: 70.0,
            sex: sex.into(),
            activity: activity.into(),
            before: None,
        }
    }

    #[test]
    fn policy_covers_supported_factors_goals_and_invalid_profile_values() {
        for activity in ["sedentary", "light", "moderate", "active", "very_active"] {
            assert!(allowed_range(&policy("weight_loss", "female", activity)).is_ok());
            assert!(allowed_range(&policy("muscle_gain", "male", activity)).is_ok());
        }
        assert_eq!(
            allowed_range(&policy("maintain", "male", "moderate")).unwrap(),
            (0, 0)
        );
        assert_eq!(
            allowed_range(&policy("endurance", "female", "light")).unwrap(),
            (0, 0)
        );
        assert_eq!(
            allowed_range(&policy("weight_loss", "male", "unknown"))
                .unwrap_err()
                .code,
            "proposal_policy_rejected"
        );
        assert_eq!(
            allowed_range(&policy("weight_loss", "unknown", "moderate"))
                .unwrap_err()
                .code,
            "proposal_policy_rejected"
        );
        assert_eq!(
            allowed_range(&policy("unknown", "male", "moderate"))
                .unwrap_err()
                .code,
            "proposal_policy_rejected"
        );
    }

    #[test]
    fn schema_and_policy_reject_malformed_or_disallowed_proposals() {
        let profile = policy("weight_loss", "male", "moderate");
        for mut invalid in [
            CalorieProposalInput {
                kind: "other".into(),
                ..input()
            },
            CalorieProposalInput {
                contract_version: 2,
                ..input()
            },
            CalorieProposalInput {
                reason: " ".into(),
                ..input()
            },
            CalorieProposalInput {
                reason: "x".repeat(501),
                ..input()
            },
        ] {
            assert_eq!(
                validate(&mut invalid, &profile).unwrap_err().code,
                "proposal_schema_invalid"
            );
        }
        let mut out_of_range = CalorieProposalInput {
            adjustment_kcal: 300,
            ..input()
        };
        assert_eq!(
            validate(&mut out_of_range, &profile).unwrap_err().code,
            "proposal_policy_rejected"
        );
        let mut valid = input();
        assert!(validate(&mut valid, &profile).is_ok());
        assert_eq!(valid.reason, "Hợp lệ");
    }

    #[test]
    fn proposal_lookup_key_expiry_and_corrupt_storage_return_typed_errors() {
        let connection = connection();
        assert_eq!(
            confirm(&connection, "missing", "missing").unwrap_err().code,
            "validation_error"
        );
        assert_eq!(
            reject(&connection, "missing").unwrap_err().code,
            "validation_error"
        );

        let pending = create(&connection, input()).unwrap();
        assert_eq!(
            confirm(&connection, &pending.id, "wrong-key")
                .unwrap_err()
                .code,
            "validation_error"
        );
        connection
            .lock()
            .unwrap()
            .execute(
                "UPDATE assistant_proposals SET expires_at_utc='2000-01-01 00:00:00' WHERE id=?1",
                [&pending.id],
            )
            .unwrap();
        assert_eq!(
            confirm(&connection, &pending.id, &pending.idempotency_key)
                .unwrap_err()
                .code,
            "proposal_expired"
        );
        assert_eq!(
            reject(&connection, &pending.id).unwrap_err().code,
            "validation_error"
        );

        let corrupt = create(&connection, input()).unwrap();
        connection
            .lock()
            .unwrap()
            .execute(
                "UPDATE assistant_proposals SET proposal_json='not-json' WHERE id=?1",
                [&corrupt.id],
            )
            .unwrap();
        assert_eq!(
            confirm(&connection, &corrupt.id, &corrupt.idempotency_key)
                .unwrap_err()
                .code,
            "proposal_schema_invalid"
        );
    }

    #[test]
    fn create_requires_a_complete_profile() {
        let mut empty = Connection::open_in_memory().unwrap();
        migrations::run(&mut empty).unwrap();
        assert_eq!(
            create(&Mutex::new(empty), input()).unwrap_err().code,
            "proposal_policy_rejected"
        );
    }
}

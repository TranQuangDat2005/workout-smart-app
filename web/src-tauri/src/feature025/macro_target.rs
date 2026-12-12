use std::sync::Mutex;

use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

use crate::CommandError;

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct SetTargetInput {
    effective_local_date: String,
    timezone: String,
    tdee_mcal: String,
    adjustment_mcal: String,
    p_bp: i64,
    c_bp: i64,
    f_bp: i64,
    feature024_ref: String,
    confirmed_at: String,
    operation_id: String,
    idempotency_key: String,
    payload_version: i64,
}

#[derive(Debug, Clone, Deserialize, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct TargetRevision {
    pub(crate) id: String,
    pub(crate) effective_local_date: String,
    pub(crate) timezone: String,
    pub(crate) sequence: i64,
    pub(crate) tdee_mcal: String,
    pub(crate) adjustment_mcal: String,
    pub(crate) target_mcal: String,
    pub(crate) p_bp: i64,
    pub(crate) c_bp: i64,
    pub(crate) f_bp: i64,
    pub(crate) protein_mg: String,
    pub(crate) carb_mg: String,
    pub(crate) fat_mg: String,
    pub(crate) feature024_ref: String,
    pub(crate) confirmed_at: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) struct Totals {
    pub(crate) energy_mcal: i64,
    pub(crate) protein_mg: i64,
    pub(crate) carb_mg: i64,
    pub(crate) fat_mg: i64,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) struct Progress {
    pub(crate) remaining: Totals,
    pub(crate) over: Totals,
    pub(crate) forecast: Totals,
}

fn integer(value: &str, field: &str, positive: bool) -> Result<i64, CommandError> {
    if value.is_empty() || value.starts_with('+') || (value.len() > 1 && value.starts_with('0')) {
        return Err(CommandError::validation(format!("{field} không hợp lệ")));
    }
    let parsed = value
        .parse::<i64>()
        .map_err(|_| CommandError::validation(format!("{field} không hợp lệ")))?;
    if positive && parsed <= 0 {
        return Err(CommandError::validation(format!("{field} phải lớn hơn 0")));
    }
    Ok(parsed)
}

fn valid_date(value: &str) -> bool {
    let bytes = value.as_bytes();
    bytes.len() == 10
        && bytes[4] == b'-'
        && bytes[7] == b'-'
        && bytes
            .iter()
            .enumerate()
            .all(|(index, value)| matches!(index, 4 | 7) || value.is_ascii_digit())
}

fn validate_text(value: &str, field: &str) -> Result<(), CommandError> {
    if value.trim().is_empty() || value.chars().any(char::is_control) {
        Err(CommandError::validation(format!("{field} không hợp lệ")))
    } else {
        Ok(())
    }
}

fn rounded_ratio(value: i64, numerator: i64, denominator: i64) -> Result<i64, CommandError> {
    let product = i128::from(value)
        .checked_mul(i128::from(numerator))
        .ok_or_else(|| CommandError::validation("Giá trị macro vượt giới hạn"))?;
    let denominator = i128::from(denominator);
    let quotient = product / denominator;
    let remainder = product % denominator;
    let rounded = if remainder.abs() * 2 >= denominator.abs() {
        quotient + remainder.signum() * denominator.signum()
    } else {
        quotient
    };
    i64::try_from(rounded).map_err(|_| CommandError::validation("Giá trị macro vượt giới hạn"))
}

fn macro_mg(target_mcal: i64, bp: i64, kcal_per_gram: i64) -> Result<i64, CommandError> {
    let energy = rounded_ratio(target_mcal, bp, 10_000)?;
    rounded_ratio(energy, 1, kcal_per_gram)
}

fn canonical_hash(input: &SetTargetInput) -> Result<String, CommandError> {
    let bytes = serde_json::to_vec(input).map_err(|_| CommandError::database())?;
    Ok(format!("{:x}", Sha256::digest(bytes)))
}

pub(crate) fn progress(
    target: Totals,
    planned_remaining: Totals,
    eaten: Totals,
) -> Result<Progress, CommandError> {
    let remaining = |target: i64, eaten: i64| target.saturating_sub(eaten).max(0);
    let over = |target: i64, eaten: i64| eaten.saturating_sub(target).max(0);
    let forecast = |eaten: i64, planned: i64| {
        eaten
            .checked_add(planned)
            .ok_or_else(|| CommandError::validation("Forecast vượt giới hạn"))
    };
    Ok(Progress {
        remaining: Totals {
            energy_mcal: remaining(target.energy_mcal, eaten.energy_mcal),
            protein_mg: remaining(target.protein_mg, eaten.protein_mg),
            carb_mg: remaining(target.carb_mg, eaten.carb_mg),
            fat_mg: remaining(target.fat_mg, eaten.fat_mg),
        },
        over: Totals {
            energy_mcal: over(target.energy_mcal, eaten.energy_mcal),
            protein_mg: over(target.protein_mg, eaten.protein_mg),
            carb_mg: over(target.carb_mg, eaten.carb_mg),
            fat_mg: over(target.fat_mg, eaten.fat_mg),
        },
        forecast: Totals {
            energy_mcal: forecast(eaten.energy_mcal, planned_remaining.energy_mcal)?,
            protein_mg: forecast(eaten.protein_mg, planned_remaining.protein_mg)?,
            carb_mg: forecast(eaten.carb_mg, planned_remaining.carb_mg)?,
            fat_mg: forecast(eaten.fat_mg, planned_remaining.fat_mg)?,
        },
    })
}

fn from_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<TargetRevision> {
    let target: i64 = row.get(6)?;
    let p: i64 = row.get(7)?;
    let c: i64 = row.get(8)?;
    let f: i64 = row.get(9)?;
    let protein = macro_mg(target, p, 4).map_err(|_| rusqlite::Error::InvalidQuery)?;
    let carb = macro_mg(target, c, 4).map_err(|_| rusqlite::Error::InvalidQuery)?;
    let fat = macro_mg(target, f, 9).map_err(|_| rusqlite::Error::InvalidQuery)?;
    Ok(TargetRevision {
        id: row.get(0)?,
        effective_local_date: row.get(1)?,
        timezone: row.get(2)?,
        sequence: row.get(3)?,
        tdee_mcal: row.get::<_, i64>(4)?.to_string(),
        adjustment_mcal: row.get::<_, i64>(5)?.to_string(),
        target_mcal: target.to_string(),
        p_bp: p,
        c_bp: c,
        f_bp: f,
        protein_mg: protein.to_string(),
        carb_mg: carb.to_string(),
        fat_mg: fat.to_string(),
        feature024_ref: row.get(10)?,
        confirmed_at: row.get(11)?,
    })
}

pub(crate) fn effective(
    connection: &Mutex<Connection>,
    local_date: &str,
) -> Result<Option<TargetRevision>, CommandError> {
    if !valid_date(local_date) {
        return Err(CommandError::validation("Ngày mục tiêu không hợp lệ"));
    }
    let connection = connection.lock().map_err(|_| CommandError::database())?;
    connection.query_row(
        "SELECT id,effective_local_date,timezone,sequence,tdee_mcal,adjustment_mcal,target_mcal,
         p_bp,c_bp,f_bp,feature024_ref,confirmed_at FROM f025_target_revision
         WHERE profile_id='local' AND effective_local_date<=?1
         ORDER BY effective_local_date DESC,sequence DESC LIMIT 1",
        [local_date], from_row,
    ).optional().map_err(|_| CommandError::database())
}

pub(crate) fn set(
    connection: &Mutex<Connection>,
    input: SetTargetInput,
) -> Result<TargetRevision, CommandError> {
    if !valid_date(&input.effective_local_date) {
        return Err(CommandError::validation("Ngày mục tiêu không hợp lệ"));
    }
    validate_text(&input.timezone, "Múi giờ")?;
    validate_text(&input.feature024_ref, "Tham chiếu Feature 024")?;
    validate_text(&input.confirmed_at, "Thời điểm xác nhận")?;
    validate_text(&input.operation_id, "Operation ID")?;
    validate_text(&input.idempotency_key, "Idempotency key")?;
    if input.payload_version != 1 {
        return Err(CommandError::typed(
            "unsupported_payload",
            "Phiên bản target chưa hỗ trợ",
        ));
    }
    if input.p_bp < 0
        || input.c_bp < 0
        || input.f_bp < 0
        || input.p_bp + input.c_bp + input.f_bp != 10_000
    {
        return Err(CommandError::validation("Tỷ lệ P/C/F phải có tổng 100%"));
    }
    let tdee = integer(&input.tdee_mcal, "TDEE", true)?;
    let adjustment = integer(&input.adjustment_mcal, "Điều chỉnh", false)?;
    let target = tdee
        .checked_add(adjustment)
        .filter(|value| *value > 0)
        .ok_or_else(|| CommandError::validation("Mục tiêu năng lượng không hợp lệ"))?;
    let hash = canonical_hash(&input)?;
    let mut connection = connection.lock().map_err(|_| CommandError::database())?;
    let tx = connection
        .transaction()
        .map_err(|_| CommandError::database())?;
    let receipt = tx
        .query_row(
            "SELECT payload_hash,result_json FROM f025_mutation_receipt WHERE idempotency_key=?1",
            [&input.idempotency_key],
            |row| Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?)),
        )
        .optional()
        .map_err(|_| CommandError::database())?;
    if let Some((existing, result)) = receipt {
        if existing != hash {
            return Err(CommandError::typed(
                "idempotency_conflict",
                "Idempotency key đã dùng với payload khác",
            ));
        }
        return serde_json::from_str(&result).map_err(|_| CommandError::database());
    }
    let sequence = tx.query_row(
        "SELECT COALESCE(MAX(sequence),0)+1 FROM f025_target_revision WHERE profile_id='local' AND effective_local_date=?1",
        [&input.effective_local_date], |row| row.get::<_, i64>(0),
    ).map_err(|_| CommandError::database())?;
    let id = uuid::Uuid::new_v4().to_string();
    tx.execute(
        "INSERT INTO f025_target_revision(id,profile_id,effective_local_date,timezone,sequence,tdee_mcal,
         adjustment_mcal,target_mcal,p_bp,c_bp,f_bp,feature024_ref,confirmed_at)
         VALUES(?1,'local',?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12)",
        params![id,input.effective_local_date,input.timezone,sequence,tdee,adjustment,target,
            input.p_bp,input.c_bp,input.f_bp,input.feature024_ref,input.confirmed_at],
    ).map_err(|_| CommandError::database())?;
    let result = TargetRevision {
        id: id.clone(),
        effective_local_date: input.effective_local_date.clone(),
        timezone: input.timezone.clone(),
        sequence,
        tdee_mcal: tdee.to_string(),
        adjustment_mcal: adjustment.to_string(),
        target_mcal: target.to_string(),
        p_bp: input.p_bp,
        c_bp: input.c_bp,
        f_bp: input.f_bp,
        protein_mg: macro_mg(target, input.p_bp, 4)?.to_string(),
        carb_mg: macro_mg(target, input.c_bp, 4)?.to_string(),
        fat_mg: macro_mg(target, input.f_bp, 9)?.to_string(),
        feature024_ref: input.feature024_ref.clone(),
        confirmed_at: input.confirmed_at.clone(),
    };
    let payload = serde_json::to_value(&result).map_err(|_| CommandError::database())?;
    crate::sync::repository::enqueue_entity(
        &tx,
        "f025_target",
        &id,
        sequence,
        "upsert",
        Some(&payload),
    )?;
    let encoded = serde_json::to_string(&result).map_err(|_| CommandError::database())?;
    tx.execute(
        "INSERT INTO f025_mutation_receipt(idempotency_key,operation_id,operation_type,payload_hash,result_json)
         VALUES(?1,?2,'target_set',?3,?4)", params![input.idempotency_key,input.operation_id,hash,encoded],
    ).map_err(|_| CommandError::database())?;
    tx.commit().map_err(|_| CommandError::database())?;
    Ok(result)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::migrations;

    fn db() -> Mutex<Connection> {
        let mut c = Connection::open_in_memory().unwrap();
        c.pragma_update(None, "foreign_keys", "ON").unwrap();
        migrations::run(&mut c).unwrap();
        Mutex::new(c)
    }
    fn input(date: &str, key: &str) -> SetTargetInput {
        SetTargetInput {
            effective_local_date: date.into(),
            timezone: "Asia/Ho_Chi_Minh".into(),
            tdee_mcal: "2000000".into(),
            adjustment_mcal: "-200000".into(),
            p_bp: 3000,
            c_bp: 4000,
            f_bp: 3000,
            feature024_ref: "profile-rev-1".into(),
            confirmed_at: "2026-11-23T00:00:00Z".into(),
            operation_id: format!("op-{key}"),
            idempotency_key: key.into(),
            payload_version: 1,
        }
    }

    #[test]
    fn fixed_point_target_and_effective_history_do_not_use_hard_coded_ratios() {
        let db = db();
        let first = set(&db, input("2026-11-01", "one")).unwrap();
        assert_eq!(
            (
                first.target_mcal.as_str(),
                first.protein_mg.as_str(),
                first.carb_mg.as_str(),
                first.fat_mg.as_str()
            ),
            ("1800000", "135000", "180000", "60000")
        );
        let mut second = input("2026-11-20", "two");
        second.p_bp = 2500;
        second.c_bp = 5000;
        second.f_bp = 2500;
        let second = set(&db, second).unwrap();
        assert_eq!(effective(&db, "2026-11-19").unwrap(), Some(first));
        assert_eq!(effective(&db, "2026-11-23").unwrap(), Some(second));
    }

    #[test]
    fn macro_ratios_receipt_and_target_boundaries_are_enforced() {
        let db = db();
        let first = set(&db, input("2026-11-23", "same")).unwrap();
        assert_eq!(set(&db, input("2026-11-23", "same")).unwrap(), first);
        let mut changed = input("2026-11-23", "same");
        changed.p_bp = 1;
        changed.c_bp = 1;
        changed.f_bp = 1;
        assert_eq!(set(&db, changed).unwrap_err().code, "validation_error");
        let mut negative = input("2026-11-23", "negative");
        negative.adjustment_mcal = "-3000000".into();
        assert_eq!(set(&db, negative).unwrap_err().code, "validation_error");
    }

    #[test]
    fn progress_separates_remaining_over_and_forecast_without_netting() {
        let target = Totals {
            energy_mcal: 2000,
            protein_mg: 100,
            carb_mg: 200,
            fat_mg: 50,
        };
        let eaten = Totals {
            energy_mcal: 2200,
            protein_mg: 90,
            carb_mg: 210,
            fat_mg: 40,
        };
        let planned = Totals {
            energy_mcal: 300,
            protein_mg: 20,
            carb_mg: 30,
            fat_mg: 10,
        };
        let value = progress(target, planned, eaten).unwrap();
        assert_eq!(
            value.remaining,
            Totals {
                energy_mcal: 0,
                protein_mg: 10,
                carb_mg: 0,
                fat_mg: 10
            }
        );
        assert_eq!(
            value.over,
            Totals {
                energy_mcal: 200,
                protein_mg: 0,
                carb_mg: 10,
                fat_mg: 0
            }
        );
        assert_eq!(
            value.forecast,
            Totals {
                energy_mcal: 2500,
                protein_mg: 110,
                carb_mg: 240,
                fat_mg: 50
            }
        );
    }
}

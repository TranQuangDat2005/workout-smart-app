use std::sync::Mutex;

use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};

use crate::CommandError;

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct AdjustPantryInput {
    item_id: Option<String>,
    food_id: String,
    delta_mg: String,
    expected_revision: Option<i64>,
    operation_id: String,
    idempotency_key: String,
    payload_version: i64,
    expires_on: Option<String>,
    location: Option<String>,
}

#[derive(Debug, Clone, Deserialize, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct PantryItem {
    pub(crate) item_id: String,
    pub(crate) food_id: String,
    pub(crate) stock_mg: String,
    pub(crate) revision: i64,
    pub(crate) expires_on: Option<String>,
    pub(crate) location: Option<String>,
}

fn validate_text(value: &str, label: &str) -> Result<(), CommandError> {
    if value.trim().is_empty() || value.chars().any(char::is_control) {
        Err(CommandError::validation(format!("{label} không hợp lệ")))
    } else {
        Ok(())
    }
}

fn parse_delta(value: &str) -> Result<i64, CommandError> {
    if value.is_empty() || value == "0" || value.starts_with('+') || value.starts_with("-0") {
        return Err(CommandError::validation("Thay đổi tồn kho không hợp lệ"));
    }
    value
        .parse::<i64>()
        .map_err(|_| CommandError::validation("Thay đổi tồn kho không hợp lệ"))
}

fn valid_date(value: &str) -> bool {
    let bytes = value.as_bytes();
    bytes.len() == 10
        && bytes[4] == b'-'
        && bytes[7] == b'-'
        && bytes
            .iter()
            .enumerate()
            .all(|(index, byte)| matches!(index, 4 | 7) || byte.is_ascii_digit())
}

fn canonical_hash(input: &AdjustPantryInput) -> Result<String, CommandError> {
    let bytes = serde_json::to_vec(input).map_err(|_| CommandError::database())?;
    Ok(format!("{:x}", Sha256::digest(bytes)))
}

fn metadata(
    expires_on: &Option<String>,
    location: &Option<String>,
) -> Result<String, CommandError> {
    if expires_on
        .as_deref()
        .is_some_and(|value| !valid_date(value))
    {
        return Err(CommandError::validation("Hạn dùng không hợp lệ"));
    }
    if let Some(value) = location {
        validate_text(value, "Vị trí")?;
    }
    serde_json::to_string(&json!({"expiresOn":expires_on,"location":location}))
        .map_err(|_| CommandError::database())
}

fn decode_metadata(raw: &str) -> (Option<String>, Option<String>) {
    let value: Value = serde_json::from_str(raw).unwrap_or_else(|_| json!({}));
    (
        value
            .get("expiresOn")
            .and_then(Value::as_str)
            .map(str::to_owned),
        value
            .get("location")
            .and_then(Value::as_str)
            .map(str::to_owned),
    )
}

fn row(connection: &Connection, item_id: &str) -> Result<Option<PantryItem>, CommandError> {
    connection
        .query_row(
            "SELECT id,food_id,stock_mg,revision,legacy_meta_json FROM f025_pantry_item WHERE id=?1",
            [item_id],
            |row| {
                let raw: String = row.get(4)?;
                let (expires_on, location) = decode_metadata(&raw);
                Ok(PantryItem {
                    item_id: row.get(0)?,
                    food_id: row.get(1)?,
                    stock_mg: row.get::<_, i64>(2)?.to_string(),
                    revision: row.get(3)?,
                    expires_on,
                    location,
                })
            },
        )
        .optional()
        .map_err(|_| CommandError::database())
}

pub(crate) fn list(connection: &Mutex<Connection>) -> Result<Vec<PantryItem>, CommandError> {
    let connection = connection.lock().map_err(|_| CommandError::database())?;
    let mut statement = connection
        .prepare("SELECT id FROM f025_pantry_item WHERE profile_id='local' ORDER BY updated_at,id")
        .map_err(|_| CommandError::database())?;
    let ids = statement
        .query_map([], |row| row.get::<_, String>(0))
        .map_err(|_| CommandError::database())?
        .collect::<rusqlite::Result<Vec<_>>>()
        .map_err(|_| CommandError::database())?;
    ids.into_iter()
        .map(|id| row(&connection, &id)?.ok_or_else(CommandError::database))
        .collect()
}

pub(crate) fn adjust(
    connection: &Mutex<Connection>,
    input: AdjustPantryInput,
) -> Result<PantryItem, CommandError> {
    validate_text(&input.food_id, "FoodReference")?;
    validate_text(&input.operation_id, "Operation ID")?;
    validate_text(&input.idempotency_key, "Idempotency key")?;
    if input.payload_version != 1 {
        return Err(CommandError::typed(
            "unsupported_payload",
            "Phiên bản pantry mutation chưa được hỗ trợ",
        ));
    }
    let delta = parse_delta(&input.delta_mg)?;
    let payload_hash = canonical_hash(&input)?;
    let meta = metadata(&input.expires_on, &input.location)?;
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
    if let Some((existing_hash, result)) = receipt {
        if existing_hash != payload_hash {
            return Err(CommandError::typed(
                "idempotency_conflict",
                "Idempotency key đã được dùng với payload khác",
            ));
        }
        return serde_json::from_str(&result).map_err(|_| CommandError::database());
    }
    let existing = tx
        .query_row(
            "SELECT id,stock_mg,revision FROM f025_pantry_item
             WHERE profile_id='local' AND food_id=?1",
            [&input.food_id],
            |row| {
                Ok((
                    row.get::<_, String>(0)?,
                    row.get::<_, i64>(1)?,
                    row.get::<_, i64>(2)?,
                ))
            },
        )
        .optional()
        .map_err(|_| CommandError::database())?;
    let (item_id, current, revision) = match existing {
        Some((id, stock, revision)) => {
            if input.item_id.as_deref().is_some_and(|value| value != id)
                || input.expected_revision != Some(revision)
            {
                return Err(CommandError::typed(
                    "revision_conflict",
                    "Tồn kho đã thay đổi",
                ));
            }
            (id, stock, revision)
        }
        None => {
            if input.expected_revision.is_some() || delta < 0 {
                return Err(CommandError::typed(
                    "not_found",
                    "Chưa có thực phẩm trong kho",
                ));
            }
            let exists = tx
                .query_row(
                    "SELECT EXISTS(SELECT 1 FROM f025_food WHERE id=?1 AND archived_at IS NULL)",
                    [&input.food_id],
                    |row| row.get::<_, bool>(0),
                )
                .map_err(|_| CommandError::database())?;
            if !exists {
                return Err(CommandError::typed(
                    "not_found",
                    "FoodReference không tồn tại",
                ));
            }
            (
                input
                    .item_id
                    .clone()
                    .unwrap_or_else(|| uuid::Uuid::new_v4().to_string()),
                0,
                0,
            )
        }
    };
    let balance = current
        .checked_add(delta)
        .ok_or_else(|| CommandError::validation("Tồn kho vượt giới hạn"))?;
    if balance < 0 {
        return Err(CommandError::typed(
            "insufficient_stock",
            "Không đủ tồn kho",
        ));
    }
    let next_revision = revision + 1;
    if revision == 0 {
        tx.execute(
            "INSERT INTO f025_pantry_item(id,profile_id,food_id,stock_mg,revision,legacy_meta_json)
             VALUES(?1,'local',?2,?3,1,?4)",
            params![item_id, input.food_id, balance, meta],
        )
        .map_err(|_| CommandError::database())?;
    } else {
        let changed = tx
            .execute(
                "UPDATE f025_pantry_item SET stock_mg=?3,revision=?4,legacy_meta_json=?5,updated_at=CURRENT_TIMESTAMP
                 WHERE id=?1 AND revision=?2",
                params![item_id, revision, balance, next_revision, meta],
            )
            .map_err(|_| CommandError::database())?;
        if changed != 1 {
            return Err(CommandError::typed(
                "revision_conflict",
                "Tồn kho đã thay đổi",
            ));
        }
    }
    tx.execute(
        "INSERT INTO f025_pantry_movement(id,pantry_item_id,operation_id,delta_mg,balance_after_mg,reason)
         VALUES(?1,?2,?3,?4,?5,'adjustment')",
        params![uuid::Uuid::new_v4().to_string(), item_id, input.operation_id, delta, balance],
    )
    .map_err(|_| CommandError::database())?;
    let result = PantryItem {
        item_id: item_id.clone(),
        food_id: input.food_id.clone(),
        stock_mg: balance.to_string(),
        revision: next_revision,
        expires_on: input.expires_on.clone(),
        location: input.location.clone(),
    };
    let payload = serde_json::to_value(&result).map_err(|_| CommandError::database())?;
    crate::sync::repository::enqueue_entity(
        &tx,
        "f025_pantry",
        &item_id,
        next_revision,
        "upsert",
        Some(&payload),
    )?;
    let encoded = serde_json::to_string(&result).map_err(|_| CommandError::database())?;
    tx.execute(
        "INSERT INTO f025_mutation_receipt(idempotency_key,operation_id,operation_type,payload_hash,result_json)
         VALUES(?1,?2,'pantry_adjust',?3,?4)",
        params![input.idempotency_key, input.operation_id, payload_hash, encoded],
    )
    .map_err(|_| CommandError::database())?;
    tx.commit().map_err(|_| CommandError::database())?;
    Ok(result)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{feature025::food_repository, migrations};

    fn database() -> Mutex<Connection> {
        let mut connection = Connection::open_in_memory().unwrap();
        connection
            .pragma_update(None, "foreign_keys", "ON")
            .unwrap();
        migrations::run(&mut connection).unwrap();
        connection
            .execute(
                "INSERT INTO f025_food(id,profile_id) VALUES('food','local')",
                [],
            )
            .unwrap();
        connection.execute("INSERT INTO f025_food_version(food_id,version,name,base_mg,provenance,verification) VALUES('food',1,'Food',100000,'user','needs_input')", []).unwrap();
        Mutex::new(connection)
    }

    fn input(delta: &str, key: &str, revision: Option<i64>) -> AdjustPantryInput {
        AdjustPantryInput {
            item_id: Some("item".into()),
            food_id: "food".into(),
            delta_mg: delta.into(),
            expected_revision: revision,
            operation_id: format!("op-{key}"),
            idempotency_key: key.into(),
            payload_version: 1,
            expires_on: Some("2026-12-01".into()),
            location: Some("Bếp".into()),
        }
    }

    #[test]
    fn adjustment_commits_item_movement_receipt_and_outbox_atomically() {
        let db = database();
        let item = adjust(&db, input("100000", "add", None)).unwrap();
        assert_eq!((item.stock_mg.as_str(), item.revision), ("100000", 1));
        let connection = db.lock().unwrap();
        for table in [
            "f025_pantry_item",
            "f025_pantry_movement",
            "f025_mutation_receipt",
        ] {
            let count = connection
                .query_row(&format!("SELECT COUNT(*) FROM {table}"), [], |row| {
                    row.get::<_, i64>(0)
                })
                .unwrap();
            assert_eq!(count, 1, "{table}");
        }
        assert_eq!(
            connection
                .query_row(
                    "SELECT COUNT(*) FROM sync_outbox WHERE entity_type='f025_pantry'",
                    [],
                    |row| row.get::<_, i64>(0)
                )
                .unwrap(),
            1
        );
    }

    #[test]
    fn retry_returns_receipt_and_changed_payload_conflicts_without_second_effect() {
        let db = database();
        let first = adjust(&db, input("100000", "same", None)).unwrap();
        assert_eq!(adjust(&db, input("100000", "same", None)).unwrap(), first);
        let mut changed = input("50000", "same", Some(1));
        changed.operation_id = "op-same".into();
        assert_eq!(
            adjust(&db, changed).unwrap_err().code,
            "idempotency_conflict"
        );
        let connection = db.lock().unwrap();
        assert_eq!(
            connection
                .query_row("SELECT stock_mg FROM f025_pantry_item", [], |row| row
                    .get::<_, i64>(0))
                .unwrap(),
            100000
        );
        assert_eq!(
            connection
                .query_row("SELECT COUNT(*) FROM f025_pantry_movement", [], |row| row
                    .get::<_, i64>(
                    0
                ))
                .unwrap(),
            1
        );
    }

    #[test]
    fn insufficient_stock_and_revision_conflict_roll_back_every_effect() {
        let db = database();
        adjust(&db, input("100000", "add", None)).unwrap();
        assert_eq!(
            adjust(&db, input("-100001", "remove", Some(1)))
                .unwrap_err()
                .code,
            "insufficient_stock"
        );
        assert_eq!(
            adjust(&db, input("1", "stale", Some(9))).unwrap_err().code,
            "revision_conflict"
        );
        let connection = db.lock().unwrap();
        assert_eq!(
            connection
                .query_row("SELECT COUNT(*) FROM f025_pantry_movement", [], |row| row
                    .get::<_, i64>(
                    0
                ))
                .unwrap(),
            1
        );
        assert_eq!(
            connection
                .query_row("SELECT COUNT(*) FROM f025_mutation_receipt", [], |row| row
                    .get::<_, i64>(
                    0
                ))
                .unwrap(),
            1
        );
    }

    #[test]
    fn list_preserves_expiry_location_and_fixed_point_strings() {
        let db = database();
        adjust(&db, input("100000", "add", None)).unwrap();
        assert_eq!(
            list(&db).unwrap(),
            vec![PantryItem {
                item_id: "item".into(),
                food_id: "food".into(),
                stock_mg: "100000".into(),
                revision: 1,
                expires_on: Some("2026-12-01".into()),
                location: Some("Bếp".into()),
            }]
        );
        let _ = food_repository::list(&db, None, false).unwrap();
    }
}

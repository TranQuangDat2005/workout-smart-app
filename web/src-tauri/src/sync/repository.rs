use super::{envelope::ChangePayload, hlc::Hlc};
use crate::CommandError;
use rusqlite::{params, Connection, OptionalExtension, Transaction};
use serde_json::{json, Value};
use std::collections::BTreeMap;
use std::path::Path;
use std::time::{SystemTime, UNIX_EPOCH};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum ApplyFaultPoint {
    BeforeDomainApply,
    AfterDomainApply,
    BeforeCheckpoint,
    AfterCheckpoint,
    AfterCommit,
}

pub(crate) fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as i64
}

pub(crate) fn ensure_device(tx: &Transaction<'_>) -> Result<(String, i64, Hlc), CommandError> {
    if let Some(state) = tx.query_row(
        "SELECT device_id,next_sequence,hlc_physical_ms,hlc_counter FROM sync_clock WHERE singleton=1",
        [], |row| Ok((row.get(0)?, row.get(1)?, Hlc { physical_ms: row.get(2)?, counter: row.get(3)? })),
    ).optional().map_err(|_| CommandError::database())? { return Ok(state); }
    let device_id = uuid::Uuid::new_v4().to_string();
    tx.execute(
        "INSERT INTO sync_devices(device_id,display_name) VALUES(?1,'Thiết bị local')",
        [&device_id],
    )
    .map_err(|_| CommandError::database())?;
    tx.execute(
        "INSERT INTO sync_clock(singleton,device_id) VALUES(1,?1)",
        [&device_id],
    )
    .map_err(|_| CommandError::database())?;
    Ok((
        device_id,
        1,
        Hlc {
            physical_ms: 0,
            counter: 0,
        },
    ))
}

pub(crate) fn enqueue_document(
    tx: &Transaction<'_>,
    entity_type: &str,
    record_version: i64,
    payload_json: &str,
) -> Result<(), CommandError> {
    let value = serde_json::from_str(payload_json).map_err(|_| CommandError::database())?;
    enqueue_entity(
        tx,
        entity_type,
        "singleton",
        record_version,
        "upsert",
        Some(&value),
    )
}

pub(crate) fn enqueue_entity(
    tx: &Transaction<'_>,
    entity_type: &str,
    entity_id: &str,
    record_version: i64,
    operation: &str,
    value: Option<&Value>,
) -> Result<(), CommandError> {
    if entity_type.trim().is_empty()
        || entity_id.trim().is_empty()
        || record_version <= 0
        || !matches!(operation, "upsert" | "delete")
        || (operation == "upsert" && value.is_none())
    {
        return Err(CommandError::validation("Sync mutation không hợp lệ"));
    }
    let (device_id, sequence, last) = ensure_device(tx)?;
    let hlc = Hlc::local(last, now_ms());
    let change_id = uuid::Uuid::new_v4().to_string();
    let change_set_id = uuid::Uuid::new_v4().to_string();
    let payload_json = value
        .map(serde_json::to_string)
        .transpose()
        .map_err(|_| CommandError::database())?;
    tx.execute(
        "INSERT INTO sync_outbox(change_id,change_set_id,device_id,sequence,schema_version,entity_type,entity_id,operation,record_version,hlc_physical_ms,hlc_counter,payload_json,status) VALUES(?1,?2,?3,?4,1,?5,?6,?7,?8,?9,?10,?11,'pending')",
        params![change_id, change_set_id, device_id, sequence, entity_type, entity_id, operation, record_version, hlc.physical_ms, hlc.counter, payload_json],
    ).map_err(|_| CommandError::database())?;
    tx.execute("UPDATE sync_clock SET next_sequence=?1,hlc_physical_ms=?2,hlc_counter=?3,updated_at_utc=CURRENT_TIMESTAMP WHERE singleton=1", params![sequence + 1, hlc.physical_ms, hlc.counter]).map_err(|_| CommandError::database())?;
    tx.execute(
        "INSERT INTO sync_entity_heads(entity_type,entity_id,record_version,hlc_physical_ms,hlc_counter,winner_device_id,winner_sequence,tombstone,deleted_at_utc) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,CASE WHEN ?8=1 THEN CURRENT_TIMESTAMP END) ON CONFLICT(entity_type,entity_id) DO UPDATE SET record_version=excluded.record_version,hlc_physical_ms=excluded.hlc_physical_ms,hlc_counter=excluded.hlc_counter,winner_device_id=excluded.winner_device_id,winner_sequence=excluded.winner_sequence,tombstone=excluded.tombstone,deleted_at_utc=excluded.deleted_at_utc",
        params![entity_type, entity_id, record_version, hlc.physical_ms, hlc.counter, device_id, sequence, i64::from(operation == "delete")],
    ).map_err(|_| CommandError::database())?;
    Ok(())
}

pub(crate) struct OutboxChange {
    pub(crate) change_id: String,
    pub(crate) change_set_id: String,
    pub(crate) device_id: String,
    pub(crate) sequence: u64,
    pub(crate) payload: ChangePayload,
}

pub(crate) fn pending(connection: &Connection) -> Result<Vec<OutboxChange>, CommandError> {
    let mut statement = connection.prepare(
        "SELECT change_id,change_set_id,device_id,sequence,schema_version,entity_type,entity_id,operation,record_version,hlc_physical_ms,hlc_counter,payload_json FROM sync_outbox WHERE published_at IS NULL AND device_id IS NOT NULL ORDER BY sequence",
    ).map_err(|_| CommandError::database())?;
    let rows = statement
        .query_map([], |row| {
            let operation: String = row.get(7)?;
            let raw: Option<String> = row.get(11)?;
            let value = match raw {
                Some(value) => Some(serde_json::from_str(&value).map_err(|error| {
                    rusqlite::Error::FromSqlConversionFailure(
                        11,
                        rusqlite::types::Type::Text,
                        Box::new(error),
                    )
                })?),
                None => None,
            };
            Ok(OutboxChange {
                change_id: row.get(0)?,
                change_set_id: row.get(1)?,
                device_id: row.get(2)?,
                sequence: row.get::<_, i64>(3)? as u64,
                payload: ChangePayload {
                    schema_version: row.get(4)?,
                    entity_type: row.get(5)?,
                    entity_id: row.get(6)?,
                    operation,
                    record_version: row.get(8)?,
                    hlc: Hlc {
                        physical_ms: row.get(9)?,
                        counter: row.get(10)?,
                    },
                    value,
                },
            })
        })
        .map_err(|_| CommandError::database())?;
    rows.collect::<rusqlite::Result<Vec<_>>>()
        .map_err(|_| CommandError::database())
}

pub(crate) fn mark_published(connection: &Connection, change_id: &str) -> Result<(), CommandError> {
    connection.execute("UPDATE sync_outbox SET status='published',published_at=CURRENT_TIMESTAMP,last_error_code=NULL WHERE change_id=?1", [change_id]).map_err(|_| CommandError::database())?;
    Ok(())
}

fn collect_food_ids(value: &Value, output: &mut Vec<String>) {
    match value {
        Value::Object(object) => {
            if let Some(food_id) = object.get("foodId").and_then(Value::as_str) {
                output.push(food_id.to_owned());
            }
            for child in object.values() {
                collect_food_ids(child, output);
            }
        }
        Value::Array(values) => {
            for child in values {
                collect_food_ids(child, output);
            }
        }
        _ => {}
    }
}

pub(crate) fn missing_dependencies(
    connection: &Connection,
    payload: &ChangePayload,
) -> Result<Vec<String>, CommandError> {
    let legacy_pantry = payload.entity_type == "pantry";
    let feature_food_dependencies = matches!(
        payload.entity_type.as_str(),
        "f025_pantry" | "f025_plan" | "f025_consumption"
    );
    if (!legacy_pantry && !feature_food_dependencies) || payload.operation != "upsert" {
        return Ok(Vec::new());
    }
    let mut food_ids = Vec::new();
    if let Some(value) = &payload.value {
        collect_food_ids(value, &mut food_ids);
    }
    food_ids.sort();
    food_ids.dedup();
    let mut missing = Vec::new();
    for food_id in food_ids {
        let (sql, prefix) = if legacy_pantry {
            ("SELECT EXISTS(SELECT 1 FROM food_item WHERE id=?1)", "food")
        } else {
            (
                "SELECT EXISTS(SELECT 1 FROM f025_food WHERE id=?1)",
                "f025_food",
            )
        };
        let exists = connection
            .query_row(sql, [&food_id], |row| row.get::<_, bool>(0))
            .map_err(|_| CommandError::database())?;
        if !exists {
            missing.push(format!("{prefix}:{food_id}"));
        }
    }
    Ok(missing)
}

pub(crate) struct PendingChange<'a> {
    pub(crate) change_id: &'a str,
    pub(crate) source_device_id: &'a str,
    pub(crate) source_sequence: u64,
    pub(crate) encrypted_file_reference: &'a Path,
    pub(crate) dependency_ids: &'a [String],
}

pub(crate) fn record_pending(
    connection: &Connection,
    pending: PendingChange<'_>,
) -> Result<(), CommandError> {
    let dependencies =
        serde_json::to_string(pending.dependency_ids).map_err(|_| CommandError::database())?;
    connection.execute(
        "INSERT INTO sync_pending_changes(change_id,source_device_id,source_sequence,encrypted_file_reference,dependency_ids_json,reason_code,retry_at_utc) VALUES(?1,?2,?3,?4,?5,'sync_dependency_missing',CURRENT_TIMESTAMP) ON CONFLICT(change_id) DO UPDATE SET dependency_ids_json=excluded.dependency_ids_json,retry_at_utc=CURRENT_TIMESTAMP",
        params![pending.change_id,pending.source_device_id,pending.source_sequence as i64,pending.encrypted_file_reference.to_string_lossy(),dependencies],
    ).map_err(|_| CommandError::database())?;
    Ok(())
}

fn validates_document(payload: &ChangePayload) -> bool {
    ["schedule", "workouts", "nutrition", "pantry"].contains(&payload.entity_type.as_str())
        && payload.entity_id == "singleton"
        && payload.schema_version > 0
        && matches!(payload.operation.as_str(), "upsert" | "delete")
        && (payload.operation == "delete"
            || payload.value.as_ref().is_some_and(|value| {
                if payload.entity_type == "workouts" {
                    value.is_array()
                } else {
                    value.is_object()
                }
            }))
}

fn validates_ack(payload: &ChangePayload) -> bool {
    payload.entity_type == "__sync_ack__"
        && payload.operation == "upsert"
        && uuid::Uuid::parse_str(&payload.entity_id).is_ok()
        && payload.value.as_ref().is_some_and(Value::is_object)
}

fn validates_retirement(payload: &ChangePayload) -> bool {
    payload.entity_type == "__sync_device__"
        && payload.operation == "upsert"
        && uuid::Uuid::parse_str(&payload.entity_id).is_ok()
        && payload.value.as_ref().and_then(|value| value.get("status"))
            == Some(&Value::String("retired".into()))
}

fn enqueue_protocol(
    tx: &Transaction<'_>,
    entity_type: &str,
    entity_id: &str,
    value: &Value,
) -> Result<(), CommandError> {
    let (device_id, sequence, last) = ensure_device(tx)?;
    let hlc = Hlc::local(last, now_ms());
    let payload = serde_json::to_string(value).map_err(|_| CommandError::database())?;
    tx.execute(
        "INSERT INTO sync_outbox(change_id,change_set_id,device_id,sequence,schema_version,entity_type,entity_id,operation,record_version,hlc_physical_ms,hlc_counter,payload_json,status) VALUES(?1,?2,?3,?4,1,?5,?6,'upsert',?4,?7,?8,?9,'pending')",
        params![uuid::Uuid::new_v4().to_string(),uuid::Uuid::new_v4().to_string(),device_id,sequence,entity_type,entity_id,hlc.physical_ms,hlc.counter,payload],
    ).map_err(|_| CommandError::database())?;
    tx.execute(
        "UPDATE sync_clock SET next_sequence=?1,hlc_physical_ms=?2,hlc_counter=?3,updated_at_utc=CURRENT_TIMESTAMP WHERE singleton=1",
        params![sequence + 1, hlc.physical_ms, hlc.counter],
    ).map_err(|_| CommandError::database())?;
    Ok(())
}

pub(crate) fn enqueue_ack_if_needed(connection: &mut Connection) -> Result<bool, CommandError> {
    let tx = connection
        .transaction()
        .map_err(|_| CommandError::database())?;
    let mut statement = tx.prepare(
        "SELECT source_device_id,observed_domain_sequence FROM sync_local_ack_state WHERE observed_domain_sequence>advertised_domain_sequence ORDER BY source_device_id",
    ).map_err(|_| CommandError::database())?;
    let acknowledgements = statement
        .query_map([], |row| {
            Ok((row.get::<_, String>(0)?, row.get::<_, i64>(1)?))
        })
        .map_err(|_| CommandError::database())?
        .collect::<rusqlite::Result<BTreeMap<_, _>>>()
        .map_err(|_| CommandError::database())?;
    drop(statement);
    if acknowledgements.is_empty() {
        return Ok(false);
    }
    let (local_device, _, _) = ensure_device(&tx)?;
    enqueue_protocol(
        &tx,
        "__sync_ack__",
        &local_device,
        &json!({"acknowledgements":acknowledgements}),
    )?;
    tx.execute(
        "UPDATE sync_local_ack_state SET advertised_domain_sequence=observed_domain_sequence WHERE observed_domain_sequence>advertised_domain_sequence",
        [],
    ).map_err(|_| CommandError::database())?;
    tx.commit().map_err(|_| CommandError::database())?;
    Ok(true)
}

pub(crate) fn retire_device(
    connection: &mut Connection,
    device_id: &str,
) -> Result<(), CommandError> {
    let tx = connection
        .transaction()
        .map_err(|_| CommandError::database())?;
    let (local_device, _, _) = ensure_device(&tx)?;
    if device_id == local_device {
        return Err(CommandError::validation(
            "Không thể retire thiết bị đang chạy",
        ));
    }
    let changed = tx.execute(
        "UPDATE sync_devices SET status='retired',retired_at_utc=CURRENT_TIMESTAMP WHERE device_id=?1 AND status='active'",
        [device_id],
    ).map_err(|_| CommandError::database())?;
    if changed == 0 {
        return Err(CommandError::typed(
            "sync_device_not_found",
            "Không tìm thấy thiết bị active",
        ));
    }
    enqueue_protocol(
        &tx,
        "__sync_device__",
        device_id,
        &json!({"status":"retired"}),
    )?;
    tx.commit().map_err(|_| CommandError::database())
}

pub(crate) fn apply(
    connection: &mut Connection,
    envelope_device: &str,
    envelope_sequence: u64,
    change_id: &str,
    change_set_id: &str,
    payload: &ChangePayload,
) -> Result<&'static str, CommandError> {
    apply_inner(
        connection,
        envelope_device,
        envelope_sequence,
        change_id,
        change_set_id,
        payload,
        |_| Ok(()),
    )
}

#[cfg(test)]
pub(crate) fn apply_with_fault(
    connection: &mut Connection,
    envelope_device: &str,
    envelope_sequence: u64,
    change_id: &str,
    change_set_id: &str,
    payload: &ChangePayload,
    fault_point: ApplyFaultPoint,
) -> Result<&'static str, CommandError> {
    let mut fired = false;
    apply_inner(
        connection,
        envelope_device,
        envelope_sequence,
        change_id,
        change_set_id,
        payload,
        |point| {
            if !fired && point == fault_point {
                fired = true;
                Err(CommandError::typed(
                    "sync_fault_injected",
                    "Mô phỏng gián đoạn đồng bộ",
                ))
            } else {
                Ok(())
            }
        },
    )
}

fn apply_inner(
    connection: &mut Connection,
    envelope_device: &str,
    envelope_sequence: u64,
    change_id: &str,
    change_set_id: &str,
    payload: &ChangePayload,
    mut inject: impl FnMut(ApplyFaultPoint) -> Result<(), CommandError>,
) -> Result<&'static str, CommandError> {
    let feature025 = crate::feature025::sync_replay::validates(
        &payload.entity_type,
        &payload.operation,
        payload.value.as_ref(),
    );
    if !validates_document(payload)
        && !feature025
        && !validates_ack(payload)
        && !validates_retirement(payload)
    {
        return Err(CommandError::typed(
            "sync_invalid_payload",
            "Change đồng bộ không hợp lệ",
        ));
    }
    let tx = connection
        .transaction()
        .map_err(|_| CommandError::database())?;
    if tx
        .query_row(
            "SELECT EXISTS(SELECT 1 FROM sync_applied_changes WHERE change_id=?1)",
            [change_id],
            |row| row.get::<_, bool>(0),
        )
        .map_err(|_| CommandError::database())?
    {
        return Ok("duplicate");
    }
    inject(ApplyFaultPoint::BeforeDomainApply)?;
    let (local_device, next_sequence, local_hlc) = ensure_device(&tx)?;
    tx.execute(
        "INSERT INTO sync_devices(device_id,display_name) VALUES(?1,'Thiết bị đồng bộ') ON CONFLICT(device_id) DO NOTHING",
        [envelope_device],
    ).map_err(|_| CommandError::database())?;
    let merged = Hlc::receive(local_hlc, payload.hlc, now_ms());
    tx.execute(
        "UPDATE sync_clock SET next_sequence=?1,hlc_physical_ms=?2,hlc_counter=?3,updated_at_utc=CURRENT_TIMESTAMP WHERE singleton=1",
        params![next_sequence, merged.physical_ms, merged.counter],
    )
    .map_err(|_| CommandError::database())?;
    let protocol_result = if validates_ack(payload) {
        let acknowledgements = payload
            .value
            .as_ref()
            .and_then(|value| value.get("acknowledgements"))
            .and_then(Value::as_object)
            .ok_or_else(|| CommandError::typed("sync_invalid_payload", "ACK không hợp lệ"))?;
        for (source, sequence) in acknowledgements {
            if uuid::Uuid::parse_str(source).is_err() || sequence.as_u64().is_none() {
                return Err(CommandError::typed(
                    "sync_invalid_payload",
                    "ACK không hợp lệ",
                ));
            }
            tx.execute(
                "INSERT INTO sync_device_ack(observer_device_id,source_device_id,contiguous_sequence) VALUES(?1,?2,?3) ON CONFLICT(observer_device_id,source_device_id) DO UPDATE SET contiguous_sequence=MAX(contiguous_sequence,excluded.contiguous_sequence),updated_at_utc=CURRENT_TIMESTAMP",
                params![envelope_device,source,sequence.as_u64().unwrap() as i64],
            ).map_err(|_| CommandError::database())?;
        }
        Some("applied")
    } else if validates_retirement(payload) {
        tx.execute(
            "INSERT INTO sync_devices(device_id,display_name,status,retired_at_utc) VALUES(?1,'Thiết bị đã retire','retired',CURRENT_TIMESTAMP) ON CONFLICT(device_id) DO UPDATE SET status='retired',retired_at_utc=COALESCE(retired_at_utc,CURRENT_TIMESTAMP)",
            [&payload.entity_id],
        ).map_err(|_| CommandError::database())?;
        Some("applied")
    } else {
        None
    };
    let current: Option<(i64, i64, String)> = tx.query_row(
        "SELECT hlc_physical_ms,hlc_counter,winner_device_id FROM sync_entity_heads WHERE entity_type=?1 AND entity_id=?2",
        params![payload.entity_type, payload.entity_id], |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
    ).optional().map_err(|_| CommandError::database())?;
    let incoming = (
        payload.hlc.physical_ms,
        payload.hlc.counter,
        envelope_device,
    );
    let wins = current.as_ref().is_none_or(|(physical, counter, device)| {
        incoming > (*physical, *counter, device.as_str())
    });
    let result = if let Some(result) = protocol_result {
        result
    } else if wins {
        if feature025 {
            crate::feature025::sync_replay::apply(
                &tx,
                &payload.entity_type,
                payload.value.as_ref().unwrap(),
            )?;
        } else if payload.operation == "delete" {
            crate::projection::clear(&tx, &payload.entity_type)?;
            tx.execute(
                "DELETE FROM app_document WHERE key=?1",
                [&payload.entity_type],
            )
            .map_err(|_| CommandError::database())?;
        } else {
            crate::projection::project(
                &tx,
                &payload.entity_type,
                payload.value.as_ref().unwrap(),
                payload.record_version,
            )?;
            let encoded = serde_json::to_string(payload.value.as_ref().unwrap())
                .map_err(|_| CommandError::database())?;
            tx.execute("INSERT INTO app_document(key,schema_version,payload_json,record_version) VALUES(?1,?2,?3,?4) ON CONFLICT(key) DO UPDATE SET schema_version=excluded.schema_version,payload_json=excluded.payload_json,record_version=excluded.record_version,updated_at=CURRENT_TIMESTAMP", params![payload.entity_type, payload.schema_version, encoded, payload.record_version]).map_err(|_| CommandError::database())?;
        }
        tx.execute("INSERT INTO sync_entity_heads(entity_type,entity_id,record_version,hlc_physical_ms,hlc_counter,winner_device_id,winner_sequence,tombstone,deleted_at_utc) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,CASE WHEN ?8=1 THEN CURRENT_TIMESTAMP END) ON CONFLICT(entity_type,entity_id) DO UPDATE SET record_version=excluded.record_version,hlc_physical_ms=excluded.hlc_physical_ms,hlc_counter=excluded.hlc_counter,winner_device_id=excluded.winner_device_id,winner_sequence=excluded.winner_sequence,tombstone=excluded.tombstone,deleted_at_utc=excluded.deleted_at_utc", params![payload.entity_type,payload.entity_id,payload.record_version,payload.hlc.physical_ms,payload.hlc.counter,envelope_device,envelope_sequence as i64, i64::from(payload.operation == "delete")]).map_err(|_| CommandError::database())?;
        "applied"
    } else {
        "stale"
    };
    inject(ApplyFaultPoint::AfterDomainApply)?;
    if validates_document(payload) || feature025 {
        tx.execute(
            "INSERT INTO sync_local_ack_state(source_device_id,observed_domain_sequence) VALUES(?1,?2) ON CONFLICT(source_device_id) DO UPDATE SET observed_domain_sequence=MAX(observed_domain_sequence,excluded.observed_domain_sequence)",
            params![envelope_device,envelope_sequence as i64],
        ).map_err(|_| CommandError::database())?;
        tx.execute(
            "INSERT INTO sync_device_ack(observer_device_id,source_device_id,contiguous_sequence) VALUES(?1,?2,?3) ON CONFLICT(observer_device_id,source_device_id) DO UPDATE SET contiguous_sequence=MAX(contiguous_sequence,excluded.contiguous_sequence),updated_at_utc=CURRENT_TIMESTAMP",
            params![local_device,envelope_device,envelope_sequence as i64],
        ).map_err(|_| CommandError::database())?;
        tx.execute(
            "INSERT INTO sync_device_ack(observer_device_id,source_device_id,contiguous_sequence) VALUES(?1,?1,?2) ON CONFLICT(observer_device_id,source_device_id) DO UPDATE SET contiguous_sequence=MAX(contiguous_sequence,excluded.contiguous_sequence),updated_at_utc=CURRENT_TIMESTAMP",
            params![envelope_device,envelope_sequence as i64],
        ).map_err(|_| CommandError::database())?;
    }
    inject(ApplyFaultPoint::BeforeCheckpoint)?;
    tx.execute("INSERT INTO sync_applied_changes(change_id,source_device_id,source_sequence,change_set_id,result) VALUES(?1,?2,?3,?4,?5)", params![change_id,envelope_device,envelope_sequence as i64,change_set_id,result]).map_err(|_| CommandError::database())?;
    tx.execute(
        "DELETE FROM sync_pending_changes WHERE change_id=?1",
        [change_id],
    )
    .map_err(|_| CommandError::database())?;
    tx.execute("INSERT INTO sync_checkpoints(source_device_id,contiguous_sequence) VALUES(?1,?2) ON CONFLICT(source_device_id) DO UPDATE SET contiguous_sequence=excluded.contiguous_sequence,updated_at_utc=CURRENT_TIMESTAMP", params![envelope_device,envelope_sequence as i64]).map_err(|_| CommandError::database())?;
    inject(ApplyFaultPoint::AfterCheckpoint)?;
    tx.commit().map_err(|_| CommandError::database())?;
    inject(ApplyFaultPoint::AfterCommit)?;
    Ok(result)
}

pub(crate) fn checkpoint(connection: &Connection, device_id: &str) -> Result<u64, CommandError> {
    connection
        .query_row(
            "SELECT contiguous_sequence FROM sync_checkpoints WHERE source_device_id=?1",
            [device_id],
            |row| row.get::<_, i64>(0),
        )
        .optional()
        .map(|value| value.unwrap_or(0) as u64)
        .map_err(|_| CommandError::database())
}

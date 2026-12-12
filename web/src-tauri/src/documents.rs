use crate::CommandError;
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::HashSet;
use std::sync::Mutex;

const MAX_DOCUMENT_BYTES: usize = 5 * 1024 * 1024;
const DOCUMENT_KEYS: [&str; 4] = ["schedule", "workouts", "nutrition", "pantry"];

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct DocumentInput {
    pub(crate) key: String,
    pub(crate) schema_version: i64,
    pub(crate) payload: Value,
}

#[derive(Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct StoredDocument {
    pub(crate) key: String,
    pub(crate) schema_version: i64,
    pub(crate) record_version: i64,
    pub(crate) payload: Value,
}

fn validate(input: &DocumentInput) -> Result<String, CommandError> {
    if !DOCUMENT_KEYS.contains(&input.key.as_str()) {
        return Err(CommandError::validation("Loại dữ liệu local không hợp lệ"));
    }
    if input.schema_version < 1 {
        return Err(CommandError::validation("Phiên bản dữ liệu phải lớn hơn 0"));
    }
    let expected_shape = if input.key == "workouts" {
        input.payload.is_array()
    } else {
        input.payload.is_object()
    };
    if !expected_shape {
        return Err(CommandError::validation(
            "Cấu trúc dữ liệu local không hợp lệ",
        ));
    }
    let payload = serde_json::to_string(&input.payload)
        .map_err(|_| CommandError::validation("Không thể mã hóa dữ liệu local"))?;
    if payload.len() > MAX_DOCUMENT_BYTES {
        return Err(CommandError::validation(
            "Dữ liệu local vượt quá giới hạn 5 MiB",
        ));
    }
    Ok(payload)
}

pub(crate) fn get(
    connection: &Mutex<Connection>,
    key: &str,
) -> Result<Option<StoredDocument>, CommandError> {
    if !DOCUMENT_KEYS.contains(&key) {
        return Err(CommandError::validation("Loại dữ liệu local không hợp lệ"));
    }
    let connection = connection.lock().map_err(|_| CommandError::database())?;
    connection
        .query_row(
            "SELECT schema_version, record_version, payload_json FROM app_document WHERE key=?1",
            [key],
            |row| {
                let payload: String = row.get(2)?;
                let value = serde_json::from_str(&payload).map_err(|error| {
                    rusqlite::Error::FromSqlConversionFailure(
                        2,
                        rusqlite::types::Type::Text,
                        Box::new(error),
                    )
                })?;
                Ok(StoredDocument {
                    key: key.to_owned(),
                    schema_version: row.get(0)?,
                    record_version: row.get(1)?,
                    payload: value,
                })
            },
        )
        .optional()
        .map_err(|_| CommandError::database())
}

pub(crate) fn save(
    connection: &Mutex<Connection>,
    input: DocumentInput,
) -> Result<StoredDocument, CommandError> {
    save_many(connection, vec![input])?
        .pop()
        .ok_or_else(CommandError::database)
}

pub(crate) fn save_many(
    connection: &Mutex<Connection>,
    inputs: Vec<DocumentInput>,
) -> Result<Vec<StoredDocument>, CommandError> {
    if inputs.is_empty() {
        return Err(CommandError::validation("Batch document không được rỗng"));
    }
    let mut keys = HashSet::new();
    let mut prepared = Vec::with_capacity(inputs.len());
    for input in inputs {
        if !keys.insert(input.key.clone()) {
            return Err(CommandError::validation("Batch document có key trùng"));
        }
        let payload = validate(&input)?;
        prepared.push((input, payload));
    }
    let mut connection = connection.lock().map_err(|_| CommandError::database())?;
    let transaction = connection
        .transaction()
        .map_err(|_| CommandError::database())?;
    let mut stored = Vec::with_capacity(prepared.len());
    for (input, payload) in &prepared {
        transaction
            .execute(
                "INSERT INTO app_document(key,schema_version,payload_json) VALUES(?1,?2,?3) ON CONFLICT(key) DO UPDATE SET schema_version=excluded.schema_version,payload_json=excluded.payload_json,record_version=app_document.record_version+1,updated_at=CURRENT_TIMESTAMP",
                params![input.key, input.schema_version, payload],
            )
            .map_err(|_| CommandError::database())?;
        let record_version = transaction
            .query_row(
                "SELECT record_version FROM app_document WHERE key=?1",
                [&input.key],
                |row| row.get::<_, i64>(0),
            )
            .map_err(|_| CommandError::database())?;
        crate::projection::project(&transaction, &input.key, &input.payload, record_version)?;
        crate::sync::repository::enqueue_document(
            &transaction,
            &input.key,
            record_version,
            payload,
        )?;
        stored.push(StoredDocument {
            key: input.key.clone(),
            schema_version: input.schema_version,
            record_version,
            payload: input.payload.clone(),
        });
    }
    transaction.commit().map_err(|_| CommandError::database())?;
    Ok(stored)
}

#[cfg(test)]
pub(crate) fn pending_outbox_count(connection: &Mutex<Connection>) -> i64 {
    connection
        .lock()
        .unwrap()
        .query_row(
            "SELECT COUNT(*) FROM sync_outbox WHERE published_at IS NULL",
            [],
            |row| row.get(0),
        )
        .unwrap()
}

use super::{
    envelope::{Envelope, MAX_ENVELOPE_BYTES},
    folder_transport,
    key_store::SyncKeyStore,
    recovery, repository,
};
use crate::{CommandError, Database};
use chacha20poly1305::{aead::OsRng, KeyInit, XChaCha20Poly1305};
use rusqlite::params;
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::{collections::BTreeMap, fs, path::Path};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum SyncFaultPoint {
    BeforeMarkPublished,
    AfterMarkPublished,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct SyncDeviceStatus {
    pub(crate) device_id: String,
    pub(crate) display_name: String,
    pub(crate) status: String,
    pub(crate) is_local: bool,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct SyncStatus {
    pub(crate) enabled: bool,
    pub(crate) configured: bool,
    pub(crate) pending_count: i64,
    pub(crate) pending_dependency_count: i64,
    pub(crate) last_success_utc: Option<String>,
    pub(crate) last_error_code: Option<String>,
    pub(crate) folder_display_path: Option<String>,
    pub(crate) manual_sync_available: bool,
    pub(crate) devices: Vec<SyncDeviceStatus>,
}

pub(crate) fn status(db: &Database, keys: &dyn SyncKeyStore) -> Result<SyncStatus, CommandError> {
    let connection = db.0.lock().map_err(|_| CommandError::database())?;
    let (enabled, folder, last_success, error): (bool, Option<String>, Option<String>, Option<String>) = connection.query_row(
        "SELECT enabled,folder_path,last_success_utc,last_error_code FROM sync_settings WHERE singleton=1", [],
        |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?)),
    ).map_err(|_| CommandError::database())?;
    let pending_count = connection
        .query_row(
            "SELECT COUNT(*) FROM sync_outbox WHERE published_at IS NULL",
            [],
            |row| row.get(0),
        )
        .map_err(|_| CommandError::database())?;
    let pending_dependency_count = connection
        .query_row("SELECT COUNT(*) FROM sync_pending_changes", [], |row| {
            row.get(0)
        })
        .map_err(|_| CommandError::database())?;
    let configured = keys.get()?.is_some() && folder.is_some();
    let mut statement = connection.prepare(
        "SELECT d.device_id,d.display_name,d.status,d.device_id=COALESCE((SELECT device_id FROM sync_clock WHERE singleton=1),'') FROM sync_devices d ORDER BY d.created_at_utc,d.device_id",
    ).map_err(|_| CommandError::database())?;
    let devices = statement
        .query_map([], |row| {
            Ok(SyncDeviceStatus {
                device_id: row.get(0)?,
                display_name: row.get(1)?,
                status: row.get(2)?,
                is_local: row.get(3)?,
            })
        })
        .map_err(|_| CommandError::database())?
        .collect::<rusqlite::Result<Vec<_>>>()
        .map_err(|_| CommandError::database())?;
    Ok(SyncStatus {
        enabled,
        configured,
        pending_count,
        pending_dependency_count,
        last_success_utc: last_success,
        last_error_code: error,
        folder_display_path: folder.clone(),
        manual_sync_available: enabled && configured,
        devices,
    })
}

pub(crate) fn configure(
    db: &Database,
    keys: &dyn SyncKeyStore,
    selected: &Path,
    database_path: &Path,
    passphrase: &str,
) -> Result<SyncStatus, CommandError> {
    let root = folder_transport::validate_folder(selected, database_path)?;
    if passphrase.chars().count() < 12 {
        return Err(CommandError::validation(
            "Mật khẩu khôi phục phải có ít nhất 12 ký tự",
        ));
    }
    let key = match keys.get()? {
        Some(key) => key,
        None => {
            let generated = XChaCha20Poly1305::generate_key(&mut OsRng);
            let key: [u8; 32] = generated.as_slice().try_into().expect("XChaCha key length");
            keys.set(key)?;
            key
        }
    };
    let package = recovery::wrap(&key, passphrase)?;
    fs::create_dir_all(root.join("recovery")).map_err(|_| {
        CommandError::typed("sync_folder_unavailable", "Không thể tạo thư mục khôi phục")
    })?;
    fs::write(
        root.join("recovery/1.wsrk"),
        serde_json::to_vec(&package).map_err(|_| CommandError::database())?,
    )
    .map_err(|_| CommandError::typed("sync_folder_unavailable", "Không thể ghi gói khôi phục"))?;
    let selected = root
        .parent()
        .and_then(Path::parent)
        .ok_or_else(|| CommandError::validation("Thư mục đồng bộ không hợp lệ"))?;
    let mut connection = db.0.lock().map_err(|_| CommandError::database())?;
    let tx = connection
        .transaction()
        .map_err(|_| CommandError::database())?;
    repository::ensure_device(&tx)?;
    tx.execute("UPDATE sync_settings SET enabled=1,folder_path=?1,last_error_code=NULL,updated_at_utc=CURRENT_TIMESTAMP WHERE singleton=1", [selected.to_string_lossy().as_ref()]).map_err(|_| CommandError::database())?;
    tx.commit().map_err(|_| CommandError::database())?;
    drop(connection);
    status(db, keys)
}

pub(crate) fn import_recovery(
    keys: &dyn SyncKeyStore,
    package_json: &str,
    passphrase: &str,
) -> Result<(), CommandError> {
    let package = serde_json::from_str(package_json)
        .map_err(|_| CommandError::typed("sync_recovery_invalid", "Gói khôi phục không hợp lệ"))?;
    keys.set(recovery::unwrap(&package, passphrase)?)
}

fn quarantine(
    connection: &rusqlite::Connection,
    path: &Path,
    device: Option<&str>,
    sequence: Option<u64>,
    reason: &str,
    bytes: &[u8],
) {
    let hash = format!("{:x}", Sha256::digest(bytes));
    let _ = connection.execute("INSERT INTO sync_quarantine(file_reference,observed_device_id,observed_sequence,reason_code,content_hash) VALUES(?1,?2,?3,?4,?5)", params![path.to_string_lossy(), device, sequence.map(|value| value as i64), reason, hash]);
}

pub(crate) fn sync_once(
    db: &Database,
    keys: &dyn SyncKeyStore,
) -> Result<SyncStatus, CommandError> {
    let result = sync_once_inner(db, keys, |_| Ok(()));
    if let Err(error) = &result {
        if let Ok(connection) = db.0.lock() {
            let _ = connection.execute(
                "UPDATE sync_settings SET last_error_code=?1,updated_at_utc=CURRENT_TIMESTAMP WHERE singleton=1",
                [error.code],
            );
        }
    }
    result
}

#[cfg(test)]
pub(crate) fn sync_once_with_fault(
    db: &Database,
    keys: &dyn SyncKeyStore,
    fault_point: SyncFaultPoint,
) -> Result<SyncStatus, CommandError> {
    let mut fired = false;
    sync_once_inner(db, keys, |point| {
        if !fired && point == fault_point {
            fired = true;
            Err(CommandError::typed(
                "sync_fault_injected",
                "Mô phỏng gián đoạn đồng bộ",
            ))
        } else {
            Ok(())
        }
    })
}

fn sync_once_inner(
    db: &Database,
    keys: &dyn SyncKeyStore,
    mut inject: impl FnMut(SyncFaultPoint) -> Result<(), CommandError>,
) -> Result<SyncStatus, CommandError> {
    let key = keys
        .get()?
        .ok_or_else(|| CommandError::typed("sync_key_missing", "Chưa có khóa đồng bộ"))?;
    let (folder, key_version, local_device): (String, u32, String) = {
        let mut connection = db.0.lock().map_err(|_| CommandError::database())?;
        let folder: String = connection
            .query_row(
                "SELECT folder_path FROM sync_settings WHERE singleton=1 AND enabled=1",
                [],
                |row| row.get(0),
            )
            .map_err(|_| {
                CommandError::typed("sync_not_configured", "Chưa cấu hình thư mục đồng bộ")
            })?;
        let key_version = connection
            .query_row(
                "SELECT key_version FROM sync_settings WHERE singleton=1",
                [],
                |row| row.get(0),
            )
            .map_err(|_| CommandError::database())?;
        let tx = connection
            .transaction()
            .map_err(|_| CommandError::database())?;
        let (device, _, _) = repository::ensure_device(&tx)?;
        let active = tx
            .query_row(
                "SELECT status='active' FROM sync_devices WHERE device_id=?1",
                [&device],
                |row| row.get::<_, bool>(0),
            )
            .map_err(|_| CommandError::database())?;
        if !active {
            return Err(CommandError::typed(
                "sync_device_retired",
                "Thiết bị này đã bị retire khỏi nhóm đồng bộ",
            ));
        }
        tx.commit().map_err(|_| CommandError::database())?;
        (folder, key_version, device)
    };
    let root = folder_transport::validate_folder(Path::new(&folder), &db.1)?;
    let outgoing = {
        let connection = db.0.lock().map_err(|_| CommandError::database())?;
        repository::pending(&connection)?
    };
    for change in outgoing {
        if let Some(bytes) = folder_transport::read_published(
            &root,
            &change.device_id,
            change.sequence,
            &change.change_id,
        )? {
            let existing: Envelope = serde_json::from_slice(&bytes).map_err(|_| {
                CommandError::typed(
                    "sync_immutable_conflict",
                    "Envelope đã publish không hợp lệ",
                )
            })?;
            let same_logical_change = existing.device_id == change.device_id
                && existing.sequence == change.sequence
                && existing.change_id == change.change_id
                && existing.change_set_id == change.change_set_id
                && existing.open(&key)? == change.payload;
            if !same_logical_change {
                return Err(CommandError::typed(
                    "sync_immutable_conflict",
                    "Envelope đã tồn tại nhưng không khớp thay đổi local",
                ));
            }
            inject(SyncFaultPoint::BeforeMarkPublished)?;
            let connection = db.0.lock().map_err(|_| CommandError::database())?;
            repository::mark_published(&connection, &change.change_id)?;
            inject(SyncFaultPoint::AfterMarkPublished)?;
            continue;
        }
        let envelope = Envelope::seal(
            &key,
            key_version,
            change.device_id.clone(),
            change.sequence,
            change.change_id.clone(),
            change.change_set_id.clone(),
            &change.payload,
        )?;
        let bytes = serde_json::to_vec(&envelope).map_err(|_| {
            CommandError::typed("sync_invalid_envelope", "Không thể serialize envelope")
        })?;
        folder_transport::publish(
            &root,
            &change.device_id,
            change.sequence,
            &change.change_id,
            &bytes,
        )?;
        inject(SyncFaultPoint::BeforeMarkPublished)?;
        let connection = db.0.lock().map_err(|_| CommandError::database())?;
        repository::mark_published(&connection, &change.change_id)?;
        inject(SyncFaultPoint::AfterMarkPublished)?;
    }
    let mut grouped: BTreeMap<String, Vec<(u64, std::path::PathBuf)>> = BTreeMap::new();
    for (device, sequence, path) in folder_transport::device_envelopes(&root)? {
        if device != local_device {
            grouped.entry(device).or_default().push((sequence, path));
        }
    }
    for (device, entries) in grouped {
        let mut expected = {
            let connection = db.0.lock().map_err(|_| CommandError::database())?;
            repository::checkpoint(&connection, &device)? + 1
        };
        for (sequence, path) in entries {
            if sequence < expected {
                continue;
            }
            if sequence > expected {
                break;
            }
            let bytes = fs::read(&path).map_err(|_| {
                CommandError::typed("sync_folder_unavailable", "Không thể đọc envelope")
            })?;
            if bytes.len() > MAX_ENVELOPE_BYTES * 2 {
                let connection = db.0.lock().map_err(|_| CommandError::database())?;
                quarantine(
                    &connection,
                    &path,
                    Some(&device),
                    Some(sequence),
                    "sync_envelope_too_large",
                    &bytes,
                );
                break;
            }
            let envelope: Envelope = match serde_json::from_slice(&bytes) {
                Ok(value) => value,
                Err(_) => {
                    let connection = db.0.lock().map_err(|_| CommandError::database())?;
                    quarantine(
                        &connection,
                        &path,
                        Some(&device),
                        Some(sequence),
                        "sync_invalid_envelope",
                        &bytes,
                    );
                    break;
                }
            };
            if envelope.device_id != device || envelope.sequence != sequence {
                let connection = db.0.lock().map_err(|_| CommandError::database())?;
                quarantine(
                    &connection,
                    &path,
                    Some(&device),
                    Some(sequence),
                    "sync_header_mismatch",
                    &bytes,
                );
                break;
            }
            let payload = match envelope.open(&key) {
                Ok(value) => value,
                Err(error) => {
                    let connection = db.0.lock().map_err(|_| CommandError::database())?;
                    quarantine(
                        &connection,
                        &path,
                        Some(&device),
                        Some(sequence),
                        error.code,
                        &bytes,
                    );
                    break;
                }
            };
            let mut connection = db.0.lock().map_err(|_| CommandError::database())?;
            let dependencies = repository::missing_dependencies(&connection, &payload)?;
            if !dependencies.is_empty() {
                repository::record_pending(
                    &connection,
                    repository::PendingChange {
                        change_id: &envelope.change_id,
                        source_device_id: &device,
                        source_sequence: sequence,
                        encrypted_file_reference: &path,
                        dependency_ids: &dependencies,
                    },
                )?;
                break;
            }
            if let Err(error) = repository::apply(
                &mut connection,
                &device,
                sequence,
                &envelope.change_id,
                &envelope.change_set_id,
                &payload,
            ) {
                if error.code == "database_error" {
                    return Err(error);
                }
                quarantine(
                    &connection,
                    &path,
                    Some(&device),
                    Some(sequence),
                    error.code,
                    &bytes,
                );
                break;
            }
            expected += 1;
        }
    }
    {
        let mut connection = db.0.lock().map_err(|_| CommandError::database())?;
        repository::enqueue_ack_if_needed(&mut connection)?;
    }
    db.0.lock().map_err(|_| CommandError::database())?.execute("UPDATE sync_settings SET last_success_utc=CURRENT_TIMESTAMP,last_error_code=NULL,updated_at_utc=CURRENT_TIMESTAMP WHERE singleton=1", []).map_err(|_| CommandError::database())?;
    status(db, keys)
}

pub(crate) fn retire_device(db: &Database, device_id: &str) -> Result<(), CommandError> {
    uuid::Uuid::parse_str(device_id)
        .map_err(|_| CommandError::validation("Device ID không hợp lệ"))?;
    let mut connection = db.0.lock().map_err(|_| CommandError::database())?;
    repository::retire_device(&mut connection, device_id)
}

pub(crate) fn disable(
    db: &Database,
    keys: &dyn SyncKeyStore,
    delete_local_key: bool,
) -> Result<SyncStatus, CommandError> {
    db.0.lock()
        .map_err(|_| CommandError::database())?
        .execute(
            "UPDATE sync_settings SET enabled=0,updated_at_utc=CURRENT_TIMESTAMP WHERE singleton=1",
            [],
        )
        .map_err(|_| CommandError::database())?;
    if delete_local_key {
        keys.delete()?;
    }
    status(db, keys)
}

pub(crate) fn compact_tombstones(
    db: &Database,
    now_unix_seconds: i64,
) -> Result<usize, CommandError> {
    let cutoff = now_unix_seconds - 180 * 24 * 60 * 60;
    let connection = db.0.lock().map_err(|_| CommandError::database())?;
    let mut statement = connection.prepare("SELECT h.entity_type,h.entity_id FROM sync_entity_heads h WHERE h.tombstone=1 AND h.winner_sequence>0 AND unixepoch(h.deleted_at_utc)<=?1 AND NOT EXISTS(SELECT 1 FROM sync_devices d WHERE d.status='active' AND NOT EXISTS(SELECT 1 FROM sync_device_ack a WHERE a.observer_device_id=d.device_id AND a.source_device_id=h.winner_device_id AND a.contiguous_sequence>=h.winner_sequence))").map_err(|_| CommandError::database())?;
    let ids = statement
        .query_map([cutoff], |row| {
            Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
        })
        .map_err(|_| CommandError::database())?
        .collect::<rusqlite::Result<Vec<_>>>()
        .map_err(|_| CommandError::database())?;
    drop(statement);
    for (entity_type, entity_id) in &ids {
        connection.execute("DELETE FROM sync_entity_heads WHERE entity_type=?1 AND entity_id=?2 AND tombstone=1", params![entity_type, entity_id]).map_err(|_| CommandError::database())?;
    }
    Ok(ids.len())
}

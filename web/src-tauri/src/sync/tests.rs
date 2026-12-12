use super::{
    engine::{self, SyncFaultPoint},
    envelope::{ChangePayload, Envelope},
    folder_transport,
    hlc::Hlc,
    key_store::{MemorySyncKeyStore, SyncKeyStore},
    repository::{self, ApplyFaultPoint},
};
use crate::{documents, Database};
use std::{
    fs,
    sync::{Arc, Mutex},
};

fn database(dir: &tempfile::TempDir, name: &str) -> Database {
    Database::open(&dir.path().join(name)).unwrap()
}

fn save_schedule(db: &Database, marker: &str) {
    documents::save(
        &db.0,
        documents::DocumentInput {
            key: "schedule".into(),
            schema_version: 2,
            payload: crate::projection::schedule_fixture(marker),
        },
    )
    .unwrap();
}

fn local_device(db: &Database) -> String {
    let mut connection = db.0.lock().unwrap();
    let tx = connection.transaction().unwrap();
    let (device, _, _) = repository::ensure_device(&tx).unwrap();
    tx.commit().unwrap();
    device
}

fn files_below(root: &std::path::Path) -> Vec<std::path::PathBuf> {
    let mut files = Vec::new();
    let mut pending = vec![root.to_path_buf()];
    while let Some(path) = pending.pop() {
        if path.is_dir() {
            pending.extend(
                fs::read_dir(path)
                    .unwrap()
                    .flatten()
                    .map(|entry| entry.path()),
            );
        } else {
            files.push(path);
        }
    }
    files
}

#[test]
fn two_devices_converge_and_duplicate_replay_is_idempotent() {
    let folder = tempfile::tempdir().unwrap();
    let db_dir = tempfile::tempdir().unwrap();
    let first = database(&db_dir, "first.db");
    let second = database(&db_dir, "second.db");
    let first_keys = MemorySyncKeyStore::new();
    let second_keys = MemorySyncKeyStore::new();
    engine::configure(
        &first,
        &first_keys,
        folder.path(),
        &first.1,
        "correct horse battery staple",
    )
    .unwrap();
    second_keys.set(first_keys.get().unwrap().unwrap()).unwrap();
    engine::configure(
        &second,
        &second_keys,
        folder.path(),
        &second.1,
        "correct horse battery staple",
    )
    .unwrap();
    save_schedule(&first, "encrypted-domain-value");
    engine::sync_once(&first, &first_keys).unwrap();
    engine::sync_once(&second, &second_keys).unwrap();
    engine::sync_once(&second, &second_keys).unwrap();
    let loaded = documents::get(&second.0, "schedule").unwrap().unwrap();
    assert_eq!(loaded.payload["marker"], "encrypted-domain-value");
    let applied: i64 = second
        .0
        .lock()
        .unwrap()
        .query_row("SELECT COUNT(*) FROM sync_applied_changes", [], |row| {
            row.get(0)
        })
        .unwrap();
    assert_eq!(applied, 1);
    let raw_key = first_keys.get().unwrap().unwrap();
    for path in files_below(folder.path()) {
        let name = path
            .file_name()
            .unwrap()
            .to_string_lossy()
            .to_ascii_lowercase();
        assert!(
            !name.ends_with(".db")
                && !name.ends_with(".sqlite")
                && !name.ends_with("-wal")
                && !name.ends_with("-shm")
        );
        let bytes = fs::read(path).unwrap();
        assert!(!String::from_utf8_lossy(&bytes).contains("encrypted-domain-value"));
        assert!(!bytes.windows(raw_key.len()).any(|window| window == raw_key));
    }
}

#[test]
fn publish_retry_after_rename_reuses_the_existing_logical_envelope() {
    let folder = tempfile::tempdir().unwrap();
    let db_dir = tempfile::tempdir().unwrap();
    let db = database(&db_dir, "retry.db");
    let keys = MemorySyncKeyStore::new();
    engine::configure(
        &db,
        &keys,
        folder.path(),
        &db.1,
        "correct horse battery staple",
    )
    .unwrap();
    save_schedule(&db, "crash-after-rename");

    let key = keys.get().unwrap().unwrap();
    let pending = {
        let connection = db.0.lock().unwrap();
        repository::pending(&connection).unwrap().remove(0)
    };
    let root = folder_transport::validate_folder(folder.path(), &db.1).unwrap();
    let envelope = Envelope::seal(
        &key,
        1,
        pending.device_id.clone(),
        pending.sequence,
        pending.change_id.clone(),
        pending.change_set_id.clone(),
        &pending.payload,
    )
    .unwrap();
    let original = serde_json::to_vec(&envelope).unwrap();
    let published = folder_transport::publish(
        &root,
        &pending.device_id,
        pending.sequence,
        &pending.change_id,
        &original,
    )
    .unwrap();

    engine::sync_once(&db, &keys).unwrap();

    assert_eq!(fs::read(published).unwrap(), original);
    assert!(repository::pending(&db.0.lock().unwrap())
        .unwrap()
        .is_empty());
}

#[test]
fn mark_published_crash_boundaries_retry_without_duplicate_envelopes() {
    for fault in [
        SyncFaultPoint::BeforeMarkPublished,
        SyncFaultPoint::AfterMarkPublished,
    ] {
        let folder = tempfile::tempdir().unwrap();
        let db_dir = tempfile::tempdir().unwrap();
        let db = database(&db_dir, "mark-published.db");
        let keys = MemorySyncKeyStore::new();
        engine::configure(
            &db,
            &keys,
            folder.path(),
            &db.1,
            "correct horse battery staple",
        )
        .unwrap();
        save_schedule(&db, "mark-published-boundary");

        assert_eq!(
            engine::sync_once_with_fault(&db, &keys, fault)
                .unwrap_err()
                .code,
            "sync_fault_injected"
        );
        engine::sync_once(&db, &keys).unwrap();

        assert!(repository::pending(&db.0.lock().unwrap())
            .unwrap()
            .is_empty());
        let envelopes = files_below(folder.path())
            .into_iter()
            .filter(|path| path.extension().is_some_and(|extension| extension == "wse"))
            .count();
        assert_eq!(envelopes, 1);
    }
}

#[test]
fn apply_and_checkpoint_crash_boundaries_are_atomic_and_retryable() {
    for fault in [
        ApplyFaultPoint::BeforeDomainApply,
        ApplyFaultPoint::AfterDomainApply,
        ApplyFaultPoint::BeforeCheckpoint,
        ApplyFaultPoint::AfterCheckpoint,
        ApplyFaultPoint::AfterCommit,
    ] {
        let db_dir = tempfile::tempdir().unwrap();
        let db = database(&db_dir, "apply-boundary.db");
        let remote = uuid::Uuid::new_v4().to_string();
        let change_id = uuid::Uuid::new_v4().to_string();
        let change_set_id = uuid::Uuid::new_v4().to_string();
        let payload = ChangePayload {
            schema_version: 2,
            entity_type: "schedule".into(),
            entity_id: "singleton".into(),
            operation: "upsert".into(),
            record_version: 1,
            hlc: Hlc {
                physical_ms: 100,
                counter: 0,
            },
            value: Some(crate::projection::schedule_fixture("apply-boundary")),
        };

        {
            let mut connection = db.0.lock().unwrap();
            assert_eq!(
                repository::apply_with_fault(
                    &mut connection,
                    &remote,
                    1,
                    &change_id,
                    &change_set_id,
                    &payload,
                    fault,
                )
                .unwrap_err()
                .code,
                "sync_fault_injected"
            );
        }

        let committed = fault == ApplyFaultPoint::AfterCommit;
        assert_eq!(
            documents::get(&db.0, "schedule").unwrap().is_some(),
            committed
        );
        assert_eq!(
            repository::checkpoint(&db.0.lock().unwrap(), &remote).unwrap(),
            u64::from(committed)
        );

        let mut connection = db.0.lock().unwrap();
        let result = repository::apply(
            &mut connection,
            &remote,
            1,
            &change_id,
            &change_set_id,
            &payload,
        )
        .unwrap();
        assert_eq!(result, if committed { "duplicate" } else { "applied" });
        assert_eq!(repository::checkpoint(&connection, &remote).unwrap(), 1);
        drop(connection);
        assert!(documents::get(&db.0, "schedule").unwrap().is_some());
    }
}

#[test]
fn invalid_recovery_passphrase_does_not_create_a_sync_key() {
    let folder = tempfile::tempdir().unwrap();
    let db_dir = tempfile::tempdir().unwrap();
    let db = database(&db_dir, "invalid-passphrase.db");
    let keys = MemorySyncKeyStore::new();

    assert_eq!(
        engine::configure(&db, &keys, folder.path(), &db.1, "too-short")
            .unwrap_err()
            .code,
        "validation_error"
    );
    assert_eq!(keys.get().unwrap(), None);
}

#[test]
fn public_sync_api_configures_recovers_runs_and_disables_without_exposing_key() {
    let folder = tempfile::tempdir().unwrap();
    let db_dir = tempfile::tempdir().unwrap();
    let db = database(&db_dir, "public-api.db");
    let store = Arc::new(MemorySyncKeyStore::new());
    let secrets = super::SyncSecrets(store.clone());

    let initial = super::status(&db, &secrets).unwrap();
    assert!(!initial.enabled);
    let configured = super::configure(
        &db,
        &secrets,
        folder.path().to_string_lossy().as_ref(),
        &db.1,
        "correct horse battery staple",
    )
    .unwrap();
    assert!(configured.enabled);
    assert!(configured.configured);
    assert!(super::sync_once(&db, &secrets).unwrap().enabled);

    let package =
        fs::read_to_string(folder.path().join("WorkoutSmartAppSync/v1/recovery/1.wsrk")).unwrap();
    let restored_store = Arc::new(MemorySyncKeyStore::new());
    let restored = super::SyncSecrets(restored_store.clone());
    super::import_recovery(&restored, &package, "correct horse battery staple").unwrap();
    assert_eq!(restored_store.get().unwrap(), store.get().unwrap());

    assert_eq!(
        super::retire_device(&db, "not-a-uuid").unwrap_err().code,
        "validation_error"
    );
    assert_eq!(super::compact_tombstones(&db).unwrap(), 0);
    let disabled = super::disable(&db, &secrets, false).unwrap();
    assert!(!disabled.enabled);
    assert!(store.get().unwrap().is_some());
}

fn payload(operation: &str, marker: Option<&str>, physical_ms: i64) -> ChangePayload {
    ChangePayload {
        schema_version: 2,
        entity_type: "schedule".into(),
        entity_id: "singleton".into(),
        operation: operation.into(),
        record_version: physical_ms,
        hlc: Hlc {
            physical_ms,
            counter: 0,
        },
        value: marker.map(|value| serde_json::json!({"marker": value})),
    }
}

#[test]
fn lww_delete_wins_and_stale_upsert_cannot_resurrect_document() {
    let db_dir = tempfile::tempdir().unwrap();
    let db = database(&db_dir, "lww-delete.db");
    let remote = uuid::Uuid::new_v4().to_string();
    let delete_id = uuid::Uuid::new_v4().to_string();
    let stale_id = uuid::Uuid::new_v4().to_string();
    let mut connection = db.0.lock().unwrap();

    assert_eq!(
        repository::apply(
            &mut connection,
            &remote,
            1,
            &delete_id,
            &uuid::Uuid::new_v4().to_string(),
            &payload("delete", None, 200),
        )
        .unwrap(),
        "applied"
    );
    assert_eq!(
        repository::apply(
            &mut connection,
            &remote,
            2,
            &stale_id,
            &uuid::Uuid::new_v4().to_string(),
            &payload("upsert", Some("stale-resurrection"), 100),
        )
        .unwrap(),
        "stale"
    );
    assert_eq!(repository::checkpoint(&connection, &remote).unwrap(), 2);
    drop(connection);
    assert!(documents::get(&db.0, "schedule").unwrap().is_none());
}

#[test]
fn sync_failure_is_sanitized_in_status_and_disable_can_delete_key() {
    let folder = tempfile::tempdir().unwrap();
    let db_dir = tempfile::tempdir().unwrap();
    let db = database(&db_dir, "status.db");
    let keys = MemorySyncKeyStore::new();
    engine::configure(
        &db,
        &keys,
        folder.path(),
        &db.1,
        "correct horse battery staple",
    )
    .unwrap();
    keys.delete().unwrap();

    assert_eq!(
        engine::sync_once(&db, &keys).unwrap_err().code,
        "sync_key_missing"
    );
    let failed = engine::status(&db, &keys).unwrap();
    assert_eq!(failed.last_error_code.as_deref(), Some("sync_key_missing"));
    keys.set([9; 32]).unwrap();
    let disabled = engine::disable(&db, &keys, true).unwrap();
    assert!(!disabled.enabled);
    assert_eq!(keys.get().unwrap(), None);
}

#[test]
fn gap_stops_checkpoint_and_corrupt_file_is_quarantined() {
    let folder = tempfile::tempdir().unwrap();
    let db_dir = tempfile::tempdir().unwrap();
    let source = database(&db_dir, "source.db");
    let target = database(&db_dir, "target.db");
    let source_keys = MemorySyncKeyStore::new();
    let target_keys = MemorySyncKeyStore(Mutex::new(None));
    engine::configure(
        &source,
        &source_keys,
        folder.path(),
        &source.1,
        "correct horse battery staple",
    )
    .unwrap();
    target_keys
        .set(source_keys.get().unwrap().unwrap())
        .unwrap();
    engine::configure(
        &target,
        &target_keys,
        folder.path(),
        &target.1,
        "correct horse battery staple",
    )
    .unwrap();
    save_schedule(&source, "first");
    save_schedule(&source, "second");
    engine::sync_once(&source, &source_keys).unwrap();
    let device_dir = fs::read_dir(folder.path().join("WorkoutSmartAppSync/v1/devices"))
        .unwrap()
        .flatten()
        .next()
        .unwrap()
        .path()
        .join("changes");
    let mut files = fs::read_dir(&device_dir)
        .unwrap()
        .flatten()
        .map(|entry| entry.path())
        .collect::<Vec<_>>();
    files.sort();
    fs::remove_file(&files[0]).unwrap();
    engine::sync_once(&target, &target_keys).unwrap();
    let checkpoints: i64 = target
        .0
        .lock()
        .unwrap()
        .query_row("SELECT COUNT(*) FROM sync_checkpoints", [], |row| {
            row.get(0)
        })
        .unwrap();
    assert_eq!(checkpoints, 0);
    fs::rename(&files[1], &files[0]).unwrap();
    fs::write(&files[0], b"not-an-envelope").unwrap();
    engine::sync_once(&target, &target_keys).unwrap();
    let quarantined: i64 = target
        .0
        .lock()
        .unwrap()
        .query_row("SELECT COUNT(*) FROM sync_quarantine", [], |row| row.get(0))
        .unwrap();
    assert_eq!(quarantined, 1);
}

#[test]
fn encrypted_ack_is_published_once_without_ack_loop() {
    let folder = tempfile::tempdir().unwrap();
    let db_dir = tempfile::tempdir().unwrap();
    let source = database(&db_dir, "ack-source.db");
    let observer = database(&db_dir, "ack-observer.db");
    let source_keys = MemorySyncKeyStore::new();
    let observer_keys = MemorySyncKeyStore::new();
    engine::configure(
        &source,
        &source_keys,
        folder.path(),
        &source.1,
        "correct horse battery staple",
    )
    .unwrap();
    observer_keys
        .set(source_keys.get().unwrap().unwrap())
        .unwrap();
    engine::configure(
        &observer,
        &observer_keys,
        folder.path(),
        &observer.1,
        "correct horse battery staple",
    )
    .unwrap();
    let source_id = local_device(&source);
    let observer_id = local_device(&observer);

    save_schedule(&source, "ack-domain");
    engine::sync_once(&source, &source_keys).unwrap();
    engine::sync_once(&observer, &observer_keys).unwrap();
    assert_eq!(
        repository::pending(&observer.0.lock().unwrap())
            .unwrap()
            .len(),
        1
    );
    engine::sync_once(&observer, &observer_keys).unwrap();
    engine::sync_once(&source, &source_keys).unwrap();

    let ack: i64 = source.0.lock().unwrap().query_row(
        "SELECT contiguous_sequence FROM sync_device_ack WHERE observer_device_id=?1 AND source_device_id=?2",
        rusqlite::params![observer_id,source_id],
        |row| row.get(0),
    ).unwrap();
    assert_eq!(ack, 1);
    assert!(repository::pending(&source.0.lock().unwrap())
        .unwrap()
        .is_empty());
}

#[test]
fn tombstone_compaction_requires_exact_active_device_ack() {
    let db_dir = tempfile::tempdir().unwrap();
    let db = database(&db_dir, "compaction.db");
    let remote = uuid::Uuid::new_v4().to_string();
    let peer = uuid::Uuid::new_v4().to_string();
    let change = uuid::Uuid::new_v4().to_string();
    {
        let mut connection = db.0.lock().unwrap();
        repository::apply(
            &mut connection,
            &remote,
            7,
            &change,
            &uuid::Uuid::new_v4().to_string(),
            &payload("delete", None, 700),
        )
        .unwrap();
        connection.execute(
            "UPDATE sync_entity_heads SET deleted_at_utc='2020-01-01 00:00:00' WHERE entity_type='schedule'",
            [],
        ).unwrap();
        connection
            .execute(
                "INSERT INTO sync_devices(device_id,display_name) VALUES(?1,'Peer')",
                [&peer],
            )
            .unwrap();
        connection.execute(
            "INSERT INTO sync_device_ack(observer_device_id,source_device_id,contiguous_sequence) VALUES(?1,?2,6)",
            rusqlite::params![peer,remote],
        ).unwrap();
    }
    assert_eq!(engine::compact_tombstones(&db, 2_000_000_000).unwrap(), 0);
    db.0.lock().unwrap().execute(
        "UPDATE sync_device_ack SET contiguous_sequence=7 WHERE observer_device_id=?1 AND source_device_id=?2",
        rusqlite::params![peer,remote],
    ).unwrap();
    assert_eq!(engine::compact_tombstones(&db, 2_000_000_000).unwrap(), 1);
}

#[test]
fn retirement_is_encrypted_and_stops_the_retired_device() {
    let folder = tempfile::tempdir().unwrap();
    let db_dir = tempfile::tempdir().unwrap();
    let controller = database(&db_dir, "controller.db");
    let retiring = database(&db_dir, "retiring.db");
    let controller_keys = MemorySyncKeyStore::new();
    let retiring_keys = MemorySyncKeyStore::new();
    engine::configure(
        &controller,
        &controller_keys,
        folder.path(),
        &controller.1,
        "correct horse battery staple",
    )
    .unwrap();
    retiring_keys
        .set(controller_keys.get().unwrap().unwrap())
        .unwrap();
    engine::configure(
        &retiring,
        &retiring_keys,
        folder.path(),
        &retiring.1,
        "correct horse battery staple",
    )
    .unwrap();
    let retiring_id = local_device(&retiring);
    save_schedule(&retiring, "announce-retiring-device");
    engine::sync_once(&retiring, &retiring_keys).unwrap();
    engine::sync_once(&controller, &controller_keys).unwrap();

    engine::retire_device(&controller, &retiring_id).unwrap();
    engine::sync_once(&controller, &controller_keys).unwrap();
    engine::sync_once(&retiring, &retiring_keys).unwrap();
    assert_eq!(
        engine::sync_once(&retiring, &retiring_keys)
            .unwrap_err()
            .code,
        "sync_device_retired"
    );
}

#[test]
fn pantry_dependency_stays_pending_until_food_parent_exists() {
    let folder = tempfile::tempdir().unwrap();
    let db_dir = tempfile::tempdir().unwrap();
    let target = database(&db_dir, "pending-dependency.db");
    let keys = MemorySyncKeyStore::new();
    engine::configure(
        &target,
        &keys,
        folder.path(),
        &target.1,
        "correct horse battery staple",
    )
    .unwrap();
    let remote = uuid::Uuid::new_v4().to_string();
    let change_id = uuid::Uuid::new_v4().to_string();
    let change_set_id = uuid::Uuid::new_v4().to_string();
    let pantry = ChangePayload {
        schema_version: 1,
        entity_type: "pantry".into(),
        entity_id: "singleton".into(),
        operation: "upsert".into(),
        record_version: 1,
        hlc: Hlc {
            physical_ms: 100,
            counter: 0,
        },
        value: Some(serde_json::json!({
            "items":[{"id":"pantry-rice","foodId":"rice","quantityGrams":500,"expiresOn":"2026-12-01","location":"Bếp"}],
            "consumedKeys":[],"plans":[]
        })),
    };
    let envelope = Envelope::seal(
        &keys.get().unwrap().unwrap(),
        1,
        remote.clone(),
        1,
        change_id.clone(),
        change_set_id,
        &pantry,
    )
    .unwrap();
    let root = folder_transport::validate_folder(folder.path(), &target.1).unwrap();
    folder_transport::publish(
        &root,
        &remote,
        1,
        &change_id,
        &serde_json::to_vec(&envelope).unwrap(),
    )
    .unwrap();

    engine::sync_once(&target, &keys).unwrap();
    let first: (i64, u64) = {
        let connection = target.0.lock().unwrap();
        let pending = connection
            .query_row("SELECT COUNT(*) FROM sync_pending_changes", [], |row| {
                row.get(0)
            })
            .unwrap();
        (
            pending,
            repository::checkpoint(&connection, &remote).unwrap(),
        )
    };
    assert_eq!(first, (1, 0));
    assert!(documents::get(&target.0, "pantry").unwrap().is_none());

    documents::save(&target.0, documents::DocumentInput {
        key: "nutrition".into(), schema_version: 1,
        payload: serde_json::json!({
            "foods":[{"id":"rice","name":"Cơm","calories":130,"protein":2.7,"carbs":28.2,"fat":0.3,"provenance":"custom","verified":true,"allergens":[],"dietaryTags":["vegan"],"conversions":[]}],
            "metrics":[],"meals":[],"policy":{"allergens":[],"diet":"omnivore"}
        }),
    }).unwrap();
    engine::sync_once(&target, &keys).unwrap();

    let connection = target.0.lock().unwrap();
    assert_eq!(
        connection
            .query_row("SELECT COUNT(*) FROM sync_pending_changes", [], |row| row
                .get::<_, i64>(
                0
            ))
            .unwrap(),
        0
    );
    assert_eq!(repository::checkpoint(&connection, &remote).unwrap(), 1);
    drop(connection);
    assert!(documents::get(&target.0, "pantry").unwrap().is_some());
}

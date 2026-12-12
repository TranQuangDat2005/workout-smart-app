use crate::CommandError;
use std::{
    fs::{self, OpenOptions},
    io::Write,
    path::{Path, PathBuf},
};

const ROOT: &str = "WorkoutSmartAppSync";
const PROTOCOL: &[u8] = b"{\"formatVersion\":1,\"appNamespace\":\"WorkoutSmartApp\"}";

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum PublishFaultPoint {
    TempCreated,
    BytesWritten,
    FileFlushed,
    FileRenamed,
}

fn valid_id(value: &str) -> bool {
    uuid::Uuid::parse_str(value).is_ok()
}

fn reject_symlink(path: &Path) -> Result<(), CommandError> {
    if fs::symlink_metadata(path)
        .map(|metadata| metadata.file_type().is_symlink())
        .unwrap_or(false)
    {
        return Err(CommandError::typed(
            "sync_unsafe_path",
            "Thư mục đồng bộ không được chứa liên kết biểu tượng",
        ));
    }
    Ok(())
}

fn envelope_path(root: &Path, device_id: &str, sequence: u64, change_id: &str) -> PathBuf {
    root.join("devices")
        .join(device_id)
        .join("changes")
        .join(format!("{sequence:020}.{change_id}.wse"))
}

pub(crate) fn read_published(
    root: &Path,
    device_id: &str,
    sequence: u64,
    change_id: &str,
) -> Result<Option<Vec<u8>>, CommandError> {
    if sequence == 0 || !valid_id(device_id) || !valid_id(change_id) {
        return Err(CommandError::typed(
            "sync_invalid_envelope",
            "Định danh envelope không hợp lệ",
        ));
    }
    let path = envelope_path(root, device_id, sequence, change_id);
    reject_symlink(&path)?;
    match fs::read(path) {
        Ok(bytes) => Ok(Some(bytes)),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(_) => Err(CommandError::typed(
            "sync_folder_unavailable",
            "Không thể đọc envelope đã publish",
        )),
    }
}

pub(crate) fn validate_folder(
    selected: &Path,
    database_path: &Path,
) -> Result<PathBuf, CommandError> {
    let selected = selected.canonicalize().map_err(|_| {
        CommandError::typed("sync_folder_unavailable", "Không thể mở thư mục đồng bộ")
    })?;
    if !selected.is_dir() || selected.parent().is_none() {
        return Err(CommandError::validation(
            "Phải chọn một thư mục không phải thư mục gốc",
        ));
    }
    let database = database_path
        .canonicalize()
        .unwrap_or_else(|_| database_path.to_path_buf());
    let app_data = database.parent().unwrap_or(database_path);
    if selected.starts_with(app_data) || app_data.starts_with(&selected) {
        return Err(CommandError::validation(
            "Thư mục đồng bộ không được chứa database ứng dụng",
        ));
    }
    let namespace = selected.join(ROOT);
    reject_symlink(&namespace)?;
    let root = namespace.join("v1");
    reject_symlink(&root)?;
    reject_symlink(&root.join("devices"))?;
    fs::create_dir_all(root.join("devices")).map_err(|_| {
        CommandError::typed("sync_folder_unavailable", "Không thể ghi thư mục đồng bộ")
    })?;
    let protocol = root.join("protocol.json");
    reject_symlink(&protocol)?;
    if !protocol.exists() {
        fs::write(&protocol, PROTOCOL).map_err(|_| {
            CommandError::typed(
                "sync_folder_unavailable",
                "Không thể khởi tạo thư mục đồng bộ",
            )
        })?;
    } else if fs::read(&protocol).map_err(|_| {
        CommandError::typed("sync_folder_unavailable", "Không thể đọc protocol đồng bộ")
    })? != PROTOCOL
    {
        return Err(CommandError::typed(
            "sync_protocol_mismatch",
            "Thư mục không dùng protocol WorkoutSmartApp v1",
        ));
    }
    Ok(root)
}

pub(crate) fn publish(
    root: &Path,
    device_id: &str,
    sequence: u64,
    change_id: &str,
    bytes: &[u8],
) -> Result<PathBuf, CommandError> {
    publish_inner(root, device_id, sequence, change_id, bytes, |_| Ok(()))
}

#[cfg(test)]
pub(crate) fn publish_with_fault(
    root: &Path,
    device_id: &str,
    sequence: u64,
    change_id: &str,
    bytes: &[u8],
    fault_point: PublishFaultPoint,
) -> Result<PathBuf, CommandError> {
    publish_inner(root, device_id, sequence, change_id, bytes, |point| {
        if point == fault_point {
            Err(CommandError::typed(
                "sync_fault_injected",
                "Mô phỏng gián đoạn đồng bộ",
            ))
        } else {
            Ok(())
        }
    })
}

fn publish_inner(
    root: &Path,
    device_id: &str,
    sequence: u64,
    change_id: &str,
    bytes: &[u8],
    mut inject: impl FnMut(PublishFaultPoint) -> Result<(), CommandError>,
) -> Result<PathBuf, CommandError> {
    if sequence == 0 || !valid_id(device_id) || !valid_id(change_id) {
        return Err(CommandError::typed(
            "sync_invalid_envelope",
            "Định danh envelope không hợp lệ",
        ));
    }
    let devices = root.join("devices");
    reject_symlink(&devices)?;
    let device_root = devices.join(device_id);
    reject_symlink(&device_root)?;
    let changes = device_root.join("changes");
    reject_symlink(&changes)?;
    fs::create_dir_all(&changes).map_err(|_| {
        CommandError::typed(
            "sync_folder_unavailable",
            "Không thể tạo namespace thiết bị",
        )
    })?;
    let final_path = envelope_path(root, device_id, sequence, change_id);
    if final_path.exists() {
        return if fs::read(&final_path).ok().as_deref() == Some(bytes) {
            Ok(final_path)
        } else {
            Err(CommandError::typed(
                "sync_immutable_conflict",
                "Envelope đã tồn tại nhưng không khớp",
            ))
        };
    }
    let stale_prefix = format!(".{change_id}.");
    if let Ok(entries) = fs::read_dir(&changes) {
        for entry in entries.flatten() {
            let name = entry.file_name();
            let name = name.to_string_lossy();
            if name.starts_with(&stale_prefix) && name.ends_with(".tmp") {
                let _ = fs::remove_file(entry.path());
            }
        }
    }
    let temp = changes.join(format!(".{change_id}.{}.tmp", uuid::Uuid::new_v4()));
    let mut file = OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&temp)
        .map_err(|_| {
            CommandError::typed("sync_folder_unavailable", "Không thể tạo file tạm đồng bộ")
        })?;
    inject(PublishFaultPoint::TempCreated)?;
    if file.write_all(bytes).is_err() {
        drop(file);
        let _ = fs::remove_file(&temp);
        return Err(CommandError::typed(
            "sync_folder_unavailable",
            "Không thể ghi envelope",
        ));
    }
    inject(PublishFaultPoint::BytesWritten)?;
    if file.sync_all().is_err() {
        drop(file);
        let _ = fs::remove_file(&temp);
        return Err(CommandError::typed(
            "sync_folder_unavailable",
            "Không thể flush envelope",
        ));
    }
    inject(PublishFaultPoint::FileFlushed)?;
    drop(file);
    fs::rename(&temp, &final_path).map_err(|_| {
        let _ = fs::remove_file(&temp);
        CommandError::typed(
            "sync_folder_unavailable",
            "Không thể publish envelope atomically",
        )
    })?;
    inject(PublishFaultPoint::FileRenamed)?;
    Ok(final_path)
}

pub(crate) fn device_envelopes(root: &Path) -> Result<Vec<(String, u64, PathBuf)>, CommandError> {
    let mut output = Vec::new();
    let devices = root.join("devices");
    for device in fs::read_dir(devices).map_err(|_| {
        CommandError::typed("sync_folder_unavailable", "Không thể quét thư mục đồng bộ")
    })? {
        let device = device.map_err(|_| {
            CommandError::typed(
                "sync_folder_unavailable",
                "Không thể đọc namespace thiết bị",
            )
        })?;
        let device_type = device.file_type().map_err(|_| {
            CommandError::typed("sync_folder_unavailable", "Không thể đọc loại namespace")
        })?;
        if !device_type.is_dir() || device_type.is_symlink() {
            continue;
        }
        let device_id = device.file_name().to_string_lossy().to_string();
        if uuid::Uuid::parse_str(&device_id).is_err() {
            continue;
        }
        let changes = device.path().join("changes");
        let Ok(entries) = fs::read_dir(changes) else {
            continue;
        };
        for entry in entries.flatten() {
            let Ok(file_type) = entry.file_type() else {
                continue;
            };
            if !file_type.is_file() || file_type.is_symlink() {
                continue;
            }
            let name = entry.file_name().to_string_lossy().to_string();
            let Some(without_extension) = name.strip_suffix(".wse") else {
                continue;
            };
            let Some((sequence, change_id)) = without_extension.split_once('.') else {
                continue;
            };
            if sequence.len() != 20 || !valid_id(change_id) {
                continue;
            }
            let Ok(sequence) = sequence.parse::<u64>() else {
                continue;
            };
            if sequence > 0 {
                output.push((device_id.clone(), sequence, entry.path()));
            }
        }
    }
    output.sort_by(|left, right| (&left.0, left.1).cmp(&(&right.0, right.1)));
    Ok(output)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn atomic_publish_is_idempotent_and_immutable() {
        let selected = tempfile::tempdir().unwrap();
        let db_dir = tempfile::tempdir().unwrap();
        let db = db_dir.path().join("app.db");
        fs::write(&db, b"db").unwrap();
        let root = validate_folder(selected.path(), &db).unwrap();
        let device = uuid::Uuid::new_v4().to_string();
        let change = uuid::Uuid::new_v4().to_string();
        let first = publish(&root, &device, 1, &change, b"ciphertext").unwrap();
        assert_eq!(
            publish(&root, &device, 1, &change, b"ciphertext").unwrap(),
            first
        );
        assert_eq!(
            publish(&root, &device, 1, &change, b"different")
                .unwrap_err()
                .code,
            "sync_immutable_conflict"
        );
        assert_eq!(device_envelopes(&root).unwrap().len(), 1);
    }

    #[test]
    fn crash_boundaries_retry_to_one_immutable_envelope() {
        for fault in [
            PublishFaultPoint::TempCreated,
            PublishFaultPoint::BytesWritten,
            PublishFaultPoint::FileFlushed,
            PublishFaultPoint::FileRenamed,
        ] {
            let selected = tempfile::tempdir().unwrap();
            let db_dir = tempfile::tempdir().unwrap();
            let db = db_dir.path().join("app.db");
            fs::write(&db, b"db").unwrap();
            let root = validate_folder(selected.path(), &db).unwrap();
            let device = uuid::Uuid::new_v4().to_string();
            let change = uuid::Uuid::new_v4().to_string();

            assert_eq!(
                publish_with_fault(&root, &device, 1, &change, b"ciphertext", fault)
                    .unwrap_err()
                    .code,
                "sync_fault_injected"
            );
            let final_path = publish(&root, &device, 1, &change, b"ciphertext").unwrap();
            assert_eq!(fs::read(final_path).unwrap(), b"ciphertext");
            assert_eq!(device_envelopes(&root).unwrap().len(), 1);

            let changes = root.join("devices").join(&device).join("changes");
            assert!(fs::read_dir(changes)
                .unwrap()
                .flatten()
                .all(|entry| { !entry.file_name().to_string_lossy().ends_with(".tmp") }));
        }
    }

    #[test]
    fn rejects_database_parent() {
        let dir = tempfile::tempdir().unwrap();
        let db = dir.path().join("app.db");
        fs::write(&db, b"db").unwrap();
        assert_eq!(
            validate_folder(dir.path(), &db).unwrap_err().code,
            "validation_error"
        );
    }

    #[test]
    fn rejects_protocol_tamper_and_invalid_identifiers() {
        let selected = tempfile::tempdir().unwrap();
        let db_dir = tempfile::tempdir().unwrap();
        let db = db_dir.path().join("app.db");
        fs::write(&db, b"db").unwrap();
        let root = validate_folder(selected.path(), &db).unwrap();
        assert_eq!(
            publish(
                &root,
                "../escape",
                1,
                &uuid::Uuid::new_v4().to_string(),
                b"x"
            )
            .unwrap_err()
            .code,
            "sync_invalid_envelope"
        );
        fs::write(root.join("protocol.json"), b"{\"formatVersion\":99}").unwrap();
        assert_eq!(
            validate_folder(selected.path(), &db).unwrap_err().code,
            "sync_protocol_mismatch"
        );
    }

    #[test]
    fn scan_ignores_malformed_names_and_non_files() {
        let selected = tempfile::tempdir().unwrap();
        let db_dir = tempfile::tempdir().unwrap();
        let db = db_dir.path().join("app.db");
        fs::write(&db, b"db").unwrap();
        let root = validate_folder(selected.path(), &db).unwrap();
        let device = uuid::Uuid::new_v4().to_string();
        let changes = root.join("devices").join(&device).join("changes");
        fs::create_dir_all(changes.join("00000000000000000001.fake.wse")).unwrap();
        fs::write(changes.join("not-a-sequence.wse"), b"x").unwrap();
        fs::write(changes.join("00000000000000000000.fake.wse"), b"x").unwrap();
        assert!(device_envelopes(&root).unwrap().is_empty());
    }
}

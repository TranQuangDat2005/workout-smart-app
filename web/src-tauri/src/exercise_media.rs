use crate::{CommandError, Database};
use rusqlite::params;
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::{fs, io::Write, path::Path};

const MAX_BYTES: u64 = 25 * 1024 * 1024;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct MediaAsset {
    id: String,
    mime_type: &'static str,
    byte_size: u64,
}

fn media_type(path: &Path) -> Result<(&'static str, &'static str), CommandError> {
    let extension = path
        .extension()
        .and_then(|value| value.to_str())
        .unwrap_or_default()
        .to_ascii_lowercase();
    match extension.as_str() {
        "jpg" | "jpeg" => Ok(("jpg", "image/jpeg")),
        "png" => Ok(("png", "image/png")),
        "webp" => Ok(("webp", "image/webp")),
        "gif" => Ok(("gif", "image/gif")),
        "mp4" => Ok(("mp4", "video/mp4")),
        _ => Err(CommandError::validation(
            "Media chỉ hỗ trợ JPG, PNG, WebP, GIF hoặc MP4",
        )),
    }
}

pub(crate) fn import(db: &Database, source: &Path) -> Result<MediaAsset, CommandError> {
    let source = source
        .canonicalize()
        .map_err(|_| CommandError::validation("Không thể mở media đã chọn"))?;
    let metadata = source
        .metadata()
        .map_err(|_| CommandError::validation("Không thể đọc media đã chọn"))?;
    if !metadata.is_file() || metadata.len() == 0 || metadata.len() > MAX_BYTES {
        return Err(CommandError::validation(
            "Media phải là file 1 byte đến 25 MiB",
        ));
    }
    let (extension, mime_type) = media_type(&source)?;
    let bytes =
        fs::read(&source).map_err(|_| CommandError::validation("Không thể đọc media đã chọn"))?;
    let hash = format!("{:x}", Sha256::digest(&bytes));
    let id = format!("media-{hash}");
    let relative = format!("media/exercises/{hash}.{extension}");
    let app_data =
        db.1.parent()
            .ok_or_else(|| CommandError::typed("media_store_error", "Không xác định app data"))?;
    let directory = app_data.join("media").join("exercises");
    fs::create_dir_all(&directory).map_err(|_| {
        CommandError::typed("media_store_error", "Không thể tạo managed media directory")
    })?;
    let final_path = directory.join(format!("{hash}.{extension}"));
    if !final_path.exists() {
        let temporary = directory.join(format!(".{hash}.{}.tmp", uuid::Uuid::new_v4()));
        let mut file = fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&temporary)
            .map_err(|_| CommandError::typed("media_store_error", "Không thể tạo media tạm"))?;
        file.write_all(&bytes)
            .and_then(|_| file.sync_all())
            .map_err(|_| CommandError::typed("media_store_error", "Không thể flush media"))?;
        fs::rename(&temporary, &final_path).map_err(|_| {
            CommandError::typed("media_store_error", "Không thể lưu media atomically")
        })?;
    }
    db.0.lock().map_err(|_| CommandError::database())?.execute(
        "INSERT INTO exercise_media(id,sha256,managed_relative_path,mime_type,byte_size) VALUES(?1,?2,?3,?4,?5) ON CONFLICT(sha256) DO NOTHING",
        params![id,hash,relative,mime_type,metadata.len() as i64],
    ).map_err(|_| CommandError::database())?;
    Ok(MediaAsset {
        id,
        mime_type,
        byte_size: metadata.len(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::Database;

    #[test]
    fn imports_allowed_media_by_hash_idempotently() {
        let dir = tempfile::tempdir().unwrap();
        let db = Database::open(&dir.path().join("app/workoutsmart.db")).unwrap();
        let source = dir.path().join("photo.png");
        fs::write(&source, b"not-real-image-but-bounded-test-bytes").unwrap();
        let first = import(&db, &source).unwrap();
        let second = import(&db, &source).unwrap();
        assert_eq!(first.id, second.id);
        let count: i64 =
            db.0.lock()
                .unwrap()
                .query_row("SELECT COUNT(*) FROM exercise_media", [], |row| row.get(0))
                .unwrap();
        assert_eq!(count, 1);
        assert!(dir
            .path()
            .join("app/media/exercises")
            .read_dir()
            .unwrap()
            .next()
            .is_some());
    }

    #[test]
    fn rejects_unsupported_or_oversized_media() {
        let dir = tempfile::tempdir().unwrap();
        let db = Database::open(&dir.path().join("app.db")).unwrap();
        let text = dir.path().join("note.txt");
        fs::write(&text, b"text").unwrap();
        assert_eq!(import(&db, &text).unwrap_err().code, "validation_error");
        let large = dir.path().join("large.png");
        let file = fs::File::create(&large).unwrap();
        file.set_len(MAX_BYTES + 1).unwrap();
        assert_eq!(import(&db, &large).unwrap_err().code, "validation_error");
    }

    #[test]
    fn rejects_missing_directory_and_empty_inputs() {
        let dir = tempfile::tempdir().unwrap();
        let db = Database::open(&dir.path().join("app.db")).unwrap();

        assert_eq!(
            import(&db, &dir.path().join("missing.png"))
                .unwrap_err()
                .code,
            "validation_error"
        );
        assert_eq!(
            import(&db, dir.path()).unwrap_err().code,
            "validation_error"
        );

        let empty = dir.path().join("empty.PNG");
        fs::write(&empty, []).unwrap();
        assert_eq!(import(&db, &empty).unwrap_err().code, "validation_error");
    }

    #[test]
    fn recognizes_every_supported_media_type_case_insensitively() {
        assert_eq!(media_type(Path::new("photo.JPEG")).unwrap().1, "image/jpeg");
        assert_eq!(media_type(Path::new("photo.webp")).unwrap().1, "image/webp");
        assert_eq!(
            media_type(Path::new("animation.gif")).unwrap().1,
            "image/gif"
        );
        assert_eq!(media_type(Path::new("demo.mp4")).unwrap().1, "video/mp4");
        assert_eq!(
            media_type(Path::new("no-extension")).unwrap_err().code,
            "validation_error"
        );
    }
}

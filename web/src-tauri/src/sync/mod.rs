#[cfg(test)]
mod domain_integration_tests;
mod engine;
mod envelope;
mod folder_transport;
mod hlc;
mod key_store;
mod recovery;
pub(crate) mod repository;

use crate::{CommandError, Database};
use std::{path::Path, sync::Arc};

pub(crate) use engine::SyncStatus;
#[cfg(test)]
pub(crate) use envelope::ChangePayload;
#[cfg(test)]
pub(crate) use hlc::Hlc;
pub(crate) use key_store::KeyringSyncKeyStore;
pub(crate) struct SyncSecrets(pub(crate) Arc<dyn key_store::SyncKeyStore>);

pub(crate) fn status(db: &Database, secrets: &SyncSecrets) -> Result<SyncStatus, CommandError> {
    engine::status(db, secrets.0.as_ref())
}
pub(crate) fn configure(
    db: &Database,
    secrets: &SyncSecrets,
    folder: &str,
    database_path: &Path,
    passphrase: &str,
) -> Result<SyncStatus, CommandError> {
    engine::configure(
        db,
        secrets.0.as_ref(),
        Path::new(folder),
        database_path,
        passphrase,
    )
}
pub(crate) fn sync_once(db: &Database, secrets: &SyncSecrets) -> Result<SyncStatus, CommandError> {
    engine::sync_once(db, secrets.0.as_ref())
}
pub(crate) fn import_recovery(
    secrets: &SyncSecrets,
    package: &str,
    passphrase: &str,
) -> Result<(), CommandError> {
    engine::import_recovery(secrets.0.as_ref(), package, passphrase)
}
pub(crate) fn retire_device(db: &Database, device_id: &str) -> Result<(), CommandError> {
    engine::retire_device(db, device_id)
}
pub(crate) fn disable(
    db: &Database,
    secrets: &SyncSecrets,
    delete_local_key: bool,
) -> Result<SyncStatus, CommandError> {
    engine::disable(db, secrets.0.as_ref(), delete_local_key)
}
pub(crate) fn compact_tombstones(db: &Database) -> Result<usize, CommandError> {
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs() as i64;
    engine::compact_tombstones(db, now)
}

#[cfg(test)]
mod tests;

use crate::CommandError;
use base64::{engine::general_purpose::STANDARD, Engine};
#[cfg(test)]
use std::sync::Mutex;

const SERVICE: &str = "com.workoutsmart.desktop";
const ACCOUNT: &str = "sync/data-key/v1";

pub(crate) trait SyncKeyStore: Send + Sync {
    fn set(&self, key: [u8; 32]) -> Result<(), CommandError>;
    fn get(&self) -> Result<Option<[u8; 32]>, CommandError>;
    fn delete(&self) -> Result<(), CommandError>;
}

pub(crate) struct KeyringSyncKeyStore {
    service: String,
    account: String,
}

impl Default for KeyringSyncKeyStore {
    fn default() -> Self {
        Self {
            service: SERVICE.into(),
            account: ACCOUNT.into(),
        }
    }
}

impl KeyringSyncKeyStore {
    fn entry(&self) -> Result<keyring::Entry, CommandError> {
        keyring::Entry::new(&self.service, &self.account).map_err(|_| {
            CommandError::typed(
                "credential_store_unavailable",
                "Không thể mở kho khóa đồng bộ",
            )
        })
    }
}

impl SyncKeyStore for KeyringSyncKeyStore {
    fn set(&self, key: [u8; 32]) -> Result<(), CommandError> {
        self.entry()?
            .set_password(&STANDARD.encode(key))
            .map_err(|_| {
                CommandError::typed("credential_store_unavailable", "Không thể lưu khóa đồng bộ")
            })
    }
    fn get(&self) -> Result<Option<[u8; 32]>, CommandError> {
        match self.entry()?.get_password() {
            Ok(encoded) => {
                let bytes = STANDARD.decode(encoded).map_err(|_| {
                    CommandError::typed(
                        "sync_key_invalid",
                        "Khóa đồng bộ trong hệ điều hành không hợp lệ",
                    )
                })?;
                Ok(Some(bytes.try_into().map_err(|_| {
                    CommandError::typed(
                        "sync_key_invalid",
                        "Khóa đồng bộ trong hệ điều hành không hợp lệ",
                    )
                })?))
            }
            Err(keyring::Error::NoEntry) => Ok(None),
            Err(_) => Err(CommandError::typed(
                "credential_store_unavailable",
                "Không thể đọc khóa đồng bộ",
            )),
        }
    }
    fn delete(&self) -> Result<(), CommandError> {
        match self.entry()?.delete_credential() {
            Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
            Err(_) => Err(CommandError::typed(
                "credential_store_unavailable",
                "Không thể xóa khóa đồng bộ",
            )),
        }
    }
}

#[cfg(test)]
pub(crate) struct MemorySyncKeyStore(pub(crate) Mutex<Option<[u8; 32]>>);
#[cfg(test)]
impl MemorySyncKeyStore {
    pub(crate) fn new() -> Self {
        Self(Mutex::new(None))
    }
}
#[cfg(test)]
impl SyncKeyStore for MemorySyncKeyStore {
    fn set(&self, key: [u8; 32]) -> Result<(), CommandError> {
        *self.0.lock().unwrap() = Some(key);
        Ok(())
    }
    fn get(&self) -> Result<Option<[u8; 32]>, CommandError> {
        Ok(*self.0.lock().unwrap())
    }
    fn delete(&self) -> Result<(), CommandError> {
        *self.0.lock().unwrap() = None;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn memory_store_lifecycle() {
        let store = MemorySyncKeyStore::new();
        assert_eq!(store.get().unwrap(), None);
        store.set([8; 32]).unwrap();
        assert_eq!(store.get().unwrap(), Some([8; 32]));
        store.delete().unwrap();
        assert_eq!(store.get().unwrap(), None);
    }

    #[cfg(target_os = "windows")]
    #[test]
    #[ignore = "requires interactive Windows Credential Manager"]
    fn windows_keyring_round_trip_and_delete() {
        let store = KeyringSyncKeyStore {
            service: format!("{SERVICE}.smoke"),
            account: format!("{ACCOUNT}/{}", uuid::Uuid::new_v4()),
        };
        let result = (|| {
            assert_eq!(store.get()?, None);
            store.set([0xA5; 32])?;
            assert_eq!(store.get()?, Some([0xA5; 32]));
            Ok::<(), CommandError>(())
        })();
        let cleanup = store.delete();
        result.unwrap();
        cleanup.unwrap();
        assert_eq!(store.get().unwrap(), None);
    }
}

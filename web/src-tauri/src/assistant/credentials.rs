use crate::CommandError;
use secrecy::{ExposeSecret, SecretString};
#[cfg(test)]
use std::{collections::HashMap, sync::Mutex};

const SERVICE: &str = "com.workoutsmart.desktop";
const ACCOUNT: &str = "assistant/provider/openai";

pub(crate) trait SecretStore: Send + Sync {
    fn set(&self, value: SecretString) -> Result<(), CommandError>;
    fn get(&self) -> Result<Option<SecretString>, CommandError>;
    fn delete(&self) -> Result<(), CommandError>;
}

pub(crate) struct KeyringSecretStore {
    service: String,
    account: String,
}

impl Default for KeyringSecretStore {
    fn default() -> Self {
        Self {
            service: SERVICE.into(),
            account: ACCOUNT.into(),
        }
    }
}

impl KeyringSecretStore {
    fn entry(&self) -> Result<keyring::Entry, CommandError> {
        keyring::Entry::new(&self.service, &self.account).map_err(|_| {
            CommandError::typed(
                "credential_store_unavailable",
                "Không thể mở kho bí mật hệ điều hành",
            )
        })
    }
}

impl SecretStore for KeyringSecretStore {
    fn set(&self, value: SecretString) -> Result<(), CommandError> {
        self.entry()?
            .set_password(value.expose_secret())
            .map_err(|_| {
                CommandError::typed("credential_store_unavailable", "Không thể lưu khóa API")
            })
    }

    fn get(&self) -> Result<Option<SecretString>, CommandError> {
        match self.entry()?.get_password() {
            Ok(value) => Ok(Some(SecretString::from(value))),
            Err(keyring::Error::NoEntry) => Ok(None),
            Err(_) => Err(CommandError::typed(
                "credential_store_unavailable",
                "Không thể đọc trạng thái khóa API",
            )),
        }
    }

    fn delete(&self) -> Result<(), CommandError> {
        match self.entry()?.delete_credential() {
            Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
            Err(_) => Err(CommandError::typed(
                "credential_store_unavailable",
                "Không thể xóa khóa API",
            )),
        }
    }
}

#[cfg(all(test, target_os = "windows"))]
mod windows_tests {
    use super::*;

    #[test]
    #[ignore = "requires interactive Windows Credential Manager"]
    fn keyring_secret_round_trip_and_delete() {
        let store = KeyringSecretStore {
            service: format!("{SERVICE}.smoke"),
            account: format!("{ACCOUNT}/{}", uuid::Uuid::new_v4()),
        };
        let result = (|| {
            assert!(store.get()?.is_none());
            store.set(SecretString::from("smoke-api-key"))?;
            let loaded = store.get()?.expect("credential must exist");
            assert_eq!(loaded.expose_secret(), "smoke-api-key");
            Ok::<(), CommandError>(())
        })();
        let cleanup = store.delete();
        result.unwrap();
        cleanup.unwrap();
        assert!(store.get().unwrap().is_none());
    }
}

#[cfg(test)]
pub(crate) struct MemorySecretStore {
    values: Mutex<HashMap<String, SecretString>>,
}

#[cfg(test)]
impl MemorySecretStore {
    pub(crate) fn new() -> Self {
        Self {
            values: Mutex::new(HashMap::new()),
        }
    }
}

#[cfg(test)]
impl SecretStore for MemorySecretStore {
    fn set(&self, value: SecretString) -> Result<(), CommandError> {
        self.values
            .lock()
            .map_err(|_| CommandError::database())?
            .insert(ACCOUNT.into(), value);
        Ok(())
    }

    fn get(&self) -> Result<Option<SecretString>, CommandError> {
        Ok(self
            .values
            .lock()
            .map_err(|_| CommandError::database())?
            .get(ACCOUNT)
            .map(|value| SecretString::from(value.expose_secret().to_owned())))
    }

    fn delete(&self) -> Result<(), CommandError> {
        self.values
            .lock()
            .map_err(|_| CommandError::database())?
            .remove(ACCOUNT);
        Ok(())
    }
}

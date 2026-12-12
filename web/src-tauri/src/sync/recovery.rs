use crate::CommandError;
use argon2::Argon2;
use base64::{engine::general_purpose::STANDARD, Engine};
use chacha20poly1305::{
    aead::{Aead, AeadCore, KeyInit, OsRng, Payload},
    XChaCha20Poly1305, XNonce,
};
use serde::{Deserialize, Serialize};

const AAD: &[u8] = b"WorkoutSmartApp recovery v1";

#[derive(Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct RecoveryPackage {
    format_version: u8,
    kdf: String,
    salt: String,
    memory_kib: u32,
    iterations: u32,
    parallelism: u32,
    nonce: String,
    wrapped_key: String,
}

pub(crate) fn wrap(key: &[u8; 32], passphrase: &str) -> Result<RecoveryPackage, CommandError> {
    if passphrase.chars().count() < 12 {
        return Err(CommandError::validation(
            "Mật khẩu khôi phục phải có ít nhất 12 ký tự",
        ));
    }
    let salt = XChaCha20Poly1305::generate_nonce(&mut OsRng);
    let mut kek = [0_u8; 32];
    Argon2::default()
        .hash_password_into(passphrase.as_bytes(), &salt, &mut kek)
        .map_err(|_| CommandError::typed("sync_recovery_error", "Không thể tạo gói khôi phục"))?;
    let nonce = XChaCha20Poly1305::generate_nonce(&mut OsRng);
    let wrapped = XChaCha20Poly1305::new((&kek).into())
        .encrypt(&nonce, Payload { msg: key, aad: AAD })
        .map_err(|_| CommandError::typed("sync_recovery_error", "Không thể tạo gói khôi phục"))?;
    kek.fill(0);
    Ok(RecoveryPackage {
        format_version: 1,
        kdf: "ARGON2ID".into(),
        salt: STANDARD.encode(salt),
        memory_kib: 19_456,
        iterations: 2,
        parallelism: 1,
        nonce: STANDARD.encode(nonce),
        wrapped_key: STANDARD.encode(wrapped),
    })
}

pub(crate) fn unwrap(
    package: &RecoveryPackage,
    passphrase: &str,
) -> Result<[u8; 32], CommandError> {
    if package.format_version != 1 || package.kdf != "ARGON2ID" {
        return Err(CommandError::typed(
            "sync_recovery_unsupported",
            "Gói khôi phục không được hỗ trợ",
        ));
    }
    let salt = STANDARD
        .decode(&package.salt)
        .map_err(|_| CommandError::typed("sync_recovery_invalid", "Gói khôi phục không hợp lệ"))?;
    let nonce = STANDARD
        .decode(&package.nonce)
        .map_err(|_| CommandError::typed("sync_recovery_invalid", "Gói khôi phục không hợp lệ"))?;
    if salt.len() != 24 || nonce.len() != 24 {
        return Err(CommandError::typed(
            "sync_recovery_invalid",
            "Gói khôi phục không hợp lệ",
        ));
    }
    let mut kek = [0_u8; 32];
    Argon2::default()
        .hash_password_into(passphrase.as_bytes(), &salt, &mut kek)
        .map_err(|_| CommandError::typed("sync_recovery_invalid", "Gói khôi phục không hợp lệ"))?;
    let wrapped = STANDARD
        .decode(&package.wrapped_key)
        .map_err(|_| CommandError::typed("sync_recovery_invalid", "Gói khôi phục không hợp lệ"))?;
    let plaintext = XChaCha20Poly1305::new((&kek).into())
        .decrypt(
            XNonce::from_slice(&nonce),
            Payload {
                msg: &wrapped,
                aad: AAD,
            },
        )
        .map_err(|_| {
            CommandError::typed(
                "sync_recovery_authentication_failed",
                "Mật khẩu hoặc gói khôi phục không đúng",
            )
        })?;
    kek.fill(0);
    plaintext
        .try_into()
        .map_err(|_| CommandError::typed("sync_recovery_invalid", "Khóa khôi phục không hợp lệ"))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn recovery_round_trip_and_wrong_passphrase() {
        let package = wrap(&[11; 32], "correct horse battery staple").unwrap();
        assert_eq!(
            unwrap(&package, "correct horse battery staple").unwrap(),
            [11; 32]
        );
        assert_eq!(
            unwrap(&package, "incorrect password value")
                .unwrap_err()
                .code,
            "sync_recovery_authentication_failed"
        );
        assert!(!serde_json::to_string(&package)
            .unwrap()
            .contains("correct horse"));
    }
}

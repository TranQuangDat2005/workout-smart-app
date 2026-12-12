use super::hlc::Hlc;
use crate::CommandError;
use base64::{engine::general_purpose::STANDARD, Engine};
use chacha20poly1305::{
    aead::{Aead, AeadCore, KeyInit, OsRng, Payload},
    XChaCha20Poly1305, XNonce,
};
use serde::{Deserialize, Serialize};
use serde_json::Value;

pub(crate) const MAX_ENVELOPE_BYTES: usize = 1_100_000;

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct ChangePayload {
    pub(crate) schema_version: i64,
    pub(crate) entity_type: String,
    pub(crate) entity_id: String,
    pub(crate) operation: String,
    pub(crate) record_version: i64,
    pub(crate) hlc: Hlc,
    pub(crate) value: Option<Value>,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct Envelope {
    pub(crate) format_version: u8,
    pub(crate) crypto_suite: String,
    pub(crate) key_version: u32,
    pub(crate) device_id: String,
    pub(crate) sequence: u64,
    pub(crate) change_id: String,
    pub(crate) change_set_id: String,
    pub(crate) nonce: String,
    pub(crate) ciphertext: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Header<'a> {
    format_version: u8,
    crypto_suite: &'a str,
    key_version: u32,
    device_id: &'a str,
    sequence: u64,
    change_id: &'a str,
    change_set_id: &'a str,
    nonce: &'a str,
}

impl Envelope {
    fn aad(&self) -> Result<Vec<u8>, CommandError> {
        serde_json::to_vec(&Header {
            format_version: self.format_version,
            crypto_suite: &self.crypto_suite,
            key_version: self.key_version,
            device_id: &self.device_id,
            sequence: self.sequence,
            change_id: &self.change_id,
            change_set_id: &self.change_set_id,
            nonce: &self.nonce,
        })
        .map_err(|_| CommandError::typed("sync_invalid_envelope", "Envelope đồng bộ không hợp lệ"))
    }

    pub(crate) fn seal(
        key: &[u8; 32],
        key_version: u32,
        device_id: String,
        sequence: u64,
        change_id: String,
        change_set_id: String,
        payload: &ChangePayload,
    ) -> Result<Self, CommandError> {
        let nonce = XChaCha20Poly1305::generate_nonce(&mut OsRng);
        let mut envelope = Self {
            format_version: 1,
            crypto_suite: "XCHACHA20_POLY1305".into(),
            key_version,
            device_id,
            sequence,
            change_id,
            change_set_id,
            nonce: STANDARD.encode(nonce),
            ciphertext: String::new(),
        };
        let plaintext = serde_json::to_vec(payload).map_err(|_| {
            CommandError::typed("sync_invalid_payload", "Payload đồng bộ không hợp lệ")
        })?;
        let cipher = XChaCha20Poly1305::new(key.into());
        let encrypted = cipher
            .encrypt(
                &nonce,
                Payload {
                    msg: &plaintext,
                    aad: &envelope.aad()?,
                },
            )
            .map_err(|_| CommandError::typed("sync_crypto_error", "Không thể mã hóa thay đổi"))?;
        envelope.ciphertext = STANDARD.encode(encrypted);
        Ok(envelope)
    }

    pub(crate) fn open(&self, key: &[u8; 32]) -> Result<ChangePayload, CommandError> {
        if self.format_version != 1
            || self.crypto_suite != "XCHACHA20_POLY1305"
            || self.sequence == 0
        {
            return Err(CommandError::typed(
                "sync_unsupported_envelope",
                "Phiên bản envelope không được hỗ trợ",
            ));
        }
        if uuid::Uuid::parse_str(&self.device_id).is_err()
            || uuid::Uuid::parse_str(&self.change_id).is_err()
            || uuid::Uuid::parse_str(&self.change_set_id).is_err()
        {
            return Err(CommandError::typed(
                "sync_invalid_envelope",
                "Định danh envelope không hợp lệ",
            ));
        }
        let nonce = STANDARD
            .decode(&self.nonce)
            .map_err(|_| CommandError::typed("sync_invalid_envelope", "Nonce không hợp lệ"))?;
        if nonce.len() != 24 {
            return Err(CommandError::typed(
                "sync_invalid_envelope",
                "Độ dài nonce không hợp lệ",
            ));
        }
        let nonce = XNonce::from_slice(nonce.as_slice());
        let ciphertext = STANDARD
            .decode(&self.ciphertext)
            .map_err(|_| CommandError::typed("sync_invalid_envelope", "Ciphertext không hợp lệ"))?;
        if ciphertext.len() > MAX_ENVELOPE_BYTES {
            return Err(CommandError::typed(
                "sync_envelope_too_large",
                "Envelope vượt giới hạn",
            ));
        }
        let plaintext = XChaCha20Poly1305::new(key.into())
            .decrypt(
                nonce,
                Payload {
                    msg: &ciphertext,
                    aad: &self.aad()?,
                },
            )
            .map_err(|_| {
                CommandError::typed("sync_authentication_failed", "Không thể xác thực envelope")
            })?;
        serde_json::from_slice(&plaintext).map_err(|_| {
            CommandError::typed("sync_invalid_payload", "Payload đồng bộ không hợp lệ")
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn payload() -> ChangePayload {
        ChangePayload {
            schema_version: 1,
            entity_type: "schedule".into(),
            entity_id: "singleton".into(),
            operation: "upsert".into(),
            record_version: 2,
            hlc: Hlc {
                physical_ms: 9,
                counter: 1,
            },
            value: Some(serde_json::json!({"privateMarker":"not-plaintext"})),
        }
    }

    #[test]
    fn round_trip_and_tamper_rejection() {
        let key = [7; 32];
        let mut envelope = Envelope::seal(
            &key,
            1,
            uuid::Uuid::new_v4().to_string(),
            1,
            uuid::Uuid::new_v4().to_string(),
            uuid::Uuid::new_v4().to_string(),
            &payload(),
        )
        .unwrap();
        assert_eq!(envelope.open(&key).unwrap(), payload());
        assert!(!serde_json::to_string(&envelope)
            .unwrap()
            .contains("privateMarker"));
        envelope.sequence = 2;
        assert_eq!(
            envelope.open(&key).unwrap_err().code,
            "sync_authentication_failed"
        );
    }

    #[test]
    fn wrong_key_and_unknown_version_are_rejected() {
        let key = [3; 32];
        let mut envelope = Envelope::seal(
            &key,
            1,
            uuid::Uuid::new_v4().to_string(),
            1,
            uuid::Uuid::new_v4().to_string(),
            uuid::Uuid::new_v4().to_string(),
            &payload(),
        )
        .unwrap();
        assert!(envelope.open(&[4; 32]).is_err());
        envelope.format_version = 9;
        assert_eq!(
            envelope.open(&key).unwrap_err().code,
            "sync_unsupported_envelope"
        );
    }

    #[test]
    fn malformed_nonce_and_identifiers_return_typed_errors_without_panicking() {
        let key = [5; 32];
        let mut envelope = Envelope::seal(
            &key,
            1,
            uuid::Uuid::new_v4().to_string(),
            1,
            uuid::Uuid::new_v4().to_string(),
            uuid::Uuid::new_v4().to_string(),
            &payload(),
        )
        .unwrap();
        envelope.nonce = STANDARD.encode([1_u8; 8]);
        assert_eq!(
            envelope.open(&key).unwrap_err().code,
            "sync_invalid_envelope"
        );
        envelope.nonce = STANDARD.encode([1_u8; 24]);
        envelope.change_id = "not-a-uuid".into();
        assert_eq!(
            envelope.open(&key).unwrap_err().code,
            "sync_invalid_envelope"
        );
    }
}

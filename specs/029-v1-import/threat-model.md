# Threat model 029 — V1 bundle import

## 1. Tài sản

- SQLite V2 hiện tại và backup.
- V1 domain history được bảo toàn chính xác.
- PostgreSQL V1 không bị mutation.
- JDBC password và auth/social/admin data bị loại.
- Local filesystem/media path.

## 2. Trust boundaries

1. PostgreSQL source và rows: legacy/untrusted input.
2. Exporter CLI: read-only trust boundary.
3. Bundle/ZIP: hoàn toàn untrusted khi importer nhận.
4. React selection UI: untrusted IPC input.
5. Rust importer/SQLite: final validation boundary.

## 3. Threat-to-control

| Threat | Control | Evidence |
| --- | --- | --- |
| Exporter sửa V1 | JDBC read-only transaction, no Flyway/backend bootstrap, DB role read-only | Testcontainers/DB audit |
| Password lộ qua args/log | interactive password input, redaction, no `.env` | process/log test/review |
| Auth/social/admin export | query allowlist + forbidden marker scan | bundle tests |
| Multi-user merge | explicit selected user + row ownership filter | multi-user fixture |
| ID collision/duplicate | source namespace + persistent mapping + unique constraints | reimport tests |
| ZIP slip/absolute/symlink | normalized path allowlist, stream read, no unsafe extract | malicious bundles |
| Zip bomb/DoS | compressed/uncompressed/entry/line/count caps | limit tests |
| Tamper/partial bundle | schema + SHA-256 + count validation before mutation | corruption tests |
| Malformed decimal/time | strict parser, typed error, no coercion/default | boundary tests |
| Media path escape | explicit root, canonical containment, hash filename | filesystem tests |
| Import phá DB | SQLite backup API + verify + per-domain transaction | fault tests |
| Partial success bị báo full | domain statuses/report state machine | integration tests |
| History rewritten | snapshot mapping and provenance rules | golden fixtures |
| Backup vào OneDrive | fixed app backup directory + sync-root exclusion | path test |
| Secret trong report | report allowlist/redaction | marker scan |
| Malicious JSON depth/size | bounded streaming parser | fuzz/limit test |

## 4. Privacy

Bundle chứa dữ liệu sức khỏe/tập luyện/dinh dưỡng nhạy cảm và không được xem là encrypted archive. UI/exporter phải cảnh báo User lưu bundle ở vị trí an toàn và xóa thủ công khi không còn cần. Không tự upload bundle lên OneDrive.

## 5. Source fingerprint

Fingerprint không được chứa JDBC URL có credential hoặc raw password. Nó phải ổn định đủ để namespace mapping, ví dụ hash của database instance identifier/schema/version do exporter canonicalize; design chi tiết phải tránh leak hostname nếu report được chia sẻ.

## 6. Residual risk

- User cấp read-only role nhưng PostgreSQL policy sai có thể vẫn cho phép write; exporter vẫn phải set transaction read-only và không phát DML.
- Bundle hợp lệ có thể chứa dữ liệu sai từ legacy DB; importer chỉ bảo toàn/validate, không thể chứng minh lịch sử thực tế.
- Backup và bundle cần disk space; preflight phải estimate trước apply.

## 7. Exit criteria Gate C

- Approved table/column allowlist và mapping không còn ambiguity blocking.
- Bundle limits/version/checksum/profile selection đã chốt.
- Backup/apply/report state machine và threat-test mapping đầy đủ.
- Real PostgreSQL/media acceptance được đánh dấu external blocker, không giả lập thành live pass.

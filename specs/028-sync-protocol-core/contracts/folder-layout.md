# Contract 028 — Selected-folder layout v1

## Layout

```text
<selected-folder>/WorkoutSmartAppSync/v1/
  protocol.json
  devices/<device-uuid>/
    device.json
    changes/00000000000000000001.<change-uuid>.wse
  recovery/<key-version>.wsrk
  quarantine-local/   # optional local references; không đồng bộ raw plaintext
```

`protocol.json` chứa format version/app namespace, không chứa key hoặc profile data. Mỗi device chỉ publish trong namespace của chính nó.

## Filename rules

- Sequence decimal 20 chữ số zero-padded.
- UUID lowercase canonical.
- Final `.wse` immutable; không overwrite.
- Temp file có suffix random `.tmp` cùng directory và không được consumer coi là envelope.
- Filename chỉ hỗ trợ ordering/discovery; authenticated header là nguồn xác thực.

## Native folder selection

- Chỉ native directory picker cấp path.
- Rust canonicalize và từ chối app-data/database directory, file path, root nguy hiểm hoặc path không writable.
- Lưu path là metadata local; không đưa vào envelope.
- App không khẳng định folder là OneDrive bằng heuristic. UI nói User phải chọn folder được OneDrive desktop client sync.

## Atomic publish

1. Serialize envelope có size cap.
2. Create-new temp file.
3. Write all, flush và sync file.
4. Rename temp → final trong cùng directory.
5. Mark outbox published bằng transaction riêng.

Nếu final đã tồn tại, verify identity/hash. Mismatch là protocol violation/quarantine; không overwrite.

## Scan/checkpoint

- Bỏ qua temp/unknown file nhưng báo sanitized warning theo policy.
- Process contiguous sequence per source device.
- Gap dừng checkpoint của device đó nhưng không chặn device khác.
- Corrupt/wrong-key envelope dừng checkpoint tại sequence lỗi.

## Prohibited content

Không ghi `workoutsmart.db`, `*.db`, `*-wal`, `*-shm`, API key, data key plaintext, recovery passphrase hoặc plaintext domain export vào tree này.

## Graph exclusion

Layout này không yêu cầu Microsoft Graph. Không có tenant/client ID, redirect URI, scope hoặc token file trong contract v1.

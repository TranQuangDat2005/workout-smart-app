# Contract 029 — V1 bundle layout v1

## Container

Một ZIP file extension `.wsav1`, được exporter ghi temp/flush/atomic rename. Importer không execute content và không extract toàn bộ vào arbitrary path.

```text
manifest.json
 data/profiles.jsonl
 data/body-metrics.jsonl
 data/exercises.jsonl
 data/workout-plans.jsonl
 data/workout-plan-days.jsonl
 data/workout-plan-exercises.jsonl
 data/workout-plan-exercise-sets.jsonl
 data/workout-sessions.jsonl
 data/workout-session-exercises.jsonl
 data/workout-session-exercise-sets.jsonl
 data/workout-sets.jsonl
 data/food-items.jsonl
 data/meal-logs.jsonl
 data/meal-entries.jsonl
 data/meal-daily-summaries.jsonl
 media/<sha256>.<safe-extension>   # optional
```

## Encoding

- UTF-8 without BOM.
- JSONL: một strict JSON object mỗi line; maximum line length được enforce.
- Decimal canonical string, ví dụ `"70.25"`, không binary floating-point.
- Timestamp ISO-8601 có offset; UTC dùng `Z`.
- `null`/explicit unknown thay vì fabricated default.

## Integrity

- Manifest có SHA-256, byte size và record count cho mỗi entry.
- Importer reject entry thiếu/thừa/duplicate path, checksum/count mismatch và unsupported version.
- Bundle-level identity là SHA-256 canonical manifest + verified entry hashes.

## Safety limits mặc định v1

- Container ≤ 2 GiB.
- Entry ≤ 1 GiB.
- Tổng uncompressed ≤ 4 GiB.
- Entry count ≤ 1000.
- JSONL line ≤ 2 MiB.
- Profile candidate ≤ 10.000.
- Record count per entry ≤ 10.000.000.

Implementation có thể dùng cap thấp hơn theo platform nhưng không được vượt contract cap mà không tăng version/review.

## Path policy

Reject absolute path, drive prefix, `..`, NUL, duplicate normalized path, symlink và non-regular file. Media filename là hash, không dùng source filename làm extraction path.

## Selection policy

Bundle có thể chứa nhiều legacy user để User chọn sau preflight, nhưng một import run chỉ apply rows thuộc đúng `selectedLegacyUserId` cùng shared system references cần thiết. Không merge user-owned rows.

## Exclusions

Không có entry password/OTP/token/friend/feed/admin/provider secret. `excludedCounts` chỉ là aggregate number và không có row content.

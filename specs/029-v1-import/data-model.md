# Data model 029 — V1 import

## 1. Bundle entities

Mỗi row có `legacyId` string, `legacyUserId` khi user-owned, provenance và fields approved. FK luôn dùng legacy ID trong bundle; importer resolve qua mapping.

Entity files v1:

- `profiles.jsonl`
- `body-metrics.jsonl`
- `exercises.jsonl`
- `workout-plans.jsonl`
- `workout-plan-days.jsonl`
- `workout-plan-exercises.jsonl`
- `workout-plan-exercise-sets.jsonl`
- `workout-sessions.jsonl`
- `workout-session-exercises.jsonl`
- `workout-session-exercise-sets.jsonl`
- `workout-sets.jsonl`
- `food-items.jsonl`
- `meal-logs.jsonl`
- `meal-entries.jsonl`
- `meal-daily-summaries.jsonl` chỉ làm reconciliation/provenance, không làm canonical derived result.

## 2. Import metadata SQLite

### `import_runs`

| Cột | Ý nghĩa |
| --- | --- |
| `id` | UUID PK |
| `bundle_checksum` | UNIQUE SHA-256 toàn bundle/canonical manifest |
| `source_fingerprint` | V1 source identity không chứa credential |
| `bundle_version` | contract version |
| `selected_legacy_user_id` | exactly one khi apply |
| `status` | preflight/ready/applying/partial/succeeded/failed/cancelled |
| `backup_path` | local path sau backup |
| `started_at_utc`, `finished_at_utc` | audit |
| `report_json` | sanitized aggregate report |

### `import_domain_runs`

PK `(import_run_id, domain)`; status, expected/imported/skipped/failed counts, sanitized errors, transaction timestamps.

### `legacy_id_map`

PK `(source_fingerprint, entity_type, legacy_id)`; `target_id` stable UUID, `import_run_id`, created timestamp. UNIQUE `(source_fingerprint, entity_type, target_id)`.

### `import_media_map`

Source fingerprint/path hash/checksum/size → local managed media ID/path, status imported/missing/rejected. Không tin filename làm identity.

## 3. Deterministic mapping

Target UUID được tạo một lần rồi persist trong `legacy_id_map`; retry luôn reuse. Không derive trực tiếp từ integer nếu có nguy cơ namespace collision. Entity child chỉ insert sau khi parent mapping tồn tại.

## 4. Mapping rules chính

| V1 | V2 | Rule |
| --- | --- | --- |
| `users` | profile + history | selected user only; bỏ email/password/role/status |
| calorie goal/offset | profile nutrition settings | map known enum; unknown → warning/needs input |
| `body_metrics` | metric history | giữ decimal/timestamp/provenance |
| system exercise | library reference/snapshot | map known source; không overwrite canonical seed mơ hồ |
| custom exercise | custom exercise | selected owner; media checksum |
| workout plan graph | legacy template | không activate Campaign |
| session graph/sets | immutable session snapshot/history | giữ actual values; missing → unknown |
| food/meal graph | nutrition snapshots/history | giữ per-entry snapshot/provenance |
| daily summary/stats | recomputed | source chỉ reconciliation |

## 5. Unknown/provenance

Không dùng số 0 để thay missing. Mỗi field thiếu dùng nullable/explicit provenance theo target schema. Timestamp giữ source offset nếu có; nếu source chỉ có date, không tự tạo UTC instant.

## 6. Report

Per domain: expected, selected, imported, skipped, failed, warnings, checksum/count reconciliation. Report có backup path và import run ID, không chứa credential/auth/social content.

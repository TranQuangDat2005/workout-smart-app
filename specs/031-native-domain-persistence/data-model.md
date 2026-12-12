# Data model 031

- `exercise`: seed/custom identity, name, muscle group, equipment, measure type, provenance.
- `weekly_template`, `workout_day`, `planned_exercise`: lịch mặc định và target.
- `day_exception`: exception local-date với payload target có thứ tự.
- `campaign`: lifecycle/queue/version/date cùng immutable snapshot JSON.
- `workout_session`, `session_exercise_snapshot`, `completed_set`: history và actual result.
- `food_item`, `body_metric`, `meal_log`, `meal_entry`: nutrition per-100g và eaten history.
- `pantry_item`, `pantry_consumption_key`: tồn kho và idempotency.

Mọi row projection có `source_record_version` để truy vết aggregate version. Decimal hiện lưu SQLite REAL cho tương thích domain hiện tại; migration tương lai phải dùng scaled integer khi canonical precision yêu cầu.

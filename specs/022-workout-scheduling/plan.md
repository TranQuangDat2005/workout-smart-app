# Plan 022 — D2 scheduling web-first

Domain thuần TypeScript nằm tại `src/domain/schedule.ts`; persistence adapter browser tại `src/desktop/scheduleStore.ts`; UI tại `src/features/workspace/WorkoutWorkspace.tsx`.

Mọi function resolve/rollover là pure và test độc lập. LocalStorage chỉ là adapter web-first; schema domain dùng stable IDs để chuyển sang SQLite/Tauri sau này. Campaign snapshot deep-copy lịch tại thời điểm tạo.

Ngày lưu dạng `YYYY-MM-DD`; weekday dùng 0=Chủ nhật..6=Thứ bảy. Phép cộng/trừ ngày parse các thành phần ISO bằng UTC để không phụ thuộc DST của runtime, nhưng giá trị vẫn là local date theo timezone hồ sơ.

Browser adapter dùng schema version 2 và migrate idempotent dữ liệu key v1. Campaign lifecycle là pure command: future start, pause/resume, early completion/cancel và reorder có `campaignQueueVersion` precondition. UI dùng nút lên/xuống thay drag-drop; sync đa máy vẫn thuộc D7.

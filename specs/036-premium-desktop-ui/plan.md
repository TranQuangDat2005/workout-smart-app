# Feature 036 — Implementation plan

## Gate A — Audit

Audit ngày 2026-11-22 xác nhận `WorkoutWorkspace.tsx` dùng sidebar phẳng chín action, trong khi `index.css` chứa đồng thời legacy workspace styles và một app-shell design system không được dùng. Responsive cũ biến sidebar thành lưới ba cột, thiếu drawer/context title. Domain và persistence không cần thay đổi.

## Gate B — Baseline alignment

Thêm UC-39 và FR-V2-038..043 vào General Spec; lifecycle ghi Feature 036 active. Không tạo ADR mới vì đây là presentation architecture, không đổi ranh giới React → IPC → Rust → SQLite trong ADR 0001.

## Gate C — Design contract

### Information architecture

- **Tổng quan:** Hôm nay.
- **Luyện tập:** Lịch tập, Kho bài tập, Lịch sử.
- **Sức khỏe:** Dinh dưỡng, Kho thực phẩm, Thống kê.
- **Hệ thống:** Cài đặt.
- **Trợ lý AI:** action nổi bật, mở panel phải và giữ context.

### Visual system

- Nền graphite sâu; card có elevation/border nhẹ; accent lime dùng có kiểm soát cho active/CTA.
- Heading và số liệu có hierarchy rõ; body tối thiểu 14 px; content width linh hoạt đến 1440 px.
- Navigation icon SVG 20 px, target tối thiểu 44 px.
- Surface/status/error/success dùng token canonical, không hard-code rải rác.

### Responsive contract

- `>= 1180`: sidebar 264 px + content + assistant 400 px khi mở.
- `900–1179`: sidebar 240 px; assistant overlay.
- `< 900`: topbar + drawer; chọn nav đóng drawer.
- `< 640`: grid về một cột, action co giãn full width khi cần.

### Test matrix

- Unit: active navigation, grouped labels, mobile menu semantics, profile action, assistant toggle.
- E2E: onboarding → shell; switch core workspaces; mobile navigation; axe; không page error.
- Static: UTF-8 strict/replacement/C1 scan.
- Visual: desktop 1440×1000 và mobile 390×844 screenshot được inspect.

## Gate D — Vertical slice

1. Backup stylesheet legacy trên 200 dòng.
2. Tạo icon component nội bộ và navigation metadata typed.
3. Refactor workspace shell, page header/context và mobile drawer.
4. Hợp nhất stylesheet theo token; giữ selector nghiệp vụ tương thích.
5. Bổ sung regression tests và visual capture.

## Gate E — Verification/package

Chạy frontend unit + coverage một lượt, lint, production build, Chromium E2E, UTF-8 scan và visual QA. Chỉ rebuild commercial package sau khi tất cả evidence local PASS; không tuyên bố signed nếu chưa ký.


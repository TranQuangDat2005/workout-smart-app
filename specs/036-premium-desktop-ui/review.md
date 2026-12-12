# Feature 036 — Gate review

**Date:** 2026-11-22  
**Decision:** PASS local; commercial artifact rebuilt

## Gate A–C

- Audit General Spec, journal, Git status, ADR 0001, workspace shell và CSS hoàn tất.
- UC-39, FR-V2-038..043 và lifecycle đã nhất quán.
- Information architecture, responsive contract, accessibility và test matrix được khóa trước implementation; ambiguity blocking = 0.

## Gate D

- Backup `index.css` trước refactor tại `docs/backups/ui-redesign-2026-11-22/`; SHA-256 bản backup khớp source ban đầu.
- `WorkspaceChrome.tsx` cung cấp navigation có nhóm, active state semantic, page context, local-data state, profile action, mobile drawer và mobile AI access.
- Token/theme dùng graphite + lime, system font offline, SVG icon nội bộ, target 44 px, focus visible và reduced motion.
- AI panel, domain logic, local persistence và preview/confirm boundary không thay đổi.

## Gate E evidence

- Jest coverage một lượt: 37 suites, 158 tests PASS; tổng 82,14% lines; `WorkspaceChrome.tsx` 95% lines.
- ESLint PASS; TypeScript + Vite production build PASS.
- Chromium E2E 6/6 PASS: customer journeys, axe, desktop/mobile no-overflow, drawer close/Escape và assistant overlay.
- Strict UTF-8 scan 135 file PASS: decode 0, U+FFFD 0, C1 0.
- Visual inspect PASS: `artifacts/ui-redesign-desktop.png`, `ui-redesign-mobile.png`, `ui-redesign-mobile-menu.png`.
- Tauri release + NSIS 2.5.0 PASS. Commercial verifier exact 9-file allowlist và 1.005 dependency records PASS trước/sau unzip.

## Artifact

- Installer SHA-256: `0FBE684FD2CD0181E96874A20995126DD94F916808965CE8392AA902FAFAA104`.
- Customer ZIP SHA-256: `67A31398AF70AF91CFCD190179091C603037A0C87EBCC7D06331C742F435704D`.
- Authenticode: `NotSigned`; không tuyên bố SmartScreen-trusted.

## Known non-blocking output

Coverage run vẫn in warning có sẵn từ legacy CommunityFeed `act()` và jsdom không implement media play/pause; 37/37 suites PASS. UI V2 runtime không dùng các social/auth route V1 này.

## Patch 2.5.1 — thuật ngữ Kho thực phẩm

Theo phản hồi User, toàn bộ text hiển thị `Pantry`, `meal plan` và `nutrition` trong workspace kho được đổi thành “Kho thực phẩm”, “kế hoạch bữa ăn” và “nhật ký dinh dưỡng”. Tên module/type/document key nội bộ giữ nguyên để tương thích dữ liệu. Regression cuối: 37 suites/158 tests, lint, build và Chromium 6/6 PASS. Artifact 2.5.1 thay thế 2.5.0 cho phát hành mới; ZIP SHA-256 `8FC466862AB4E835D3784C8BB974B565544218E61854E0A6B3189D3F04BBB4CC`, installer SHA-256 `76AAC79A5F6D6D1336D73093F8786244E97FC9E95083FFBEA4078BA89AFDFA32`, Authenticode `NotSigned`.

## Patch 2.5.2 — progress page và Windows subsystem

Ảnh runtime cho thấy trang Tiến trình bị lặp tiêu đề và dàn thành tường card với khoảng trống lớn. Đã đổi sang spotlight insight + điểm đáng chú ý + metric grid phân cấp; giữ nguyên số liệu, bộ lọc, trend và personal records. Thêm `windows_subsystem = "windows"` cho release binary để không tạo console window kèm app. Targeted tests 6/6, full 37 suites/158 tests, lint, build và Chromium 6/6 PASS. Tauri/NSIS 2.5.2 PASS; installer SHA-256 `300A29E6513190D4AF228959FABF12209135FF02766D616FC97F9C5FD54896B8`, ZIP SHA-256 `82ED8BA27AC8BCEED0BF3D68067008EABDF43744F2DF407F3446D46467A44BD5`, Authenticode `NotSigned`.


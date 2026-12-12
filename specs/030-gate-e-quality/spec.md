# Đặc tả 030 — Gate E browser quality slice

**Trạng thái:** Local automated Gate E PASS; external/device acceptance và code signing còn mở
**Phạm vi:** Browser fallback V2, không phụ thuộc backend V1
**Gate liên quan:** Gate E

## 1. Mục tiêu

Tạo bằng chứng trình duyệt thật nhỏ nhất cho hành trình V2 từ onboarding đến chỉnh lịch, chứng minh dữ liệu lịch tồn tại sau reload và màn hình chính không có vi phạm accessibility tự động mức nghiêm trọng theo axe.

## 2. Ngoài phạm vi

- Không kiểm thử backend V1, đăng nhập, social hoặc admin.
- Không thay đổi implementation React, store hoặc SQLite/Tauri.
- Không thay thế acceptance desktop, migration tổng thể, export/reset, security, performance hoặc packaging còn lại của Gate E.
- Không kiểm thử Firefox/WebKit trong slice này.

## 3. Yêu cầu EARS

### 3.1 Browser E2E

- **E030-FR-001 (Ubiquitous):** THE browser acceptance suite SHALL chạy bằng Chromium thật trên Vite web runtime và SHALL không yêu cầu backend V1 hoạt động.
- **E030-FR-002 (State-driven):** WHILE browser storage chưa có hồ sơ V2, THE ứng dụng SHALL hiển thị onboarding hồ sơ cá nhân.
- **E030-FR-003 (Event-driven):** WHEN User nhập hồ sơ hợp lệ và nhấn `Bắt đầu`, THE ứng dụng SHALL mở workspace local của đúng hồ sơ vừa tạo.
- **E030-FR-004 (Event-driven):** WHEN User mở `Lịch tập` và thêm một bài tập vào một ngày trong tuần, THE ứng dụng SHALL hiển thị bài tập đó trong lịch và SHALL ghi schedule schema v2 vào browser storage.
- **E030-FR-005 (Event-driven):** WHEN browser reload sau khi lịch đã được thay đổi, THE ứng dụng SHALL mở lại workspace mà không yêu cầu onboarding và SHALL giữ nguyên bài tập đã thêm.
- **E030-FR-006 (Unwanted behavior):** IF browser phát sinh uncaught page error trong critical path, THEN browser acceptance suite SHALL fail và SHALL báo lỗi gây ra failure.
- **E030-FR-007 (Event-driven):** WHEN User thêm bài vào lịch hôm nay, bắt đầu buổi tập, ghi một hiệp và kết thúc, THE browser fallback SHALL hiển thị snapshot kết quả trong lịch sử và SHALL giữ kết quả sau reload.
- **E030-FR-008 (Event-driven):** WHEN User ghi cân nặng và bữa ăn, THE browser fallback SHALL cập nhật nutrition summary và SHALL giữ meal snapshot sau reload.
- **E030-FR-009 (Event-driven):** WHEN User thêm tồn kho, tạo meal plan rồi xác nhận đã ăn, THE browser fallback SHALL chỉ trừ pantry và ghi eaten nutrition sau xác nhận; trạng thái SHALL tồn tại sau reload.
- **E030-FR-010 (Event-driven):** WHEN User hỏi trợ lý offline về giảm calo với hồ sơ đầy đủ, THE browser fallback SHALL hiển thị preview và SHALL chỉ lưu calorie adjustment sau nút xác nhận.
- **E030-FR-011 (State-driven):** WHILE chạy ngoài Tauri, THE Settings SHALL nói rõ sync chỉ khả dụng trong desktop, SHALL không hiển thị input secret/recovery native và SHALL không còn nội dung import V1.

### 3.2 Accessibility tự động

- **E030-NFR-001 (Ubiquitous):** THE critical-path browser suite SHALL chạy axe scan trên workspace sau reload.
- **E030-NFR-002 (Unwanted behavior):** IF axe phát hiện violation có impact `serious` hoặc `critical`, THEN browser acceptance suite SHALL fail và SHALL ghi nhận rule, impact và target liên quan.
- **E030-NFR-003 (Ubiquitous):** THE test SHALL dùng accessible role/label cho thao tác chính thay vì phụ thuộc CSS selector nội bộ, ngoại trừ việc đọc browser storage để xác minh persistence boundary.

### 3.3 Tính quyết định và cô lập

- **E030-NFR-004 (Ubiquitous):** THE test SHALL khởi tạo browser context với browser storage rỗng trước mỗi scenario.
- **E030-NFR-005 (Ubiquitous):** THE test SHALL chọn ngày lịch theo accessible label có sẵn và SHALL không phụ thuộc ngày hiện tại có phải ngày tập hay không.
- **E030-NFR-006 (Ubiquitous):** THE Playwright configuration SHALL tự khởi động Vite bằng `webServer`, SHALL dùng `127.0.0.1`, và SHALL chỉ cấu hình Chromium.
- **E030-NFR-007 (Optional):** WHERE Chromium download/install không khả dụng, THE verification report SHALL ghi chính xác command và blocker; npm build vẫn SHALL được chạy độc lập.
- **E030-NFR-008 (Ubiquitous):** THE extended customer-journey suite SHALL xóa browser storage trước mỗi test, theo dõi `pageerror` và dùng role/label/heading cho thao tác chính.
- **E030-NFR-009 (Ubiquitous):** THE assistant/settings customer journey SHALL chạy axe và fail với violation `serious` hoặc `critical`.

## 4. Acceptance evidence bắt buộc cho slice

1. `@playwright/test` và `@axe-core/playwright` được khóa trong npm lockfile.
2. Playwright config chỉ có Chromium project và Vite `webServer`.
3. Một deterministic critical-path test chứng minh:
   - onboarding xuất hiện khi storage rỗng;
   - lưu hồ sơ mở workspace;
   - mutation schedule được ghi dưới schema v2;
   - reload giữ hồ sơ và mutation;
   - axe không có violation `serious`/`critical` sau reload.
4. Focused Chromium E2E pass, hoặc có blocker cài/download browser được ghi chính xác.
5. `npm.cmd run build` pass.

## 5. Giới hạn kết luận

Slice này chỉ đóng bằng chứng browser cho onboarding, schedule mutation, reload persistence và automated axe scan. Slice không đủ để tuyên bố Gate E hoàn tất.

## 5.1 Release packaging

- **E030-REL-001 (Ubiquitous):** THE Windows release artifact SHALL dùng product version `2.1.0` đồng nhất với General Specification trong Tauri config, Rust package, npm package và lockfiles.
- **E030-REL-002 (Ubiquitous):** THE NSIS installer SHALL dùng icon Windows được quản lý trong repository và SHALL được tạo từ production frontend build đã pass.
- **E030-REL-003 (Event-driven):** WHEN đóng gói release, THE pipeline SHALL tạo NSIS installer thành công, ghi SHA-256/kích thước artifact và SHALL không tuyên bố fresh-machine acceptance nếu installer chưa được chạy tương tác trên môi trường sạch.

## 6. Evidence — 2026-11-21

- Jest được cấu hình loại trừ `web/e2e/`; full unit suite 31 suites/118 tests PASS.
- Chromium critical path 1 test PASS với exit code 0; onboarding, schedule schema v2, reload và axe đều đạt.
- Regression test chứng minh Campaign rollover không persist/render lặp khi state không đổi.
- `npm.cmd run lint`, `npm.cmd run build`, `git diff --check` và `cargo tauri build` PASS.

## 7. Extended customer journeys — 2026-11-22

- Chromium 4/4 PASS: onboarding/schedule/reload, workout set→history→reload, nutrition meal + pantry confirmed eaten snapshot→reload, assistant offline preview→explicit confirm và browser settings native boundary.
- Mọi test xóa storage độc lập và theo dõi uncaught `pageerror`; assistant/settings chạy axe, không có violation `serious`/`critical`.
- Full Jest 35 suites/152 tests PASS; ESLint PASS; TypeScript/Vite production build 58 modules PASS.
- Lần chạy đầu có 2 assertion fail do selector `Bỏ qua` không exact và test giả định meal planned phải mang số thứ tự 2. Đã sửa test theo accessible exact role và invariant persisted eaten snapshot; không che giấu lượt fail.

## 8. Release packaging — 2026-11-22

- Phiên bản `2.1.0` đồng nhất trong Tauri config, Rust/npm package và lockfiles.
- `cargo tauri build` PASS sau production frontend build 56 modules; tạo NSIS cuối `WorkoutSmartApp_2.1.0_x64-setup.exe`, 3.976.727 bytes.
- SHA-256 installer cuối: `9F94743EDED6B8454842CAA9E19CAE06A0E9BD668F34E8A8BE7662A68E31F726`.
- Artifact hiện `NotSigned`; fresh-machine interactive install, Windows credential store/live provider và two-device OneDrive thật chưa có môi trường/credential để acceptance. Không coi các mục này là PASS.

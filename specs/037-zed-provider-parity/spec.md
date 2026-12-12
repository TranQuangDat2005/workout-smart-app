# Feature 037 — LLM Providers parity với Zed Settings

**Ngày:** 2026-11-22  
**Gate:** A/B/C  
**Status:** APPROVED FOR IMPLEMENTATION

## 1. Mục tiêu

Làm lại khu vực LLM Providers theo cấu trúc Settings Editor hiện tại của Zed: provider hiển thị thành section phẳng có icon và divider, credential có trạng thái cấu hình/reset, provider cấu hình nâng cao mở ở sub-page, và Add Provider dùng popover cho compatible API. Không sao chép logo, asset hay source của Zed.

## 2. EARS

- **FR-037-001 (Ubiquitous):** THE trang LLM Providers SHALL hiển thị mỗi provider dưới dạng section phẳng gồm icon nội bộ, tên, divider và vùng cấu hình; SHALL NOT dùng dashboard card grid.
- **FR-037-002 (State-driven):** WHILE provider yêu cầu credential và chưa cấu hình, THE section SHALL hiển thị mô tả API key, input write-only và SHALL lưu khi User xác nhận bằng Enter hoặc nút lưu có accessible name.
- **FR-037-003 (State-driven):** WHILE credential đã cấu hình, THE section SHALL chỉ hiển thị trạng thái `API key đã cấu hình` và hành động `Đặt lại key`; SHALL NOT trả secret về React.
- **FR-037-004 (Event-driven):** WHEN User chọn `Cấu hình`, THE UI SHALL mở sub-page cùng vùng Settings, có Back, thông tin endpoint/model, bật/tắt, mặc định, kiểm tra kết nối, tải model và xóa provider.
- **FR-037-005 (Event-driven):** WHEN User chọn `Thêm provider`, THE UI SHALL mở popover có nhóm `Compatible APIs` và SHALL mở form provider tương ứng sau khi chọn loại.
- **FR-037-006 (Event-driven):** WHEN User lưu provider mới hoặc sửa provider, THE frontend SHALL validate input trước IPC, SHALL xóa API key khỏi state trong `finally`, và Rust SHALL tiếp tục validate tại trust boundary.
- **FR-037-007 (State-driven):** WHILE viewport dưới 700 px, THE mô tả và control SHALL xếp dọc, không overflow ngang và mọi target SHALL tối thiểu 44 px.
- **FR-037-008 (Unwanted):** IF thao tác provider lỗi, THEN THE UI SHALL giữ context đang thao tác, hiển thị typed error có `role=alert`, và SHALL không báo thành công giả.
- **FR-037-009 (Ubiquitous):** THE browser fallback SHALL không render input secret hoặc gọi endpoint provider.

## 3. Acceptance

- Component tests chứng minh popover, sub-page, write-only key/reset, Enter submit, error state và browser fallback.
- Lint, frontend test, production build và E2E responsive phù hợp đều PASS.
- Không thay migration cũ; không đọc `.env`; không đổi proposal preview/confirm.


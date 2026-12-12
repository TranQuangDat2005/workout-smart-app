# Feature 033 — LLM Provider và chat panel kiểu Zed

**Ngày:** 2026-11-22  
**Gate:** A/B/C  
**Status:** APPROVED FOR IMPLEMENTATION

## 1. Mục tiêu

WorkoutSmartApp cung cấp trải nghiệm cấu hình LLM tương đương Zed ở phạm vi provider/model: quản lý nhiều provider trong Settings, chọn model đang dùng ngay trong chat và mở chat panel bên phải từ mọi màn hình. Domain workout/nutrition vẫn local-first; LLM không được tự ghi dữ liệu.

## 2. Phạm vi chức năng

- Provider built-in: OpenAI, Anthropic, Google Gemini, OpenRouter và Ollama.
- Provider tùy chỉnh theo giao thức OpenAI-compatible, có tên, base URL, model và header không bí mật.
- Nhiều cấu hình provider có thể cùng tồn tại; một model được chọn làm mặc định.
- API key của từng cấu hình lưu trong OS credential store, không lưu SQLite/browser/log.
- Settings có danh sách provider, form cấu hình, model catalog, kiểm tra kết nối, bật/tắt và xóa có xác nhận.
- Chat panel nằm bên phải, mở/đóng được từ shell, có selector provider/model, lịch sử trong phiên, trạng thái streaming/cancel và preview/confirm proposal.
- Layout responsive: màn hình hẹp dùng panel overlay; keyboard focus và accessible labels đầy đủ.

## 3. Ngoài phạm vi

- Sao chép source, logo hoặc nhận diện thương hiệu Zed.
- Đăng nhập tài khoản nhà cung cấp, OAuth, subscription aggregation hoặc proxy cloud của WorkoutSmartApp.
- Agent tự thực thi shell/file/network tùy ý.
- LLM cung cấp giá trị workout/nutrition canonical hoặc tự commit mutation.
- Đồng bộ API key qua OneDrive.

## 4. Yêu cầu EARS

- **FR-033-001 (Ubiquitous):** THE Settings SHALL hiển thị khu vực LLM Providers chứa mọi cấu hình provider và model đã lưu mà không trả secret về React.
- **FR-033-002 (Event-driven):** WHEN User tạo hoặc sửa provider, THE frontend SHALL validate input trước IPC và Rust SHALL validate lại provider kind, URL, model, headers và giới hạn độ dài trước transaction.
- **FR-033-003 (Event-driven):** WHEN User lưu API key, THE Rust boundary SHALL ghi key vào OS credential store theo provider UUID và SHALL chỉ trả trạng thái `configured`.
- **FR-033-004 (Event-driven):** WHEN User xóa provider, THE hệ thống SHALL yêu cầu xác nhận, xóa credential tương ứng và chọn fallback mặc định hợp lệ trong cùng workflow có lỗi typed.
- **FR-033-005 (State-driven):** WHILE provider bị tắt hoặc thiếu credential bắt buộc, THE provider SHALL không thể được chọn cho remote chat.
- **FR-033-006 (Event-driven):** WHEN User kiểm tra kết nối, THE native client SHALL gửi request tối thiểu có timeout hữu hạn và trả kết quả sanitized, không persist prompt/response thô.
- **FR-033-007 (Event-driven):** WHEN provider hỗ trợ model discovery, THE hệ thống SHALL lấy model catalog có giới hạn; OTHERWISE SHALL dùng model ID User nhập hoặc catalog mặc định built-in.
- **FR-033-008 (Ubiquitous):** THE application shell SHALL cung cấp nút mở chat panel bên phải từ mọi workspace chính.
- **FR-033-009 (State-driven):** WHILE chat panel mở trên viewport rộng, THE main content SHALL co lại và panel SHALL không che navigation; trên viewport hẹp panel SHALL là overlay có nút đóng và Escape support.
- **FR-033-010 (Event-driven):** WHEN User gửi prompt, THE request SHALL dùng provider/model đang chọn, context tối thiểu, cancellation ID và conversation ID; UI SHALL hiển thị user/assistant messages theo thứ tự.
- **FR-033-011 (Event-driven):** WHEN provider trả stream hoặc response, THE adapter SHALL chuẩn hóa text/proposal/error thành contract chung và SHALL giới hạn byte, timeout và retry.
- **FR-033-012 (Unwanted):** IF provider trả tool/schema không biết hoặc proposal vi phạm policy, THEN THE hệ thống SHALL từ chối bằng typed error và SHALL không mutation domain.
- **FR-033-013 (Event-driven):** WHEN có proposal hợp lệ, THE panel SHALL hiển thị diff preview và SHALL chỉ gọi confirm command sau hành động xác nhận rõ ràng của User.
- **FR-033-014 (State-driven):** WHILE không có remote provider khả dụng, THE chat panel SHALL giữ trợ lý deterministic offline hoạt động.
- **FR-033-015 (Ubiquitous):** THE browser fallback SHALL không hiển thị input secret và SHALL không gọi trực tiếp provider endpoint.
- **FR-033-016 (Ubiquitous):** THE release SHALL không yêu cầu Java, Spring Boot, .NET, Node.js hoặc Rust trên máy khách.

## 5. Acceptance

- Settings CRUD provider/model và secret boundary có unit/integration test.
- Mock HTTP chứng minh request/parse cho từng adapter built-in và OpenAI-compatible.
- SSRF validation từ chối scheme lạ, URL có user-info, endpoint private không phải loopback local provider và redirect ra host khác.
- Chat panel desktop/right và mobile/overlay có component/E2E test, keyboard accessible.
- Proposal vẫn preview/confirm và regression suite cũ PASS.
- Rust fmt/test/clippy, frontend test/lint/build, E2E và Tauri build PASS trước khi phát hành 2.2.0.


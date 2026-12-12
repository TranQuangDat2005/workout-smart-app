# Feature 034 — AI conversation threads local-first

**Ngày:** 2026-11-22  
**Gate:** A/B → C  
**Status:** APPROVED FOR IMPLEMENTATION

## Mục tiêu

Tiếp tục trải nghiệm AI kiểu Zed bằng thread độc lập có lịch sử local, new/switch/rename/archive/delete và context nhiều lượt có giới hạn. Provider vẫn chỉ giải thích hoặc tạo proposal; mọi mutation tiếp tục qua policy/preview/confirm.

## Yêu cầu EARS

- **FR-034-001** WHEN User mở AI panel trong desktop, THE ứng dụng PHẢI tải danh sách thread active theo `updated_at` giảm dần và mở thread gần nhất hoặc tạo thread mới.
- **FR-034-002** WHEN User tạo thread, THE Rust boundary PHẢI tạo UUID nội bộ, title an toàn và không cho frontend chọn owner.
- **FR-034-003** WHEN User gửi prompt trong thread, THE Rust boundary PHẢI validate thread/provider/model và dựng tối đa 20 message gần nhất, tổng content tối đa 32 KiB.
- **FR-034-004** WHEN provider trả thành công, THE hệ thống PHẢI lưu user message và normalized assistant text trong cùng transaction, sequence tăng đơn điệu.
- **FR-034-005** WHERE provider lỗi hoặc request bị cancel, THE hệ thống KHÔNG ĐƯỢC lưu exchange chưa hoàn tất.
- **FR-034-006** WHEN User đổi tên thread, THE hệ thống PHẢI nhận title sau trim dài 1..120 ký tự.
- **FR-034-007** WHEN User archive hoặc xóa thread, THE thao tác PHẢI idempotent; xóa dùng xác nhận explicit và cascade message local.
- **FR-034-008** WHEN thread chưa có title do User đặt, THE hệ thống PHẢI lấy dòng đầu prompt đầu tiên làm title, tối đa 60 ký tự.
- **FR-034-009** WHERE không có remote provider, THE deterministic offline assistant PHẢI có thể ghi exchange normalized vào cùng thread qua IPC riêng.
- **FR-034-010** WHEN trả thread/message về React, THE IPC KHÔNG ĐƯỢC trả credential, raw provider payload hoặc hidden system prompt.

## Ngoài phạm vi

- Không thêm MCP, file-system tools, terminal, code-editing hoặc autonomous mutation.
- Không sync thread qua OneDrive trong slice này.
- Không tự tóm tắt bằng LLM; compaction semantic sẽ là feature sau.
- Không persist partial streaming chunks hoặc raw provider response.

## Acceptance

- Migration 014 fresh/rerun/upgrade PASS và foreign key cascade đúng.
- Repository tests phủ create/list/load/rename/archive/delete, bounds và atomic exchange.
- Mock provider test chứng minh request thứ hai chứa history đúng thứ tự; lỗi/cancel không ghi message.
- React test phủ new/switch/rename/archive và reload history.
- Jest/lint/build, Rust fmt/test/clippy và E2E liên quan PASS trước release.

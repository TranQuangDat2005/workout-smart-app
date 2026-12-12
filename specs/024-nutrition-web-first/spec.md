# Feature 024 — Body metrics, TDEE, macro và food log

**UC:** UC-30  
**Status:** Approved for D4 web-first

- **FR-024-001** WHEN đủ age/sex/height/weight/activity, THE hệ thống PHẢI tính BMR Mifflin-St Jeor và TDEE deterministic.
- **FR-024-002** WHERE thiếu input, THE hệ thống PHẢI chỉ rõ trường thiếu và không tạo số giả.
- **FR-024-003** WHEN strategy là suggested, THE hệ thống PHẢI hiển thị khoảng điều chỉnh tham khảo theo hồ sơ nhưng không tự áp target.
- **FR-024-004** WHEN User xác nhận custom adjustment, THE hệ thống PHẢI tính target = TDEE + adjustment và kiểm tra biên an toàn.
- **FR-024-005** WHEN ghi body metric, THE hệ thống PHẢI lưu timestamp và dùng cân nặng mới nhất cho phép tính tiếp theo.
- **FR-024-006** WHEN thêm món theo gram, THE hệ thống PHẢI tính calories/protein/carb/fat từ giá trị trên 100g.
- **FR-024-007** WHEN ghi bữa ăn nhiều món, THE hệ thống PHẢI lưu meal number/date và tổng macro; không cho phần ăn <= 0.
- **FR-024-008** WHERE offline, THE web-first app PHẢI đọc/ghi nutrition data local.
- **FR-024-009** WHERE Tauri runtime, WHEN ghi body metric hoặc meal log, THE hệ thống PHẢI chờ SQLite document transaction thành công trước khi cập nhật UI; lỗi PHẢI giữ state cũ và hiển thị text.
- **FR-024-010** WHEN User tạo hoặc sửa custom food, THE hệ thống PHẢI validate tên duy nhất, nutrition trên 100g không âm, provenance và trạng thái verified; seed food không được sửa hoặc archive.
- **FR-024-011** WHEN User nhập khẩu phần ngoài gram, THE hệ thống PHẢI chỉ quy đổi bằng conversion gram-per-unit đã lưu cho đúng food; WHERE thiếu conversion, THE hệ thống PHẢI yêu cầu gram và không suy đoán.
- **FR-024-012** WHEN User khai báo dị ứng hoặc chế độ ăn, THE hệ thống PHẢI lưu policy local và loại food không tương thích khỏi meal planning; food thiếu metadata PHẢI được đánh dấu cần kiểm tra thay vì mặc định an toàn.
- **FR-024-013** WHEN meal chuyển từ planned sang eaten, THE hệ thống PHẢI giữ stable meal identity, plan linkage và nutrition snapshot từ food data đã xác minh.

Acceptance: formula/boundary/missing input/multi-item meal/persistence có tests; custom food/conversion/diet policy/planned-eaten có domain và UI tests; UI tiếng Việt và build pass.

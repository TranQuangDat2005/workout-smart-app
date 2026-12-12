# Feature 027 — Thống kê cá nhân

**UC:** UC-32  
**Status:** Approved for D8 web-first

- **FR-027-001** WHEN mở thống kê, THE hệ thống PHẢI tính completed sessions, sets, volume và streak từ history local.
- **FR-027-002** THE streak PHẢI là số tuần liên tiếp có ít nhất ba completed sessions.
- **FR-027-003** WHEN có body metrics, THE hệ thống PHẢI hiển thị cân nặng đầu/cuối và chênh lệch.
- **FR-027-004** WHEN có meals, THE hệ thống PHẢI tổng hợp calories/macros theo dữ liệu đã ăn, không lấy planned proposal.
- **FR-027-005** WHEN có completed repetition set với weight lớn hơn 0, THE hệ thống PHẢI tính estimated 1RM deterministic theo công thức Epley `weight × (1 + reps / 30)` và làm tròn một chữ số thập phân.
- **FR-027-006** WHEN tổng hợp PR theo exercise, THE hệ thống PHẢI giữ độc lập weight PR và estimated 1RM PR; tie PHẢI chọn kết quả có `completedAt` mới hơn.
- **FR-027-007** WHERE session chưa completed, exercise theo duration, reps không hợp lệ hoặc weight bằng 0, THE hệ thống KHÔNG ĐƯỢC dùng set đó để tính PR/e1RM.
- **FR-027-008** WHEN hiển thị thống kê PR, THE hệ thống PHẢI dùng stable exercise ID để group và dùng tên local library để trình bày nếu có.

Acceptance slice PR/e1RM: pure domain tests cover formula, independent records, ties and exclusions; statistics UI renders records from persisted completed history; existing summary remains backward-compatible.

## D8 P1 — ranges, trends và streak calendar

- **FR-027-009** WHEN User chọn khoảng 7/30/90 ngày hoặc custom, THE hệ thống PHẢI lọc session, body metric và meal theo ISO local date inclusive.
- **FR-027-010** WHEN khoảng có body metric, THE hệ thống PHẢI hiển thị cân nặng đầu kỳ, cuối kỳ và chênh lệch; WHERE chỉ có một điểm, đầu kỳ và cuối kỳ PHẢI bằng nhau.
- **FR-027-011** WHEN tổng hợp meal đã ăn trong khoảng, THE hệ thống PHẢI trả calories, protein, carbs và fat cùng calorie trend theo ngày; planned meal KHÔNG ĐƯỢC tính.
- **FR-027-012** WHEN tính completion adherence, THE hệ thống PHẢI dùng `completed sessions / sessions đã bắt đầu` trong khoảng và KHÔNG được suy đoán lịch kế hoạch lịch sử chưa có snapshot.
- **FR-027-013** WHEN tính streak calendar, THE hệ thống PHẢI trả cả longest streak và current streak theo tuần Thứ hai–Chủ nhật có ít nhất ba completed sessions.
- **FR-027-014** WHILE tuần hiện tại chưa đạt ba buổi, THE current streak PHẢI được phép nối từ tuần trước; WHEN cả tuần hiện tại và tuần trước không đạt, current streak PHẢI bằng 0.
- **FR-027-015** WHEN hiển thị trend, THE UI PHẢI có text/label accessible và không chỉ truyền đạt dữ liệu bằng màu sắc.

Acceptance D8 P1: domain tests phủ range boundary, macro/calorie trend, weight endpoints, adherence và current/longest streak; UI tests phủ preset/custom range và accessible trend summary.

## Phạm vi trang Thống kê trong Dinh dưỡng

- **FR-027-016** KHI người dùng mở Dinh dưỡng → Thống kê, HỆ THỐNG PHẢI hiển thị lịch sử dinh dưỡng theo ngày và tổng năng lượng, đạm, carb, chất béo trong khoảng đã chọn. Các yêu cầu hiển thị buổi tập, khối lượng, PR, streak và cân nặng trước đây không áp dụng cho trang này; Lịch sử tập vẫn truy cập từ mục Tập luyện. Các yêu cầu đó được hiển thị ở trang Thống kê tập theo FR-027-019.
- **FR-027-017** KHI thống kê một ngày, HỆ THỐNG PHẢI tính từ lượng thực tế đã ghi trong Thực đơn Feature 025, phản ánh chỉnh sửa và hoàn tác. NẾU ngày đó chưa có bản ghi ăn hiệu lực từ Feature 025, HỆ THỐNG PHẢI dùng các bữa đã ăn từ nhật ký dinh dưỡng cũ nếu có.
- **FR-027-018** KHI khoảng tùy chỉnh thiếu mốc hoặc có ngày bắt đầu sau ngày kết thúc, HỆ THỐNG PHẢI hướng dẫn chọn khoảng hợp lệ trước khi hiển thị kết quả.

## Trang Thống kê tập

- **FR-027-019** KHI người dùng mở Tập luyện → Thống kê tập, HỆ THỐNG PHẢI hiển thị số buổi hoàn thành, số hiệp, tổng khối lượng, chuỗi tuần hiện tại và dài nhất, tỷ lệ hoàn thành, cân nặng và kỷ lục cá nhân trong khoảng đã chọn, tính theo FR-027-001 đến 015.
- **FR-027-020** KHI người dùng chọn khoảng 7/30/90 ngày hoặc tùy chỉnh, HỆ THỐNG PHẢI lọc buổi tập và cân nặng theo ngày local inclusive; chuỗi tuần PHẢI được tính trên toàn bộ lịch sử. NẾU khoảng tùy chỉnh thiếu mốc hoặc có ngày bắt đầu sau ngày kết thúc, HỆ THỐNG PHẢI hướng dẫn chọn khoảng hợp lệ trước khi hiển thị kết quả.
- **FR-027-021** KHI có dữ liệu cân nặng, HỆ THỐNG PHẢI lấy cân nặng từ số đo cơ thể đã ghi và từ các lần lưu hồ sơ có cân nặng.

# Feature 023 — Workout execution web-first

**UC:** UC-28  
**Status:** Approved for D3

- **FR-023-001** WHEN User bắt đầu buổi hôm nay, THE hệ thống PHẢI tạo session snapshot độc lập với lịch.
- **FR-023-002** WHEN User hoàn thành hiệp, THE hệ thống PHẢI lưu reps/weight hoặc duration, RPE tùy chọn và bắt đầu rest timer.
- **FR-023-003** WHEN cùng exercise/set được gửi lặp, THE hệ thống PHẢI cập nhật idempotent, không tạo hai hiệp.
- **FR-023-004** WHEN kết thúc buổi, THE hệ thống PHẢI lưu status completed, end time, volume và lịch sử.
- **FR-023-005** WHERE reload giữa buổi, THE hệ thống PHẢI khôi phục active session từ local persistence.
- **FR-023-006** WHEN template thay đổi sau khi bắt đầu, THE session snapshot PHẢI không đổi.
- **FR-023-007** WHEN User hoàn thành bài theo số lần, THE hệ thống PHẢI lưu số lần thực tế và khối lượng thực tế; không được tự coi target reps là kết quả nếu User chưa xác nhận.
- **FR-023-008** WHEN User hoàn thành bài theo thời lượng, THE hệ thống PHẢI lưu thời lượng thực tế; không được lưu đồng thời reps cho cùng hiệp.
- **FR-023-009** WHEN User nhập RPE, RIR hoặc pain score, THE hệ thống PHẢI validate lần lượt trong khoảng 1–10, 0–10 và 0–10 trước khi persist.
- **FR-023-010** WHEN User sửa một hiệp đã ghi, THE hệ thống PHẢI thay thế kết quả có cùng `(exerciseId, setNumber)`, giữ nguyên thời điểm hoàn thành ban đầu và không khởi động lại rest timer.
- **FR-023-011** WHEN User gửi lặp thao tác hoàn thành cùng hiệp, THE hệ thống PHẢI persist đúng một kết quả cho identity đó.
- **FR-023-012** WHEN mở lịch sử buổi đã hoàn thành, THE hệ thống PHẢI hiển thị chi tiết kết quả thực tế của từng hiệp, gồm reps hoặc duration, weight và các chỉ số cảm nhận đã nhập.
- **FR-023-013** WHEN User đổi thứ tự bài trong session active, THE hệ thống PHẢI chỉ đổi execution order và không mutate snapshot gốc hoặc các hiệp đã ghi.
- **FR-023-014** WHEN User bỏ qua một bài chưa có hiệp, THE hệ thống PHẢI lưu trạng thái skipped; WHERE bài đã có hiệp, THE hệ thống PHẢI từ chối bỏ qua để không làm mơ hồ lịch sử.
- **FR-023-015** WHEN User bật focus cho một bài active, THE hệ thống PHẢI lưu bài đang focus qua reload và cho phép thoát focus mà không đổi dữ liệu bài.
- **FR-023-016** WHEN User thay bài trong session active, THE hệ thống PHẢI giữ snapshot khởi tạo bất biến, ghi adjustment audit và chỉ nhận replacement active cùng measure type chưa có trong session.
- **FR-023-017** WHEN ghi hiệp cho bài thay thế, THE hệ thống PHẢI validate theo target được copy từ bài gốc và lịch sử PHẢI phân biệt bài gốc với bài thay thế.
- **FR-023-018** WHEN template/session snapshot có target riêng theo từng hiệp, THE hệ thống PHẢI giữ set number, reps hoặc duration, target weight và set type `normal`/`warm_up`/`drop_set` bất biến trong snapshot.
- **FR-023-019** WHEN ghi actual set có type `warm_up`, THE thống kê volume PHẢI loại hiệp đó; WHEN type là `drop_set`, THE execution flow PHẢI không khởi động rest timer.

Acceptance: start/done-set/rest/complete/reload/history có tests; actual reps/duration và correction survive reload; double-submit không tạo duplicate; input sai không persist; reorder/skip/focus/substitution không mutate start snapshot và survive reload; advanced target/set type survive snapshot/import và warm-up không tính volume; UI tiếng Việt; web offline.

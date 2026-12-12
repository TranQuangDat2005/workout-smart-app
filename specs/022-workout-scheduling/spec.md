# Feature 022 — Kho bài tập, lịch tuần và Campaign Queue

**UC:** UC-26, UC-27, UC-29  
**Status:** Approved for D2 web-first  
**Date:** 2026-11-21

## Requirements

- **FR-022-001** WHEN User mở kho bài tập, THE hệ thống PHẢI cho phép tìm theo tên tiếng Việt, nhóm cơ và dụng cụ từ dữ liệu local.
- **FR-022-002** WHEN User thêm bài vào một thứ trong lịch tuần, THE hệ thống PHẢI lưu sets/reps/rest và giữ dữ liệu sau reload.
- **FR-022-003** WHEN resolve một ngày, THE hệ thống PHẢI áp dụng ngoại lệ ngày > Campaign active > lịch tuần mặc định.
- **FR-022-004** WHEN tạo Campaign, THE hệ thống PHẢI snapshot lịch tuần, lưu duration theo tuần và đặt vào queue.
- **FR-022-005** WHEN không có Campaign active, THE hệ thống PHẢI kích hoạt Campaign queued hợp lệ đầu tiên một cách idempotent.
- **FR-022-006** WHEN Campaign hết ngày kết thúc, THE hệ thống PHẢI complete Campaign cũ và kích hoạt Campaign kế tiếp từ ngày sau; queue rỗng quay về lịch mặc định.
- **FR-022-007** WHEN User đặt ngoại lệ nghỉ cho ngày cụ thể, THE hệ thống PHẢI resolve ngày đó thành nghỉ mà không sửa template/Campaign.
- **FR-022-008** WHERE offline, THE web-first app PHẢI cho phép dùng kho bài tập, lịch và Campaign từ browser storage.
- **FR-022-009** WHEN Campaign queued có `start_on` trong tương lai, THE hệ thống PHẢI giữ Campaign trong queue và chỉ kích hoạt từ ngày đó trở đi.
- **FR-022-010** WHEN User pause Campaign active, THE hệ thống PHẢI dùng lịch mặc định trong các ngày pause; WHEN resume, THE hệ thống PHẢI kéo dài ngày kết thúc đúng số ngày đã pause và không backfill.
- **FR-022-011** WHEN User kết thúc sớm hoặc cancel Campaign active/paused, THE hệ thống PHẢI giữ hiệu lực của ngày hiện tại và áp dụng trạng thái cuối từ ngày kế tiếp.
- **FR-022-012** WHEN User reorder Campaign queued với queue version hiện tại, THE hệ thống PHẢI cập nhật toàn bộ vị trí deterministic; WHEN version cũ, THE hệ thống PHẢI từ chối thay đổi.
- **FR-022-013** WHEN browser storage schema cũ được mở, THE hệ thống PHẢI migrate idempotent sang schema hiện tại mà không mất lịch, snapshot hoặc Campaign.
- **FR-022-014** WHEN tính weekday/duration qua DST, THE hệ thống PHẢI dùng phép toán ISO local date và giữ duration đúng `7 × số tuần` ngày lịch.
- **FR-022-015** WHERE Tauri runtime, WHEN mutation schedule/Campaign, THE hệ thống PHẢI chờ SQLite document + outbox transaction thành công trước khi cập nhật UI; browser storage chỉ là cache sau commit.
- **FR-022-016** WHEN User tạo custom exercise, THE hệ thống PHẢI validate tên/nhóm cơ/dụng cụ/measure type, tạo stable UUID và persist offline.
- **FR-022-017** WHEN User sửa custom exercise, THE hệ thống PHẢI giữ nguyên ID; seed exercise KHÔNG được sửa/xóa như custom content.
- **FR-022-018** WHEN User xóa custom exercise đã từng được tham chiếu, THE hệ thống PHẢI archive khỏi picker nhưng giữ metadata để snapshot/history vẫn đọc được.
- **FR-022-019** WHEN User lọc kho bài tập, THE hệ thống PHẢI kết hợp text, nhóm cơ, dụng cụ, measure type và trạng thái archived một cách deterministic.
- **FR-022-020** WHEN User sửa planned exercise, THE hệ thống PHẢI validate sets/reps hoặc duration/rest theo measure type trước persist.
- **FR-022-021** WHEN User reorder bài trong một ngày, THE hệ thống PHẢI giữ target của từng bài và reject index ngoài phạm vi.
- **FR-022-022** WHEN User thêm media custom exercise trong desktop, THE hệ thống PHẢI copy file được allowlist vào managed app-data bằng tên hash; browser không được lưu arbitrary local path.

## Acceptance

- Lịch có đủ bảy ngày và reload không mất dữ liệu.
- Unit tests chứng minh precedence, start giữa tuần, future start, duration, rollover, pause/resume, kết thúc sớm/cancel, reorder conflict, DST và queue rỗng.
- Home hiển thị nguồn lịch và danh sách bài hôm nay.
- Campaign giữ snapshot khi lịch mặc định được sửa sau đó.
- Custom exercise CRUD/archive, combined filters, target edit/reorder và managed media có unit/UI/native tests.

## Nhập CSV vào Kho bài tập

- **FR-022-023** KHI người dùng mở chức năng nhập CSV, hệ thống PHẢI cung cấp tệp mẫu UTF-8 gồm Tên bài tập, Nhóm cơ, Dụng cụ và Kiểu đo. Hệ thống PHẢI nhận dấu phẩy hoặc chấm phẩy, kể cả dấu phân cách trong trường đặt trong ngoặc kép.
- **FR-022-024** KHI chọn CSV, hệ thống PHẢI xem trước kết quả, ghi số dòng sai hoặc trùng, và chỉ cho lưu các dòng hợp lệ sau xác nhận. Tối đa 500 dòng dữ liệu và 2 MiB mỗi tệp.
- **FR-022-025** KHI xác nhận, hệ thống PHẢI thêm các bài tập tùy chỉnh vào Kho bằng một lần lưu schedule và giữ lịch tuần cùng snapshot hiện có. Khi lưu lỗi, giao diện PHẢI giữ bản xem trước để người dùng thử lại.

## Nhập CSV vào lịch tuần mặc định

- **FR-022-026** KHI mở nhập CSV ở Lịch tập, hệ thống PHẢI cung cấp mẫu UTF-8 gồm Ngày tập, Tên bài tập, Số hiệp, Số lần, Thời lượng (giây), Nghỉ (giây), có ví dụ cho cả hai kiểu đo.
- **FR-022-027** KHI chọn tệp, hệ thống PHẢI xem trước bài theo thứ, hiệp, chỉ tiêu và thời gian nghỉ. Mỗi dòng PHẢI khớp duy nhất một bài đang hoạt động trong Kho, điền đúng một chỉ tiêu theo kiểu đo, và tuân thủ giới hạn chỉnh lịch hiện có. Dòng lỗi hoặc đã có bài đó cùng thứ PHẢI được báo theo số dòng và bỏ qua.
- **FR-022-028** KHI xác nhận, hệ thống PHẢI thêm các dòng hợp lệ cuối danh sách của từng ngày bằng một lần lưu lịch tuần. Campaign snapshot, ngoại lệ và lịch sử được bảo toàn. Khi hủy hoặc lưu lỗi, hệ thống PHẢI giữ lịch đã lưu trước đó; khi lưu lỗi, giữ bản xem trước.

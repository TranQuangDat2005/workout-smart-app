# ADR 0002 — Phân giải lịch tuần và Campaign Queue

**Ngày:** 2026-11-21  
**Trạng thái:** Accepted

## Bối cảnh

V2 có lịch tuần mặc định lặp vô hạn, Campaign có thời hạn và ngoại lệ cho ngày cụ thể. Nếu không chốt thứ tự ưu tiên, timezone và state transition, cùng một ngày có thể sinh các buổi tập khác nhau sau restart hoặc giữa nhiều thiết bị.

## Quyết định

### Thứ tự phân giải

Lịch hiệu lực cho một `local_date` được chọn theo thứ tự:

1. Ngoại lệ ngày cụ thể, kể cả ngoại lệ “nghỉ”.
2. Snapshot của Campaign đang `active` và bao phủ ngày đó.
3. Mẫu lịch tuần mặc định đang có hiệu lực.

Kết quả phân giải được snapshot vào workout session khi bắt đầu. Mọi chỉnh sửa sau đó không thay đổi session hoặc lịch sử đã tạo.

### Mô hình Campaign

- Trạng thái: `draft`, `queued`, `active`, `paused`, `completed`, `cancelled`.
- Chỉ có tối đa một Campaign `active` hoặc `paused`. Campaign `queued` có `queue_position` duy nhất.
- Khi kích hoạt, Campaign đóng băng snapshot bảy ngày, timezone, `activated_on` và `planned_end_on`. Sửa lịch mặc định không sửa snapshot này.
- Duration theo tuần là đúng `7 × số_tuần` local dates. Campaign có thể bắt đầu giữa tuần; ngày đầu dùng đúng weekday của ngày bắt đầu, không backfill các ngày trước.
- `start_on` là ngày sớm nhất được phép kích hoạt. Nếu đến lượt sau ngày đó, Campaign bắt đầu ở ngày local hiện tại, không tạo session hồi tố.
- Hết `planned_end_on`, Campaign chuyển `completed` khi app kế tiếp chạy rollover; Campaign queued kế tiếp có hiệu lực từ local date tiếp theo. Khi queue hết, lịch mặc định tiếp tục.
- Kết thúc sớm có hiệu lực từ ngày kế tiếp. Muốn đổi lịch còn lại trong ngày hiện tại, User tạo ngoại lệ ngày.
- Pause giữ Campaign ở đầu queue, dùng lịch mặc định trong các ngày pause và kéo dài `planned_end_on` đúng số ngày pause. Resume không backfill.
- Cancel không thể phục hồi trạng thái active; lịch sử và snapshot vẫn được giữ. Restart là một Campaign mới sao chép từ snapshot cũ.
- Chỉ Campaign `draft`/`queued` được reorder. `active`, `paused` và lịch sử không reorder.

### Thời gian và thay đổi múi giờ

- Hồ sơ lưu IANA timezone. Mọi ngày kế hoạch là ISO local date; audit/sync timestamp là UTC.
- Đổi timezone không viết lại session hoặc ngày lịch sử. Hệ thống áp dụng timezone mới cho lần phân giải tiếp theo và cảnh báo nếu ngày local thay đổi.
- Rollover là idempotent và chạy khi app mở/resume, trước khi resolve Today. Không phụ thuộc timer chạy lúc nửa đêm.

### Đồng bộ và cập nhật đồng thời

- Sửa snapshot Campaign, queue reorder và state transition là command có precondition version.
- Queue reorder được lưu như một transaction và phát một change set; không đồng bộ từng vị trí độc lập.
- Conflict dùng quy tắc ADR 0003. Nếu precondition cũ ở local command, thao tác bị từ chối và UI reload queue thay vì âm thầm ghi đè.

## Hệ quả

- Today luôn giải được cùng kết quả từ persisted state.
- Pause không làm mất Campaign nhưng có thể kéo dài ngày kết thúc.
- Ngoại lệ ngày là cơ chế duy nhất để thay ngay nội dung của ngày đã bắt đầu.

## Acceptance evidence bắt buộc ở Gate D/E

- Unit test cho precedence, ngày nghỉ override, start giữa tuần, pause/resume, kết thúc sớm, queue rỗng và restart.
- Test timezone/DST và rollover lặp nhiều lần.
- Test sửa template sau khi session bắt đầu không đổi snapshot lịch sử.
- Test reorder conflict và replay change set idempotent.

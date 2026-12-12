# Feature 038 — Web nhiều tài khoản

Khi khách mở bản web, hệ thống PHẢI yêu cầu đăng nhập hoặc đăng ký trước khi tải dữ liệu cá nhân.
Khi người dùng đọc hoặc ghi, máy chủ PHẢI xác định chủ sở hữu từ phiên đã xác thực.
Khi đăng nhập trên thiết bị khác, hệ thống PHẢI tải hồ sơ, lịch, buổi tập, dinh dưỡng và pantry đã lưu của tài khoản.
Khi hai thiết bị lưu từ cùng phiên bản, hệ thống PHẢI từ chối lần ghi lỗi thời.
Khi đăng xuất, hệ thống PHẢI thu hồi phiên và đóng dữ liệu trong trình duyệt.

Khi build frontend web, hệ thống PHẢI xuất tài nguyên tĩnh trong web/dist. Khi chạy backend web, hệ thống PHẢI dùng entrypoint riêng trong backend/web và hỗ trợ chế độ chỉ phục vụ API để triển khai frontend độc lập.

Khi người dùng mở Cài đặt trên web, giao diện PHẢI giải thích cách dùng cùng tài khoản trên nhiều thiết bị và cách tải dữ liệu mới nhất; mục đồng bộ OneDrive thuộc bản desktop.

Khi có quá 24 yêu cầu đăng nhập hoặc đăng ký trong một phút từ cùng một địa chỉ khách hàng, máy chủ PHẢI trả 429. Khi vận hành đặt `WORKOUTSMART_TRUST_PROXY=1`, hệ thống PHẢI lấy địa chỉ khách hàng từ mục cuối cùng của `X-Forwarded-For`; khi tiêu đề thiếu hoặc không phải địa chỉ IP, hệ thống PHẢI dùng địa chỉ của kết nối trực tiếp. Khi chưa đặt biến này, hệ thống PHẢI KHÔNG dùng tiêu đề đó.

Khi yêu cầu ghi không phải đăng nhập/đăng ký đến mà không có phiên hợp lệ, máy chủ PHẢI từ chối bằng 401 trước khi đọc nội dung yêu cầu.

Khi khởi động, máy chủ PHẢI áp dụng các migration trong `backend/web/migrations` theo thứ tự version, ghi `PRAGMA user_version` và không chạy lại migration đã áp dụng. Khi một migration lỗi, hệ thống PHẢI hoàn tác đúng migration đó và dừng khởi động. Database do phiên bản trước tạo PHẢI mở được mà không mất tài khoản, phiên hay dữ liệu.

Khi đăng ký tài khoản, máy chủ PHẢI băm mật khẩu bằng scrypt N=2^17, r=8, p=1 và lưu tham số cùng giá trị băm. Khi đăng nhập bằng tài khoản có giá trị băm theo tham số cũ, hệ thống PHẢI xác thực bằng tham số cũ và chuyển sang tham số mới sau khi đăng nhập thành công.

Khi phục vụ bản web, máy chủ PHẢI gửi Content-Security-Policy chỉ cho phép tài nguyên cùng origin, không cho nhúng khung và không cho plugin. Khi chạy sau HTTPS (`WORKOUTSMART_HTTPS=1`), máy chủ PHẢI gửi Strict-Transport-Security.

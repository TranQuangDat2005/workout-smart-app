# Cấu hình ứng dụng WorkoutSmart 2.7

Web kết nối đến /api/account trên cùng tên miền. APK và EXE dùng chung tài khoản, hồ sơ và dịch vụ AI với web. Cần mạng để đăng nhập và lưu. Bản này không tự gửi hoặc xóa dữ liệu ngoại tuyến của bản cũ. Trước khi chuyển phiên bản, hãy đồng bộ thay đổi chưa gửi bằng bản cũ.

Chủ dịch vụ thiết lập địa chỉ HTTPS có phục vụ /api/account/state. Người dùng chỉ đăng ký hoặc đăng nhập.

1. Để cố định địa chỉ cho bản build mới, đặt biến repository WORKOUTSMART_API_ORIGIN tại Settings → Secrets and variables → Actions → Variables rồi chạy lại workflow WorkoutSmart EXE and APK bằng Run workflow. Dùng URL gốc, ví dụ `https://fit.example.org`, không thêm đường dẫn, thông tin đăng nhập hay chuỗi truy vấn.
2. Với bản build không có biến trên, ứng dụng lấy trường apiOrigin trong tệp công khai `deploy/workoutsmart-client.json` từ nhánh main của TranQuangDat2005/workout-smart-app trên GitHub. Chủ dịch vụ cập nhật tệp đó trên main khi có tên miền. Ví dụ `{"apiOrigin":"https://fit.example.org"}`. Chỉ điền địa chỉ công khai. Bảo vệ quyền ghi nhánh main. Không đặt khóa, mật khẩu hoặc thông tin cá nhân ở đây. Cấu hình được đọc khi khởi động, GitHub có thể lưu đệm vài phút. Khởi động lại app sau khi cập nhật.
3. Nếu không lấy được cấu hình hợp lệ, app hiển thị trạng thái chưa sẵn sàng. Địa chỉ được chọn bởi mã native, không nhận từ giao diện đăng nhập. Cấu hình sẵn khi build được ưu tiên và không cần truy cập GitHub.

APK nhánh feature dùng khóa ký thử thay đổi mỗi lần build. Bản chính thức cần khóa ký cố định ở workflow tag. Không gỡ bản cũ nếu vẫn còn dữ liệu chỉ lưu trên thiết bị.

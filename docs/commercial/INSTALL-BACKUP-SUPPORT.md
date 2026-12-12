# Cài đặt, backup và support — WorkoutSmartApp 2.5.3

## Yêu cầu hệ thống

- Windows 10 hoặc Windows 11, x64.
- Microsoft Edge WebView2 Runtime. Installer có thể cần Internet nếu máy chưa có runtime này.
- Dung lượng trống tối thiểu khuyến nghị: 250 MB, chưa gồm media và dữ liệu người dùng.
- Internet chỉ cần cho cài WebView2 khi thiếu, LLM provider remote hoặc OneDrive sync; chức năng cốt lõi chạy offline.

## Kiểm tra file trước khi cài

1. Giữ nguyên toàn bộ customer ZIP.
2. Đối chiếu SHA-256 của installer với `SHA256SUMS.txt` bằng PowerShell:

   `Get-FileHash .\WorkoutSmartApp_2.5.3_x64-setup.exe -Algorithm SHA256`

3. Release này ghi rõ trạng thái chữ ký trong `RELEASE-NOTES.md`. Không bỏ qua cảnh báo SmartScreen nếu hash không khớp nguồn mua hàng.
4. Chạy installer và chỉ tiếp tục sau khi đọc/chấp nhận EULA.

## Backup local

1. Thoát hoàn toàn WorkoutSmartApp.
2. Sao lưu toàn bộ thư mục `%APPDATA%\com.workoutsmart.desktop` sang ổ local an toàn không được OneDrive đồng bộ tự động.
3. Không copy riêng file SQLite khi ứng dụng đang chạy và không upload SQLite/WAL/SHM vào OneDrive.
4. Windows Credential Manager giữ API key/khóa sync riêng; backup database không phục hồi các secret đó.

Trước khi restore, thoát app, sao lưu trạng thái hiện tại rồi thay toàn bộ thư mục app data bằng bản backup tương thích. Không restore database từ version mới hơn vào app cũ.

## Update và uninstall

- Installer chặn downgrade mặc định. Hãy backup trước khi update.
- Uninstall có thể giữ app data để bảo vệ dữ liệu khỏi bị xóa ngoài ý muốn. Chỉ xóa app data sau khi đã backup và chắc chắn không cần nữa.

## Yêu cầu support

Liên hệ qua kênh bán hàng nơi bạn mua sản phẩm và cung cấp: bằng chứng mua hàng, version, Windows version, bước tái hiện và mã lỗi. Không gửi API key, recovery phrase, credential, file `.env` hoặc database chứa dữ liệu sức khỏe nếu chưa có quy trình truyền nhận an toàn bằng văn bản.

Phạm vi support/refund áp dụng theo mô tả tại kênh bán và quyền người tiêu dùng bắt buộc. Publisher cần bổ sung địa chỉ hỗ trợ chính thức trước khi mở bán rộng rãi.

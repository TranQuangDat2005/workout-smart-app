# Vận hành WorkoutSmart AI và gói dịch vụ

Áp dụng cho máy chủ bật `WORKOUTSMART_SAAS=1`. Xem [khởi tạo quản trị](saas-admin.md) để tạo khóa chủ và tài khoản quản trị. Sao lưu PostgreSQL trước nâng cấp. API tự áp dụng hai migration 0004 và 0005. Bản cài mới để cổng thanh toán tắt và chỉ hiển thị Free. Dữ liệu của bản thử cục bộ độc lập với máy chủ phát hành.

## Duyệt trên máy

1. Đăng nhập quản trị tại [Admin](http://127.0.0.1:5180/#admin). Dùng cửa sổ riêng tư khác để đăng ký thành viên tại [ứng dụng](http://127.0.0.1:5180/). Mỗi cửa sổ riêng tư của cùng một trình duyệt có thể dùng chung cookie với các cửa sổ riêng tư khác.
2. Mở **Gói dịch vụ**, chỉnh giá, số ngày và danh sách model. Chọn **Hiển thị cho thành viên**. Đổi giá hoặc số ngày áp dụng cho đơn mới. Hạn mức và quyền truy cập model thay đổi ngay cho cả người đang dùng gói. Gói ẩn vẫn có hiệu lực đến hết kỳ đã cấp.
3. Trong **Thanh toán**, chọn **Thử nghiệm**. Tại tài khoản thành viên, mở **Gói dịch vụ**, chọn gói và xác nhận tạo đơn thử. Trong Admin nhấn **Làm mới**, đối chiếu email và nhấn **Duyệt thử**. Tại bảng giá thành viên nhấn **Làm mới**. Đơn thử cấp quyền thật trong cơ sở dữ liệu này và không tính vào doanh thu. Có thể đưa thành viên về Free trong **Thành viên → Quản lý**.
4. Cấp thủ công và gia hạn cùng gói không thu tiền. Đổi gói thủ công thay thời hạn cũ. Thành viên tự mua chỉ được gia hạn cùng gói khi còn hạn. Bản này không tự trích tiền định kỳ.

## Kết nối AI

- Trong **Dịch vụ AI → Thêm dịch vụ**, chọn mẫu VILAO hoặc nhập tên và địa chỉ. [VILAO](https://vilao.vn/products) công bố URL gốc `https://api.vilao.ai/v1`. Chọn đúng mã model trong tài khoản của bạn và nhập từng mã trên một dòng. Giao diện hiện địa chỉ cuối cùng trước khi lưu. Khi chọn gửi tới đúng URL sẽ giữ nguyên đường dẫn tùy chỉnh. Đổi đích phải nhập khóa mới.
- Dịch vụ tự thêm nhận POST tương thích OpenAI Chat Completions, xác thực Bearer, trả JSON không streaming ở `choices[0].message.content`. Cần HTTPS, cổng 443, tên miền công khai có IPv4, không URL chứa mật khẩu, query, fragment hay chuyển hướng. Chỉ gửi khóa tới đúng dịch vụ đã kiểm tra. Không có chế độ tự động thử dịch vụ kế tiếp khi lỗi.
- Khi không chọn model ở cấp gói, thành viên dùng model mặc định. Nếu chọn danh sách riêng, chỉ model có khóa và được bật mới dùng được. Nếu tất cả bị tắt, thành viên dùng ngoại tuyến. Thử AI trong Admin gọi model mặc định, có thể tính phí.
- **Kho kiến thức** cho phép sửa tên trợ lý, lời nhắc và nội dung tham khảo. Thử tra cứu không gọi provider. Mỗi câu hỏi dùng tối đa ba trích đoạn từ ba tài liệu đang bật, xếp hạng theo từ khóa bỏ dấu. Không huấn luyện lại mô hình. Giới hạn 100 tài liệu, mỗi tài liệu 6.000 ký tự. Tách các đoạn bằng dòng trống. Chỉ nhập nội dung đã được phép cung cấp cho thành viên và gửi cho bên xử lý AI. Không đưa thông tin cá nhân vào kho.
- Lượt ngày ưu tiên mức riêng của thành viên, sau đó mức gói, cuối cùng mặc định. Giới hạn toàn dịch vụ luôn áp dụng. Hạn mức phút, ngày, tháng tính theo mốc lịch UTC, không đặt lại khi đổi gói. Một yêu cầu đã chuyển cho model được tính kể cả khi lỗi. Token tạm tính theo số byte văn bản đầu vào cộng phần dự phòng và mức trả lời tối đa. Khi nhà cung cấp trả thống kê token, máy chủ điều chỉnh theo tổng thực tế. Nếu không có thống kê, giữ số tạm tính. Số liệu này không thay thế hóa đơn hoặc ngân sách tại nhà cung cấp.

## Kết nối payOS thật trên máy chủ công khai

1. Xác minh tài khoản và ngân hàng nhận tiền trong kênh [payOS](https://my.payos.vn/). Cấu hình tên miền chạy WorkoutSmart qua HTTPS. Không nhập localhost làm địa chỉ webhook.
2. Để chế độ **Tắt nhận đơn**, nhập URL gốc HTTPS của ứng dụng và đủ Client ID, API Key, Checksum Key trong **Kết nối payOS**, rồi lưu. Không gửi khóa qua chat hoặc ghi vào Git. Máy chủ lưu bộ khóa mã hóa bằng khóa chủ. Trước khi đổi khóa, đối soát các đơn cũ, kể cả thông báo bị chậm.
3. Sao chép URL webhook Admin hiển thị vào kênh payOS. Proxy cần cho phép payOS gửi POST JSON đến `/api/account/payos-webhook` không cần cookie hoặc header riêng của ứng dụng. Không bỏ kiểm tra phiên cho các API khác. Thông báo mẫu có mã 123 không cấp gói. [API payOS](https://payos.vn/docs/api/) và [cấu trúc webhook](https://payos.vn/docs/du-lieu-tra-ve/webhook/).
4. Chỉ bật **payOS · thu tiền thật** khi đã xác minh kênh và thử thông báo thành công. Đối soát một giao dịch thật có kiểm soát trước khi mở bán. Người mua mở QR tại trang payOS, sau đó quay lại và làm mới. Quyền chỉ được cấp sau webhook thành công có chữ ký hợp lệ và khớp mã đơn, liên kết, VND, số tiền. Nếu đã chuyển tiền mà đơn chưa đổi trạng thái, kiểm tra giao dịch và yêu cầu gửi lại webhook trước khi cân nhắc thao tác thủ công.
5. Doanh thu hiển thị là tổng đơn payOS đã xác nhận, chưa khấu trừ chi phí hoặc thuế. Bản này không tự xuất hóa đơn, kê khai thuế hay xử lý hoàn tiền. Xem [biểu phí](https://payos.vn/bang-gia-payos-2026-goi-mien-phi-goi-pro-va-cach-tinh-phi-tung-giao-dich/) và hỏi cơ quan thuế theo loại hình kinh doanh thực tế.

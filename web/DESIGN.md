# Hệ thiết kế WorkoutSmart

Tham chiếu thiết kế Voltagent do người dùng cung cấp. Bố cục dành cho ứng dụng quản lý lịch tập và dinh dưỡng cá nhân.

| Thành phần | Quy ước |
| --- | --- |
| Nền | `#101010` cho workspace và thẻ, `#1a1a1a` cho trường nhập và các dải phụ |
| Màu nhấn | `#00d992` cho hành động chính, đánh dấu trang hiện tại và trạng thái hoạt động, dùng `#101010` cho chữ trên nền xanh |
| Chữ | `#f2f2f2` cho nội dung chính, `#bdbdbd` cho nội dung phụ, `#8b949e` cho chú thích |
| Đường viền | 1 px `#3d3a39`, có thể dùng nét đứt giữa các nhóm nội dung |
| Bo góc | 4 px cho nhãn vuông, 6 px cho nút và trường nhập, 8 px cho thẻ |
| Khoảng cách | Các bước 4, 8, 12, 16, 24, 32 và 48 px |
| Kiểu chữ | Inter, tiêu đề lớn 400. SF Mono hoặc phông monospace hệ thống cho số liệu và thông tin ngày |
| Biểu tượng | Google Material Icons Outlined dạng SVG cục bộ, màu theo phần tử cha, nút chỉ có biểu tượng có tên truy cập bằng tiếng Việt |

Trang Hôm nay ưu tiên tên buổi tập và hành động bắt đầu hoặc tiếp tục. Nếu lịch đang trống, nút chính mở lịch tuần. Danh sách bài tập và các thao tác lịch nằm phía dưới, hiển thị thành hai cột khi đủ chỗ. Sidebar chuyển thành drawer ở cửa sổ dưới 900 px. Nút chính và điều hướng có target tối thiểu 44 px, có focus rõ khi dùng bàn phím. Giữ màu ngữ nghĩa cho lỗi và cảnh báo trong ứng dụng.

Token và kiểu dùng chung nằm trong `src/index.css`. Tiêu đề, ngày và danh sách dùng dữ liệu lịch hiện có.

Nguồn tài nguyên được đóng gói gồm [Google Material Icons Outlined](https://github.com/google/material-design-icons) qua `@material-design-icons/svg@0.14.15` và [Inter Variable](https://fontsource.org/fonts/inter) qua `@fontsource-variable/inter@5.2.5`. Giấy phép có trong `public/third-party/`.

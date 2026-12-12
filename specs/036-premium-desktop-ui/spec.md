# Feature 036 — Premium desktop UI/UX

**Version:** 1.1.0  
**Status:** APPROVED FOR IMPLEMENTATION  
**Date:** 2026-11-22

## 1. Mục tiêu

Thiết kế lại lớp trình bày V2 thành một desktop workspace rõ thứ bậc, dễ quét và dễ thao tác, nhưng giữ nguyên domain logic, local-first boundary, dữ liệu và hành vi AI preview/confirm hiện có.

## 2. User story

Là người dùng cá nhân, tôi muốn biết mình đang ở đâu, việc quan trọng nhất hôm nay là gì và chuyển giữa luyện tập, dinh dưỡng, tiến trình, AI, cài đặt mà không phải đọc một danh sách nút phẳng hoặc dò các card có cùng trọng lượng thị giác.

## 3. Functional requirements — EARS

- **FR-UI-001** WHEN ứng dụng mở workspace, THE hệ thống PHẢI hiển thị brand, hồ sơ local, điều hướng có nhóm và tiêu đề trang hiện tại trong một shell nhất quán.
- **FR-UI-002** WHEN User chuyển workspace, THE hệ thống PHẢI làm nổi bật đúng mục đang active bằng text, icon và surface; trạng thái KHÔNG ĐƯỢC chỉ phụ thuộc màu.
- **FR-UI-003** WHEN User mở trang Hôm nay, THE hệ thống PHẢI ưu tiên buổi tập, trạng thái lịch và CTA bắt đầu/tiếp tục trước các thao tác phụ.
- **FR-UI-004** WHEN viewport nhỏ hơn 900 px, THE điều hướng PHẢI chuyển thành drawer có backdrop, close/Escape và không che nội dung sau khi chọn mục.
- **FR-UI-005** WHERE viewport từ 320 px đến 899 px, THE nội dung PHẢI giữ được thứ tự đọc, không tạo horizontal overflow và action chính PHẢI có touch target tối thiểu 44 px.
- **FR-UI-006** WHEN dùng bàn phím, THE mọi navigation/action/input PHẢI có focus visible, label hoặc accessible name và thứ tự focus hợp lý.
- **FR-UI-007** WHEN mở Trợ lý AI, THE panel PHẢI giữ semantics provider/model/thread hiện có, dùng overlay accessible ở viewport hẹp và không làm mất trạng thái trang chính.
- **FR-UI-008** WHEN hiển thị loading, empty, error hoặc success, THE hệ thống PHẢI dùng text rõ nghĩa cùng visual state nhất quán; KHÔNG ĐƯỢC chỉ dùng màu.
- **FR-UI-009** WHEN render text tiếng Việt, THE build PHẢI giữ UTF-8 hợp lệ, không có replacement character hoặc mojibake trong source UI.
- **FR-UI-010** WHEN redesign hoàn tất, THE hệ thống PHẢI giữ nguyên các customer journey hiện có cho onboarding, workout, nutrition, pantry, statistics, provider và sync settings.
- **FR-UI-011** WHEN hiển thị tính năng quản lý thực phẩm cho User, THE giao diện PHẢI dùng thuật ngữ tiếng Việt “Kho thực phẩm” và “kế hoạch bữa ăn”; KHÔNG ĐƯỢC hiển thị tên kỹ thuật `pantry`, `meal plan` hoặc `nutrition` trong nhãn/hướng dẫn/lỗi.
- **FR-UI-012** WHEN User thu nhỏ cửa sổ từ 360×560 đến 899 px, THE mọi workspace PHẢI chuyển layout theo viewport, không horizontal overflow và form/action PHẢI xếp dọc khi không đủ chiều rộng.
- **FR-UI-013** KHI hiển thị giao diện V2, ỨNG DỤNG PHẢI dùng các token trong `web/DESIGN.md` cho nền, chữ, đường viền, trường nhập và nút. KHI mở Hôm nay, ỨNG DỤNG PHẢI đặt tên buổi tập, nguồn lịch và hành động chính trước danh sách bài tập và thao tác nhanh.
- **FR-UI-014** KHI một thao tác hoặc mục điều hướng có biểu tượng, ỨNG DỤNG PHẢI dùng SVG Google Material Icons đóng gói cục bộ. KHI nút chỉ có biểu tượng, NÚT PHẢI có tên tiếng Việt cho công nghệ hỗ trợ.
- **FR-UI-015** KHI lịch hôm nay chưa có bài tập và không có buổi đang chạy, ỨNG DỤNG PHẢI đưa người dùng đến lịch tuần qua hành động chính “Lên lịch tập”. KHI có buổi đang chạy, ỨNG DỤNG PHẢI ưu tiên “Tiếp tục buổi tập”.

## 4. Non-functional requirements

- Không thêm network dependency, font CDN, analytics hoặc telemetry.
- SVG của Google Material Icons và font Inter được đóng gói với ứng dụng. Biểu tượng trang trí có `aria-hidden`.
- Một token system canonical cho màu, spacing, radius, typography, elevation và motion.
- Motion tôn trọng `prefers-reduced-motion`.
- Contrast mục tiêu WCAG AA cho text/action chính.
- Module UI mới đạt tối thiểu 80% line coverage; full suite không regression.

## 5. Out of scope

- Thay domain model, SQLite schema, provider protocol hoặc sync protocol.
- Thêm social, payment, auth, wearable hoặc live coaching.
- Tự động ghi mutation từ AI.

## 6. Acceptance evidence

| Gate | Evidence bắt buộc |
| --- | --- |
| A | Audit shell/CSS hiện tại, Git status và ADR local-first |
| B | General Spec, lifecycle và Feature 036 nhất quán |
| C | IA, token, responsive, accessibility và test matrix được review |
| D | Shell mới, navigation groups, page context, responsive drawer và visual states chạy được |
| E | Unit, coverage, lint, production build, Chromium E2E, UTF-8 scan và screenshot desktop/mobile PASS |


## Khoảng cách giao diện

- **FR-UI-016** KHI hiển thị các nhóm nội dung liên tiếp trong workspace, ỨNG DỤNG PHẢI tách các nhóm bằng 24 px và dùng 16 px dưới 640 px. KHI hiển thị biểu mẫu hồ sơ hoặc tài khoản, ỨNG DỤNG PHẢI tách các trường và hành động độc lập bằng 16 px, và nhãn với trường nhập bằng 8 px.

- **FR-UI-017** KHI hiển thị Bộ lọc hoặc biểu mẫu bài tập tùy chỉnh trong Kho bài tập, nhãn của mỗi trường PHẢI nằm trên điều khiển với khoảng cách 8 px. KHI không đủ chiều rộng, các trường PHẢI xuống dòng và giữ khoảng cách 16 px giữa các trường.

- **FR-UI-018** KHI một trường nhập, chọn hoặc vùng văn bản có nhãn bao quanh, ỨNG DỤNG PHẢI đặt nhãn trên điều khiển với khoảng cách 8 px cả trong và ngoài form. KHI checkbox có nhãn cùng hàng, ỨNG DỤNG PHẢI chừa 8 px giữa hộp và nội dung.

- **FR-UI-019** KHI Trợ lý hiển thị thẻ xem trước, khoảng cách giữa các hành động PHẢI là 8 px, các nút PHẢI được phép xuống dòng, và phần hành động PHẢI cách nội dung 12 px.

- **FR-UI-020** KHI tài khoản web chưa có buổi tập hoàn tất, trang Lịch sử PHẢI mô tả trạng thái trống và có đường quay về Hôm nay. KHI người dùng hủy sửa hồ sơ, lần mở tiếp theo PHẢI hiển thị giá trị đã lưu. KHI dùng bản nhiều thiết bị, giao diện PHẢI mô tả dữ liệu theo tài khoản.

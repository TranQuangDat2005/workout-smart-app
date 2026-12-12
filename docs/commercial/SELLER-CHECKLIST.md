# Seller checklist — WorkoutSmartApp 2.5.3

## Đã hoàn tất bằng evidence local

- [x] Full frontend/Rust regression, lint, build và Chromium journey.
- [x] npm production + full toolchain audit: 0 vulnerability.
- [x] RustSec audit: 0 vulnerability; SQLite bundled đã nâng lên bản vá.
- [x] Publisher/copyright/category/description/icon và downgrade protection.
- [x] EULA được nhúng vào NSIS và buộc hiển thị trước cài đặt.
- [x] Privacy, safety, backup/support, third-party notices và dependency inventory.
- [x] Customer ZIP exact allowlist; verify hash trước/sau giải nén.

## Owner phải hoàn thành trước khi bán rộng rãi

- [ ] Cố vấn pháp lý duyệt EULA, privacy, refund và consumer rights theo quốc gia/kênh bán.
- [ ] Xác nhận tên pháp lý/publisher, thông tin thuế/hóa đơn và địa chỉ support chính thức.
- [ ] Mua certificate code-signing phù hợp, ký executable/installer với timestamp và kiểm lại hash/signature.
- [ ] Chạy install/update/downgrade-block/uninstall trên Windows 10/11 x64 VM sạch; xác nhận WebView2 bootstrap.
- [ ] Xác nhận giá, phạm vi update, số thiết bị, refund và SLA support trên trang bán khớp EULA.
- [ ] Nếu ký lại installer, chạy lại package script để tái tạo manifest và customer ZIP; không tái sử dụng hash unsigned.

## Artifact hiện tại

`WorkoutSmartApp-2.5.3-commercial.zip` là bộ phát hành kỹ thuật đã kiểm chứng nhưng installer còn `NotSigned`. Không quảng cáo là signed/SmartScreen-trusted trước khi hoàn thành các mục trên.

# Feature 035 — Commercial distribution hardening

**Status:** APPROVED FOR IMPLEMENTATION  
**Target:** WorkoutSmartApp 2.4.0 Windows x64

## Mục tiêu

Đóng gói WorkoutSmartApp thành bộ phát hành thương mại có thể giao cho người mua, tự kiểm toàn vẹn, có điều khoản sử dụng và disclosure rõ ràng, nhưng không thêm account, DRM, payment hoặc telemetry.

## Requirements EARS

- **FR-035-001** WHEN tạo release thương mại, THE pipeline PHẢI đồng bộ cùng một semantic version trong npm, Cargo, lockfile và Tauri config trước khi build.
- **FR-035-002** WHEN User chạy installer, THE NSIS installer PHẢI hiển thị EULA và chỉ tiếp tục sau khi User chấp nhận.
- **FR-035-003** WHEN Windows hiển thị metadata ứng dụng/installer, THE package PHẢI có product name, publisher, copyright, category, mô tả và icon nhất quán.
- **FR-035-004** WHEN tạo customer bundle, THE pipeline PHẢI chỉ đưa vào allowlist gồm installer, checksum manifest, release note, EULA, privacy notice, safety disclaimer, hướng dẫn cài đặt/backup/support và dependency inventory.
- **FR-035-005** WHEN kiểm customer bundle, THE verifier PHẢI từ chối file thiếu, file thừa, hash mismatch, version mismatch hoặc path không canonical.
- **FR-035-006** WHERE artifact chưa được ký Authenticode, THE tài liệu phát hành PHẢI ghi rõ `NotSigned`; hệ thống KHÔNG ĐƯỢC tuyên bố artifact đã ký hoặc vượt SmartScreen.
- **FR-035-007** WHEN disclosure quyền riêng tư được giao, THE tài liệu PHẢI mô tả dữ liệu local, Windows Credential Manager, provider AI tùy chọn và OneDrive sync tùy chọn; KHÔNG tuyên bố bên thứ ba thuộc quyền kiểm soát của WorkoutSmartApp.
- **FR-035-008** WHEN giao dependency inventory, THE pipeline PHẢI lấy package/version/license từ lockfile/metadata hiện hành thay vì danh sách viết tay.
- **FR-035-009** WHEN quét bộ phát hành, THE verifier PHẢI từ chối `.env`, secret, credential, SQLite/WAL/SHM, log runtime, source map và source code ngoài allowlist.
- **FR-035-010** WHEN User cài bản cũ hơn bản đang có, THE installer PHẢI chặn downgrade mặc định.

## License baseline

- Licensor/publisher: Trần Quang Đạt, theo owner canonical trong General Spec.
- License thương mại không độc quyền, không chuyển nhượng, dành cho một người mua trên thiết bị người đó sở hữu hoặc kiểm soát.
- Không bán lại, phân phối lại, reverse engineer ngoài phạm vi pháp luật bắt buộc cho phép.
- Không có DRM/account; bằng chứng mua hàng và điều khoản của kênh bán là căn cứ support/refund.
- EULA là mẫu vận hành cần owner/cố vấn pháp lý duyệt trước khi bán ở một jurisdiction cụ thể.

## Ngoài phạm vi

- Payment gateway, license server, activation/DRM, account hoặc telemetry.
- Tự tạo certificate, giả chữ ký số hoặc tự quyết chính sách thuế/refund theo quốc gia.
- Tuyên bố y khoa hoặc bảo đảm kết quả tập luyện/dinh dưỡng.

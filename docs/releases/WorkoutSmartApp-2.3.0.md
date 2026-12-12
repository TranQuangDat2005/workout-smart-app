# WorkoutSmartApp 2.3.0 — Windows x64

- Installer: `artifacts/WorkoutSmartApp_2.3.0_x64-setup.exe`
- Size: 4.091.259 bytes
- SHA-256: `D84AE2E3499493AD66B5772E1B24BF54C3B54F2D9775843F3EF2DB4557E900EB`
- Signature: `NotSigned`

## Mới trong 2.3.0

- Conversation thread local-first lưu trong SQLite, có lịch sử độc lập theo thread.
- Tạo, chuyển, đổi tên, archive và xóa thread; xóa cascade message sau xác nhận.
- Context provider nhiều lượt được giới hạn 20 message và 32 KiB.
- User message và assistant response normalized được lưu atomically sau provider success.
- Provider error/cancel không tạo assistant message giả hoặc partial history.
- Chat panel hỗ trợ quản lý thread và vẫn chuyển thành overlay accessible trên màn hình hẹp.

Máy khách không cần Java, Spring Boot, .NET, Node.js hoặc Rust. Vì chưa ký code, Windows SmartScreen có thể cảnh báo nhà phát hành không xác định.

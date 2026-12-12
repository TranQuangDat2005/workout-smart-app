# ADR 0005 — Web nhiều tài khoản

Accepted 2026-12-08. Theo quyết định của chủ sản phẩm, bản web dùng Node/SQLite trên máy chủ, cookie phiên opaque HttpOnly và snapshot riêng theo chủ sở hữu. Ghi có kiểm tra phiên bản. Máy khách giữ dữ liệu trong bộ nhớ. Không tự gán dữ liệu desktop cho tài khoản. ADR 0001 tiếp tục áp dụng cho Tauri.

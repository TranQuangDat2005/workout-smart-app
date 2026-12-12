# Review 037 — 2026-11-22

- Provider list dùng section icon/divider, không còn card grid.
- API key chưa cấu hình dùng input write-only và hỗ trợ Enter; đã cấu hình chỉ có trạng thái và Reset.
- Add Provider là popover có nhóm built-in và Compatible APIs; cấu hình mở sub-page có Back/Save.
- Error giữ context; delete chỉ rời sub-page sau khi IPC thành công.
- Browser fallback không render secret input; React không đọc secret từ IPC/storage.
- Responsive dưới 760 px chuyển control sang một cột.

**Gate E:** targeted 5/5, full Jest 38 suites/163 tests, line coverage module 90,19%, lint PASS, production build PASS, Chromium E2E 7/7. Các warning legacy React act/jsdom media được ghi nhận trong nhật ký và không thuộc slice.


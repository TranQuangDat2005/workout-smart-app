# Plan 037 — Zed LLM Provider Settings parity

## Gate A/B

- Source of truth: Zed `crates/settings_ui/src/pages/llm_providers_page.rs` và tài liệu AI chính thức, đối chiếu ngày 2026-11-22.
- Feature 033 giữ registry/credential/network boundary; Feature 037 thay interaction và presentation layer.

## Gate C — thiết kế

### Token

- `canvas #11151a`, `surface #171c22`, `border #29313a`, `muted #77818e`, `text #ffffff`, `focus #a8f000`.
- Segoe UI Variable; label 13–14 px, title provider 13 px; không all-caps decorative label.

### Layout

```text
LLM Providers                                      [＋ Thêm provider]
Mô tả ngắn

[icon] OpenAI
────────────────────────────────────────────────────────────────────
API key + hướng dẫn                     [write-only input] [Lưu key]

[icon] Ollama
────────────────────────────────────────────────────────────────────
Cấu hình provider                                   [Cấu hình  ›]
```

Sub-page thay nội dung tại chỗ, không modal nổi. Trên màn hẹp, hai cột chuyển thành một cột.

### Slice D

1. Tách catalog/icon/helpers và viết lại component semantic.
2. Thay CSS provider cũ bằng section/sub-page/popover responsive.
3. Mở rộng regression tests và kiểm chứng toàn bộ frontend.

## Gate E

- Targeted Jest → full Jest → lint → build → E2E phù hợp.
- Ghi tất cả warning/failure và root-cause fix vào nhật ký.


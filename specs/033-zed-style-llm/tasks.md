# Tasks 033 — Zed-style LLM Providers và right chat panel

| ID | Gate | Task | Evidence | Trạng thái |
| --- | --- | --- | --- | --- |
| T033-01 | A | Audit singleton OpenAI, shell, security boundary | Spec/plan references | PASS |
| T033-02 | B | Cập nhật General Spec/feature lifecycle/version target | General Spec và package 2.2.0 | PASS |
| T033-03 | C | Chốt data model migration 013 | Data model review | PASS |
| T033-04 | C | Chốt IPC/provider adapter contract | Contract review | PASS |
| T033-05 | C | Threat model SSRF/secret/prompt/tool | Threat-to-test mapping | PASS |
| T033-06 | D1 | Backup file >200 dòng trước refactor | Backup + SHA-256 đã ghi | PASS |
| T033-07 | D1 | Migration 013 + registry/provider repository | Migration/repository tests | PASS |
| T033-08 | D1 | Credential store theo provider UUID | Memory test + legacy fallback | PASS |
| T033-09 | D1 | CRUD/default/enable/delete IPC | Rust command tests | PASS |
| T033-10 | D2 | OpenAI Responses adapter | Request/parser tests | PASS |
| T033-11 | D2 | Anthropic Messages adapter | Request/parser tests | PASS |
| T033-12 | D2 | Gemini adapter | Request/parser tests | PASS |
| T033-13 | D2 | OpenAI-compatible/OpenRouter/Ollama adapter | Mock HTTP tests | PASS |
| T033-14 | D2 | Model discovery + connection test | Bounded mock tests | PASS |
| T033-15 | D2 | SSRF, redirect, timeout, retry, cancellation | Security/fault tests | PASS |
| T033-16 | D3 | Desktop adapter/types/validation | Jest tests | PASS |
| T033-17 | D3 | Settings LLM provider CRUD UI | Component/a11y tests | PASS |
| T033-18 | D4 | Right chat panel + selector/composer | Component tests | PASS |
| T033-19 | D4 | Split layout + mobile overlay + Escape | Chromium E2E | PASS |
| T033-20 | D4 | Proposal preview/confirm regression | Unit/integration/E2E | PASS |
| T033-21 | E | Frontend test/lint/build/E2E | 153 tests + E2E 5/5 | PASS |
| T033-22 | E | Rust fmt/test/clippy/coverage | 82 PASS; modules mới >80% | PASS |
| T033-23 | E | Tauri 2.2.0 package/hash/release note | NSIS + SHA-256 | PASS |
| T033-24 | E | Dọn cache và chỉ giữ artifact mới | Chỉ còn installer 2.2.0 + checksum | PASS |


# Plan 035 — Gate A → E

## Gate A/B

- Audit artifact 2.3.0, metadata Tauri, tài liệu pháp lý/distribution và blocker external.
- Cập nhật General Spec 2.4.0 và feature lifecycle.

## Gate C

- Chốt package allowlist, checksum contract, dependency inventory và threat model.
- Không thay đổi schema/IPC/domain runtime.

## Gate D

1. D1: EULA/privacy/safety/support/install-backup documents.
2. D2: publisher/copyright/category/description/NSIS license + downgrade policy.
3. D3: deterministic commercial-bundle builder/verifier và dependency inventory.

## Gate E

- Full Rust/frontend regression, lint, build, Chromium.
- NSIS 2.4.0 build; verify PE version/hash/AuthentiCode và EULA embedding.
- Build customer ZIP từ allowlist, verify ZIP/hash/forbidden content.
- Code signing và fresh-machine install chỉ PASS khi có certificate + clean VM thật.

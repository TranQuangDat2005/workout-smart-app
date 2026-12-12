# Threat model 035

| Threat | Control | Evidence |
| --- | --- | --- |
| Installer bị thay thế | SHA-256 manifest + verify sau copy/ZIP | Package verifier test |
| File bí mật/dữ liệu runtime lọt bundle | Exact allowlist + forbidden scanner | Negative fixture tests |
| Zip-slip/duplicate/ADS | Canonical root filenames, reject `..`, `:`, duplicate | Package verifier tests |
| Version drift | Đối chiếu npm/Cargo/Tauri/PE/docs | Version verifier |
| Điều khoản không được hiển thị | `bundle.licenseFile` trong NSIS | Generated NSIS script/build evidence |
| Dependency attribution stale | Sinh từ lockfile/Cargo metadata mỗi release | Inventory generator |
| Tuyên bố chữ ký giả | Authenticode status vào release note/checkpoint | Signature check |
| Downgrade ghi đè bản mới | `allowDowngrades=false` | Config/build inspection |
| Dữ liệu sức khỏe bị hiểu là tư vấn y khoa | Safety disclaimer rõ ràng | Bundle allowlist/document review |

Residual risk: EULA/privacy/refund cần tư vấn pháp lý theo thị trường bán; SmartScreen reputation cần certificate và thời gian; clean install/uninstall cần Windows VM/Sandbox.

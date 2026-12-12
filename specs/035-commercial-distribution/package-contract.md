# Package contract 035

Customer ZIP root PHẢI chứa đúng:

- `WorkoutSmartApp_2.4.0_x64-setup.exe`
- `SHA256SUMS.txt`
- `RELEASE-NOTES.md`
- `EULA.txt`
- `PRIVACY.md`
- `SAFETY-DISCLAIMER.md`
- `INSTALL-BACKUP-SUPPORT.md`
- `THIRD-PARTY-NOTICES.md`
- `DEPENDENCY-INVENTORY.json`

`SHA256SUMS.txt` dùng SHA-256 uppercase, hai khoảng trắng và tên file canonical. Manifest hash mọi file khác chính nó. ZIP không chứa directory entry ngoài root, path tuyệt đối, `..`, alternate data stream hoặc duplicate name.

Verifier kiểm version 2.4.0 ở tên installer, PE ProductVersion/FileVersion, release note và inventory; kiểm exact allowlist; hash; forbidden extension/name/content marker. Artifact unsigned phải được ghi `NotSigned` trong release note.

# Scope Decision — Personal Single-User App

**Dự án:** WorkoutSmartApp  
**Loại tài liệu:** Scope-Change Audit & Architecture Decision  
**Ngày quyết định:** 21/11/2026  
**Người quyết định:** Product Owner  
**Mức độ ảnh hưởng:** Critical — thay đổi mô hình sản phẩm và kiến trúc hệ thống  
**Trạng thái:** Quyết định phạm vi được xác lập, cần cập nhật đặc tả và triển khai.

* * *

## 1\. Owner Decision — Quyết định chính thức

WorkoutSmartApp chuyển thành **ứng dụng cá nhân dành cho một người sử dụng duy nhất (Personal Single-User Application)**.

Quyết định này thay thế mọi yêu cầu trước đây về quản lý nhiều tài khoản, xác thực người dùng và tương tác xã hội.

Các nguyên tắc kiến trúc được chốt:

1. Mỗi bản cài đặt có đúng **một hồ sơ cá nhân đang hoạt động**.
2. Người dùng mở ứng dụng trực tiếp, không đăng ký, đăng nhập hoặc xác minh OTP.
3. Backend không sử dụng JWT, refresh token, session đăng nhập hoặc vai trò tài khoản.
4. Hồ sơ cá nhân được lưu trong PostgreSQL và được backend xác định nội bộ.
5. Mọi chức năng tập luyện, dinh dưỡng và thống kê phục vụ người dùng cá nhân.
6. Loại bỏ toàn bộ hoạt động thi đấu, bạn bè, cộng đồng và tương tác giữa người dùng.
7. Giữ lại các chức năng AI/BYOK đã được phê duyệt, với cơ chế bảo vệ khóa và dữ liệu cá nhân.
8. Giữ nguyên lịch sử Flyway migration và bảo toàn dữ liệu hiện có.

**Ưu tiên quyết định:** Product Owner 21/11/2026 → đặc tả được cập nhật → constitution được cập nhật → implementation.

Các tài liệu cũ có nội dung mâu thuẫn phải được đánh dấu superseded.

* * *

## 2\. Scope — Phạm vi mới

### 2.1. IN SCOPE — Giữ lại

| Nhóm | Chức năng |
| --- | --- |
| Personal Profile | Hồ sơ cá nhân, thể trạng, mục tiêu, kinh nghiệm tập |
| Onboarding | Thiết lập hồ sơ lần đầu, không tạo tài khoản |
| Workout Planning | Gợi ý lịch tập dựa trên Rule Engine |
| Workout Tracking | Sets, reps, weight, thời gian nghỉ |
| Exercise Library | Danh mục bài tập và hướng dẫn GIF/ảnh |
| Custom Exercise | Tự tạo bài tập, lưu media cá nhân |
| Workout History | Lịch sử và tiến trình tập |
| Nutrition | TDEE, calo, macro, nhật ký ăn uống |
| Body Tracking | Cân nặng, số đo, tiến trình cơ thể |
| Personal Statistics | Biểu đồ và thống kê cá nhân |
| Personal Streak | Chuỗi tuần đạt mục tiêu tập luyện |
| Pantry | Quản lý thực phẩm và nguyên liệu cá nhân |
| Meal Planning | Lập kế hoạch bữa ăn |
| Intelligent PT | Hỗ trợ cá nhân bằng AI theo phạm vi được duyệt |
| BYOK | Cấu hình khóa API của người dùng |
| Offline Sync | Đồng bộ và xử lý dữ liệu khi mất kết nối |
| Personal Settings | Cấu hình, xuất và quản lý dữ liệu cá nhân |

**Personal Streak** tiếp tục sử dụng định nghĩa hiện hành: số tuần liên tiếp có ít nhất ba buổi tập.

### 2.2. OUT OF SCOPE — Loại bỏ

- Đăng ký, đăng nhập và đăng xuất tài khoản.
- Email verification, OTP, quên và đặt lại mật khẩu.
- JWT access token, refresh token và RBAC.
- Quản lý nhiều người dùng, khóa hoặc cấm tài khoản.
- Kết bạn, tìm kiếm bạn bè, lời mời kết bạn.
- Leaderboard và xếp hạng giữa người dùng.
- Challenge, thi đấu và bảng thành tích cộng đồng.
- Community feed, bài đăng, bình luận và lượt thích.
- Chia sẻ hoạt động tập luyện đến người dùng khác.
- Thông báo phát sinh từ tương tác xã hội.
- Quản trị tài khoản người dùng.
- Mọi API phục vụ giao tiếp hoặc tương tác giữa người dùng.

Việc lưu dữ liệu cá nhân, tính streak và thống kê tiến bộ vẫn thuộc phạm vi sản phẩm.

* * *

## 3\. Conflict Matrix — Ma trận xung đột

| Thành phần | Yêu cầu cũ | Quyết định mới | Hành động |
| --- | --- | --- | --- |
| General Spec | Có account và social | Personal single-user | Sửa phạm vi và UC |
| Constitution | Quy tắc dựa trên user/account | Local personal profile | Cập nhật nguyên tắc |
| AGENTS.md | JWT, social, hạn chế AI cũ | Theo scope owner mới | Đồng bộ hướng dẫn |
| Feature 007 | Registration, OTP, JWT | Loại bỏ xác thực tài khoản | Retire spec |
| Feature 003 | Friends, leaderboard, community | Loại bỏ hoàn toàn | Retire spec |
| Feature 006 | Admin quản lý user | Không còn multi-user admin | Thu hẹp phạm vi |
| Feature 020 draft | BYOK và dữ liệu theo user | BYOK theo local profile | Sửa ownership |
| Web routing | Protected routes và login | Onboarding hoặc dashboard | Refactor routing |
| Backend Security | Authentication principal | LocalProfileContext | Refactor security |
| Database | users, token và social tables | Một profile hoạt động | Migration bổ sung |
| Workout ownership | user\_id từ JWT | ID do backend xác định | Sửa service boundary |
| Offline sync | Đồng bộ theo user | Đồng bộ theo local profile | Giữ idempotency |
| Administration | ROLE\_ADMIN | Local settings | Loại bỏ RBAC |
| API contracts | Bearer token | API được bảo vệ ở network boundary | Cập nhật contract |
| Mobile | Luồng account dự kiến | Onboarding cá nhân | Đồng bộ thiết kế |

**Xung đột đặc biệt:** AGENTS.md còn quy định cũ về AI/ML. General Spec v0.5 và feature 020 đã đưa các chức năng AI tùy chọn vào phạm vi. Cần đồng bộ tài liệu theo quyết định đã được phê duyệt, đồng thời bảo đảm AI không thay thế các quy tắc tính toán xác định.

* * *

## 4\. Target Architecture — Kiến trúc đích

### 4.1\. Single-User Domain Model

Kiến trúc được chọn là **Local-First, Single Installation, Single Active Profile**.

```
React Web / Flutter
        ↓
Local API Access Boundary
        ↓
Spring Boot REST API
        ↓
LocalProfileContext
        ↓
Domain Services
        ↓
PostgreSQL
```

Backend tự xác định hồ sơ hiện hành thông qua LocalProfileContext hoặc PersonalProfileService.

Không cho phép request chọn một user\_id tùy ý để truy cập dữ liệu.

Các domain service tiếp tục thực hiện kiểm tra quyền sở hữu bản ghi dựa trên ID hồ sơ nội bộ.

**Quyết định dữ liệu:** Giữ ID của hồ sơ hiện có để duy trì quan hệ khóa ngoại. users có thể được chuyển dần thành mô hình personal\_profiles thông qua migration tương thích.

### 4.2. API Access Boundary — Localhost và LAN

**Chế độ mặc định: Localhost Only.**

- Backend bind vào 127.0.0.1 hoặc ::1.
- PostgreSQL chỉ cho phép kết nối nội bộ phù hợp cấu hình triển khai.
- Web và API ưu tiên cùng origin.
- Giới hạn CORS theo origin được cấu hình.
- Kiểm tra Origin, Host và bảo vệ CSRF đối với thao tác thay đổi dữ liệu.
- Ngăn rủi ro DNS rebinding và truy cập ngoài ý muốn.
- Không công khai API trực tiếp ra Internet.

**Chế độ LAN: Opt-in.**

Cho phép truy cập LAN chỉ khi người dùng chủ động bật và có lớp kiểm soát truy cập thiết bị độc lập, chẳng hạn gateway có xác thực thiết bị hoặc ghép cặp.

Cơ chế này bảo vệ quyền truy cập thiết bị mà không yêu cầu tạo tài khoản WorkoutSmartApp.

Không triển khai API LAN mở hoàn toàn khi chưa có lớp bảo vệ.

### 4.3\. BYOK Secret Management

BYOK được giữ trong phạm vi chức năng AI tùy chọn.

Yêu cầu bảo mật:

1. Khóa API được lưu phía backend.
2. Mã hóa khóa bằng secret từ OS credential store hoặc cơ chế quản lý khóa an toàn.
3. Không lưu plaintext API key trong PostgreSQL.
4. Không đưa secret vào repository, URL, log hoặc browser storage.
5. API trả về trạng thái cấu hình và thông tin đã che, không trả lại khóa đầy đủ.
6. Hỗ trợ thay thế và xóa khóa.
7. Kiểm soát endpoint AI tùy chỉnh để hạn chế SSRF, redirect nguy hiểm và truy cập địa chỉ nội bộ.
8. AI lỗi hoặc chưa cấu hình thì chức năng tập luyện và dinh dưỡng cốt lõi vẫn hoạt động.

Các đề xuất AI ảnh hưởng đến kế hoạch tập hoặc dinh dưỡng phải được người dùng xác nhận trước khi áp dụng.

### 4.4\. Onboarding UX

**Lần đầu mở ứng dụng:**

Welcome → Personal Profile → Fitness Goal → Experience → Equipment → Body Metrics → Dashboard.

Thiết lập dinh dưỡng và BYOK có thể thực hiện sau.

**Các lần mở tiếp theo:** Truy cập Dashboard trực tiếp.

Không hiển thị Login, Register, Forgot Password, Verify OTP hoặc Logout.

Cho phép sửa hồ sơ, xuất dữ liệu và đặt lại dữ liệu cá nhân trong Settings.

* * *

## 5\. Data & Migration Compatibility

### 5.1. Migration hiện có

Inventory trước đó ghi nhận Flyway migrations từ V1\_\_init.sql đến V19\_\_social\_feed.sql.

Các nhóm liên quan:

| Migration | Dữ liệu quan trọng |
| --- | --- |
| V1 | Users và hồ sơ |
| V2 | OTP, refresh tokens |
| V4–V6 | Workout, nutrition và FK tới users |
| V7 | Friendship, leaderboard, challenge |
| V8 | Audit logs |
| V9–V18 | Hồ sơ, workout, sync và calorie |
| V19 | Community posts, likes, comments |

**Quyết định bắt buộc:** Không xóa, sửa nội dung hoặc đánh số lại các migration lịch sử.

Mọi thay đổi schema phải thực hiện bằng migration mới có version lớn hơn migration hiện hành cao nhất.

### 5.2. Chiến lược chuyển đổi

| Trạng thái database | Hành động |
| --- | --- |
| Database mới, 0 user | Tạo hồ sơ cá nhân khi onboarding |
| Database có 1 user | Giữ ID và dữ liệu hiện có |
| Database có nhiều user | Dừng kích hoạt single-profile, yêu cầu lựa chọn hoặc chuyển dữ liệu có kiểm soát |
| Có dữ liệu social | Lưu trữ tạm thời để hỗ trợ rollback/export |
| Có token hoặc OTP cũ | Vô hiệu hóa và loại khỏi runtime |
| Có FK user\_id | Giữ quan hệ hiện có |
| Có cột email/password bắt buộc | Điều chỉnh constraint qua migration mới |

Không tự động gộp dữ liệu của nhiều tài khoản.

Không giả định ID hồ sơ luôn bằng 1.

Nên bổ sung bảng metadata cho bản cài đặt, liên kết tới một hồ sơ hoạt động duy nhất.

Các dữ liệu tài khoản cũ không được liên kết với hồ sơ đang hoạt động phải được cách ly khỏi các API cá nhân.

### 5.3. Ownership và Idempotency

Các cột user\_id, owner\_id có thể tiếp tục tồn tại như **khóa ngoại sở hữu dữ liệu nội bộ**.

Backend phải xác định owner thống nhất, kể cả với custom exercises, foods, plans, workout sessions và feature 020.

Giữ nguyên các bảo đảm đồng bộ:

- Last-Write-Wins đối với xung đột offline.
- UPSERT workout\_sets theo (session\_id, session\_exercise\_id, set\_number).
- Double-tap guard phía client.
- Idempotency khi request được gửi lại.
- Kiểm soát cập nhật đồng thời và chống tạo bản ghi trùng.
- Đồng bộ pantry/meal planning theo hồ sơ với các thao tác cập nhật tồn kho nhất quán.

* * *

## 6\. Spec & Code File Impact

### 6.1. Tài liệu cần sửa

| File | Thay đổi |
| --- | --- |
| specs/General Spec.md | Viết lại product scope, actors, UC và kiến trúc |
| .specify/memory/constitution.md | Thiết lập nguyên tắc single-user |
| AGENTS.md | Đồng bộ quyết định owner và quy tắc AI |
| specs/007-core-auth/spec.md | Đánh dấu retired/superseded |
| specs/003-social-community/spec.md | Đánh dấu retired/superseded |
| specs/006-admin-management/spec.md | Loại quản lý tài khoản |
| Feature 020 draft | Chuyển ownership sang local profile |
| API contracts | Bỏ Bearer JWT và social endpoints |
| Test specifications | Thay các kịch bản auth/social |

**Quy tắc UC numbering:** Giữ mã UC cũ trong lịch sử và đánh dấu RETIRED. Không tái sử dụng ID cho chức năng mới.

Giữ ánh xạ UC-22, UC-23, UC-24 theo bản đặc tả hiện hành. UC onboarding cá nhân mới phải dùng ID chưa được cấp và có bảng đối chiếu phiên bản.

### 6.2\. Backend

Nhóm cần loại bỏ hoặc ngừng sử dụng:

- auth/controller/AuthController.java
- auth/service/AuthService.java
- auth/service/OtpService.java
- auth/service/TokenService.java
- auth/security/JwtAuthFilter.java
- auth/security/JwtProvider.java
- social/ và các API cộng đồng trong feed/.
- Chức năng quản trị người dùng trong admin/.

Nhóm phải refactor:

- SecurityConfig.java.
- User.java, UserRepository.java.
- Profile, Exercise, WorkoutPlan, Tracking, Nutrition và Stats controllers/services.
- Các repository đang lọc dữ liệu theo userId.
- Các tác vụ cleanup tài khoản và token.

ApiException và GlobalExceptionHandler đang được các chức năng khác sử dụng nên cần giữ và chuyển thành infrastructure dùng chung nếu cần.

Kiểm tra phụ thuộc trước khi loại bỏ StreakCalculator hoặc SeaweedStorageService, đặc biệt với thống kê cá nhân và media bài tập tự tạo.

### 6.3\. Web

Các điểm ảnh hưởng đã nhận diện:

- web/src/App.tsx
- web/src/context/AuthContext.tsx
- web/src/services/http.ts
- web/src/services/authApi.ts
- web/src/services/tokenStorage.ts
- web/src/components/AppShell.tsx
- web/src/pages/auth/
- web/src/pages/social/
- web/src/services/socialApi.ts
- web/src/services/feedApi.ts
- web/src/pages/admin/

Thay Protected Routes bằng điều hướng theo trạng thái onboarding.

Loại bỏ Bearer token injection, refresh interceptor, redirect login và social navigation.

### 6.4\. Deprecation Policy

1. Đánh dấu auth/social specs là retired.
2. Vô hiệu hóa endpoint cũ.
3. Với client cũ, cân nhắc trả 410 Gone kèm mã lỗi rõ ràng.
4. Loại bỏ code không còn phụ thuộc sau khi cập nhật caller.
5. Giữ dữ liệu lịch sử theo chính sách migration.
6. Xử lý xóa vật lý trong một thay đổi riêng có backup và phê duyệt.

* * *

## 7\. Acceptance Gates

| Gate | Điều kiện đạt |
| --- | --- |
| G1 — Fresh Install | Khởi tạo và onboarding thành công không cần account |
| G2 — Upgrade | Giữ workout, nutrition, metrics và custom exercises |
| G3 — Legacy Multi-User | Không tự động gộp hoặc làm mất dữ liệu |
| G4 — API Identity | Mọi domain API dùng một local profile do backend xác định |
| G5 — Auth Removal | Login, OTP, JWT và refresh token không còn hoạt động |
| G6 — Social Removal | Friends, leaderboard, challenge và community API bị vô hiệu hóa |
| G7 — UX | Không còn login redirect, logout hoặc social navigation |
| G8 — Local Security | API mặc định chỉ truy cập qua loopback |
| G9 — LAN Security | LAN opt-in phải có access gate và origin/host protection |
| G10 — BYOK | Secret được mã hóa, không lộ trong API hoặc log |
| G11 — Offline | LWW, UPSERT và idempotency vẫn hoạt động |
| G12 — AI | AI tùy chọn lỗi không làm hỏng các tính năng cốt lõi |
| G13 — Migration | Flyway chạy thành công, giữ migration lịch sử |
| G14 — Quality | Backend/web tests, security tests và builds thành công |
| G15 — Documentation | General Spec, constitution, UC và API contracts nhất quán |

Các module thay đổi phải đáp ứng yêu cầu coverage tối thiểu 80% theo quy định dự án.

* * *

## 8\. Work Sequence — Thứ tự thực hiện

1. **Scope baseline:** Cập nhật General Spec, constitution, AGENTS.md và danh sách UC.
2. **Feature retirement:** Đánh dấu feature 003/007 retired, điều chỉnh feature 006 và 020.
3. **Database compatibility:** Backup, kiểm kê FK, thiết kế migration và cơ chế nâng cấp legacy.
4. **Access boundary:** Thiết lập localhost mặc định và chính sách LAN opt-in.
5. **Local profile:** Triển khai single active profile cùng server-side profile resolution.
6. **Backend refactor:** Chuyển controllers/services khỏi Authentication principal.
7. **API retirement:** Vô hiệu hóa auth, social và multi-user admin endpoints.
8. **Web UX:** Xây dựng onboarding, routing, Settings và cập nhật HTTP client.
9. **Feature 020 alignment:** Điều chỉnh BYOK, pantry, meal planning và Intelligent PT theo local profile.
10. **Cleanup:** Loại bỏ code auth/social không còn phụ thuộc, giữ migration và dữ liệu tương thích.
11. **Verification:** Chạy migration tests, regression tests, security checks, build và kiểm tra offline sync.
12. **Mobile:** Áp dụng cùng kiến trúc và API contracts khi triển khai Flutter.

* * *

## 9\. Final Architecture Decision

**WorkoutSmartApp được xác lập là ứng dụng quản lý tập luyện và dinh dưỡng cá nhân, với một hồ sơ hoạt động trên mỗi bản cài đặt.**

Kiến trúc đích sử dụng Spring Boot REST API, PostgreSQL, React và Flutter theo lộ trình dự án.

Các quyết định bắt buộc gồm:

- **Identity:** Local personal profile, không có account authentication.
- **Ownership:** Hồ sơ nội bộ do backend xác định, bảo toàn ID và quan hệ dữ liệu.
- **Security:** Localhost mặc định, LAN cần lớp kiểm soát truy cập riêng.
- **Data:** Migration bổ sung, bảo toàn dữ liệu và lịch sử Flyway.
- **Social:** Loại bỏ khỏi sản phẩm và API runtime.
- **AI:** Tùy chọn, BYOK được bảo vệ và có cơ chế fallback.
- **UX:** Onboarding trực tiếp, không có màn hình đăng nhập.
- **Compatibility:** Giữ idempotency, offline sync và khả năng nâng cấp dữ liệu cũ.

**Trạng thái thực hiện:** Audit và quyết định kiến trúc ở mức tài liệu. Workspace chưa được sửa đổi.

# PROMPT BÀN GIAO WORKOUTSMARTAPP V2

**Ngày lập:** 2026-11-21 
**Workspace:** D:/Save/Others/WorkoutSmartApp 
**Nhật ký bắt buộc:** nhatky.md

## Vai trò và mục tiêu

Bạn là kỹ sư phần mềm senior kiêm kiến trúc sư sản phẩm của WorkoutSmartApp. Hãy tiếp tục việc thiết kế và triển khai WorkoutSmartApp V2 theo định hướng đã được chủ sở hữu đồng ý. Đọc nhatky.md trước tiên để biết tiến độ thực tế. Sau đó đọc AGENTS.md, specs/General Spec.md, .specify/memory/constitution.md, các feature specs và tài liệu trong docs/orchestration/. Đối chiếu với mã nguồn và Git status. Ghi lại việc đã làm, đang làm và tiếp theo vào nhật ký sau mỗi giai đoạn.

Mục tiêu V2 là **ứng dụng desktop cá nhân, local-first, hoạt động offline**, có đồng bộ OneDrive tùy chọn và trợ lý AI hỗ trợ lập lịch tập, theo dõi tập luyện, dinh dưỡng và thống kê. Người dùng mở ứng dụng trực tiếp, không cần tài khoản WorkoutSmartApp.

## Kiến trúc mục tiêu

| Thành phần | Công nghệ / nguyên tắc |
| --- | --- |
| Desktop | Tauri + React + TypeScript |
| Cơ sở dữ liệu | SQLite cục bộ |
| Đồng bộ | OneDrive, đồng bộ bản ghi thay đổi |
| AI | LLM Provider cấu hình bởi người dùng, hỗ trợ tool calling |
| RAG | SQLite FTS5, cân nhắc vector search khi có nhu cầu thực tế |
| Tính toán | Local deterministic business logic |
| Media bài tập | GIF/ảnh và hướng dẫn từ dữ liệu local |
| API key | Kho thông tin bảo mật của hệ điều hành |

Mỗi bản cài đặt có một hồ sơ cá nhân. Hoạt động lập lịch, tập, ghi dinh dưỡng và xem thống kê phải dùng được khi mất mạng. Đồng bộ qua OneDrive chỉ được kích hoạt khi người dùng cấu hình. Không sao chép tệp SQLite đang mở giữa các máy. Dữ liệu đồng bộ được mã hóa.

## Sáu khu vực chính

1. **Trang chủ:** lịch tập hôm nay, calo và macro, hoạt động gần nhất, hành động bắt đầu tập nhanh.
2. **Lịch tập:** lịch tuần mặc định và hàng đợi Campaign, soạn bài tập, sets, reps, thời gian nghỉ.
3. **Tập luyện:** thực hiện buổi tập hôm nay, hoàn thành hiệp, đếm giờ nghỉ, lưu lịch sử.
4. **Dinh dưỡng:** hồ sơ cơ thể, TDEE, macro, nhật ký ăn, thực đơn và tủ lạnh.
5. **Thống kê:** cân nặng, volume, mức hoàn thành, PR, streak cá nhân, dinh dưỡng.
6. **Trợ lý AI:** chat, tra cứu, tạo và sửa dữ liệu bằng công cụ có kiểm soát.

Hồ sơ, LLM Provider, đồng bộ và thiết lập chung nằm trong Cài đặt. Mục tiêu UX là bắt đầu buổi tập hôm nay trong tối đa hai lượt nhấn từ Trang chủ.

## Thiết kế lịch tập và Campaign

- Lịch tuần mặc định có bảy ngày và lặp vô hạn cho tới khi được thay đổi.
- Người dùng có thể chỉnh một ngày cụ thể hoặc sửa mẫu áp dụng cho những tuần tiếp theo.
- Campaign có snapshot lịch tuần riêng, thời lượng theo số tuần hoặc khoảng ngày, và thứ tự trong hàng đợi.
- Hệ thống tự chuyển Campaign khi hết hạn. Khi hàng đợi kết thúc thì dùng lại lịch tuần mặc định.
- Campaign có thể được soạn trước và sắp xếp lại. Lịch sử Campaign cũ phải được giữ nguyên.
- Việc sửa lịch mặc định không làm thay đổi Campaign đã soạn. Việc sửa lịch mẫu sau buổi tập không làm thay đổi lịch sử tập.
- Cần đặc tả rõ các trường hợp bắt đầu giữa tuần, chỉnh riêng một ngày, tạm dừng, kết thúc sớm, đổi thứ tự, múi giờ, restart và đồng bộ nhiều thiết bị.
- Đề xuất thứ tự ưu tiên cần được chốt bằng ADR và acceptance test: ngoại lệ ngày cụ thể, Campaign đang hiệu lực, lịch mặc định.

## Phân biệt Lịch tập và Tập luyện

Lịch tập là nơi xây dựng kế hoạch, thêm/xóa/đổi thứ tự bài, sets/reps/rest và nhờ AI thiết kế lịch. Người dùng chọn bài từ thư viện hoặc tạo bài cá nhân.

Tập luyện lấy nội dung ngày hiện tại làm session snapshot. Mỗi hiệp lưu reps, weight, duration khi phù hợp, rest time và RPE tùy chọn. Bấm Hoàn thành hiệp sẽ ghi dữ liệu ngay và khởi động đồng hồ nghỉ. Giá trị reps/weight/rest có thể điền sẵn từ buổi trước. Kết thúc buổi tạo lịch sử độc lập với mẫu kế hoạch.

Chỉ số bao gồm sets, reps, weight, duration, rest time, RPE 1–10, RIR nâng cao, training volume, estimated 1RM, PR và pain score. Giao diện mặc định chỉ yêu cầu dữ liệu tối thiểu. Các gợi ý tăng/giảm tải từ AI phải có lý do và được người dùng xác nhận.

## Hồ sơ, TDEE và dinh dưỡng

- Lưu lịch sử cân nặng, chiều cao, tuổi, hoạt động, mục tiêu và số đo cơ thể.
- BMR dùng công thức Mifflin-St Jeor. TDEE = BMR nhân hệ số vận động. Kết quả là ước tính và cần đủ dữ liệu đầu vào.
- Giữ các mức mục tiêu calo đã có: maintain, cut_light -300 kcal, cut_fast -500 kcal, bulk_light +300 kcal, bulk_fast +500 kcal; cho chỉnh mục tiêu qua safety policy phù hợp.
- Protein, fat và carbohydrate được phân bổ từ mục tiêu năng lượng. Bộ tính cục bộ kiểm tra quy đổi 4/4/9 kcal mỗi gram và nhất quán tổng năng lượng.
- Nhật ký ăn và thực đơn dự kiến có trạng thái Đã ăn và Đã lên kế hoạch riêng. Tạo thực đơn không tự ghi lượng đã ăn.
- Pantry lưu loại thực phẩm, số lượng, đơn vị, vị trí và hạn dùng. Dữ liệu nutrition phải có nguồn xác minh. Thiếu chuyển đổi đơn vị hoặc nutrition thì yêu cầu bổ sung.
- RAG chỉ truy xuất dữ liệu. Bộ tính deterministic chịu trách nhiệm calo và macro. AI gợi ý thực đơn và danh sách mua sắm dựa trên nguồn dữ liệu đã kiểm tra.

## Trợ lý AI có quyền thao tác được kiểm soát

- Cấu hình LLM Provider trong Cài đặt; cất API key trong credential store của hệ điều hành.
- AI đọc lịch sử tập, hồ sơ, TDEE, kho thực phẩm và thống kê khi cần, theo nguyên tắc dữ liệu tối thiểu.
- AI có thể đề xuất tạo lịch tuần, Campaign, sắp hàng đợi, thêm/thay bài, điều chỉnh cường độ, lập thực đơn và cập nhật pantry.
- Mọi thao tác ghi phải qua công cụ có schema/validation. Hiển thị bản xem trước và diff, chờ người dùng xác nhận trước khi lưu.
- Các thay đổi nhiều bản ghi cần transaction/idempotency. Có cơ chế hoàn tác khi phù hợp.
- Output LLM phải qua JSON Schema và policy validator xác định. Chống prompt injection từ dữ liệu người dùng/food/pantry. Không gửi secret vào prompt hoặc log.
- Không có provider, provider lỗi hoặc mất mạng thì chức năng cốt lõi vẫn hoạt động.

## Đồng bộ OneDrive

- SQLite là dữ liệu chính trên mỗi máy. Ghi dữ liệu và thay đổi cần đồng bộ trong transaction nhất quán.
- Mỗi bản ghi đồng bộ có ID ổn định, phiên bản, device ID, thời gian và schema version.
- Đồng bộ hỗ trợ offline queue, replay idempotent, chống trùng, retry, tombstone khi xóa, khôi phục sau crash và bản ghi đến sai thứ tự.
- Xung đột dùng Last-Write-Wins theo quy tắc xác định, có tie-breaker và kiểm thử clock skew.
- Không đồng bộ trực tiếp tệp SQLite đang mở. Thiết kế mã hóa dữ liệu, quản lý và khôi phục khóa.
- Cần đánh giá kỹ cơ chế đồng bộ qua thư mục OneDrive và Microsoft Graph trước khi chốt implementation.
- UI hiển thị Đã đồng bộ, Đang đồng bộ, Chờ kết nối và Đồng bộ ngay; nên có thông tin lỗi và thời gian đồng bộ gần nhất.

## UI/UX

Trang chủ ưu tiên buổi hôm nay, calo/macro và hành động tiếp theo. Lịch tập hỗ trợ thao tác trên lịch tuần, Campaign Queue và kéo thả bài. Tập luyện dùng màn hình tập trung, nút hoàn thành rõ ràng và đồng hồ nghỉ. Dinh dưỡng dùng thanh tiến độ, bữa ăn và pantry. AI hiển thị preview lịch tập/thực đơn ngay trong hội thoại. Chỉ tải dữ liệu cần cho màn hình hiện tại; thống kê tính từ dữ liệu cục bộ và cập nhật theo thay đổi.

## Lộ trình triển khai

1. Desktop Tauri, SQLite, hồ sơ và migration local.
2. Kho bài tập, lịch tuần mặc định, Campaign Queue.
3. Workout execution, RPE, rest timer, snapshot và lịch sử.
4. Hồ sơ cơ thể, TDEE, macro và food database.
5. Pantry, meal planning và SQLite FTS5/RAG.
6. LLM Provider, chat, tool calling, preview/confirm.
7. Đồng bộ OneDrive theo bản ghi, mã hóa và xử lý xung đột.
8. Thống kê, tối ưu UI/UX, kiểm thử và đóng gói desktop.

## Quy trình thực hiện bắt buộc

**Gate A — Audit và ADR.** Kiểm kê code/spec, Git diff và migrations. Lập conflict matrix giữa V2 và tài liệu cũ. Chốt edge cases Campaign, sync, migration và desktop architecture. Ghi ADR.

**Gate B — Specify.** Cập nhật General Spec V2, constitution và AGENTS.md theo quyết định của owner; cập nhật/đánh dấu retired các feature cũ. Viết yêu cầu tiếng Việt bằng EARS, acceptance criteria đo được và tình huống offline. Không tái sử dụng mã use case đã cấp.

**Gate C — Plan và tasks.** Thiết kế SQLite schema, state machines, migrations, hợp đồng AI tools, đồng bộ, UX flow, threat model và test matrix. Chuẩn bị tasks theo Speckit trước khi code.

**Gate D — Implement.** Làm theo tám vertical slices ở trên, ưu tiên tái sử dụng code/domain logic hợp lệ đã có. Mỗi slice có test và chỉ sửa file trong phạm vi.

**Gate E — Verify.** Chạy lint, typecheck, unit/integration/e2e, desktop build, migration và sync tests. Kiểm thử offline, timezone, session snapshot, done set + timer, TDEE/macro, planned/eaten, AI lỗi, prompt injection, xác nhận ghi, conflict/tombstone và bảo toàn dữ liệu cũ. Báo cáo lỗi và bằng chứng thực tế.

## Cảnh báo về repository hiện có

Thời điểm lập prompt, Git branch là feature/intelligent-pt-nutrition và working tree có thay đổi chưa commit. specs/General Spec.md v0.5 và constitution v3.0.0 vẫn dùng Spring Boot/PostgreSQL. AGENTS.md còn quy định stack cũ, JWT/social và trạng thái SPEC-only. docs/orchestration/scope-decision-personal-app.md đã chốt single-user nhưng vẫn nêu backend PostgreSQL. Đây là tài liệu lịch sử cần đối chiếu khi chuyển sang Tauri/SQLite.

Có thư mục ASP.NET và cache chưa theo dõi trong workspace. Không xóa, reset, clean, sửa hoặc stage các artifact ngoài phạm vi nếu chưa kiểm kê và chưa có yêu cầu. Tuyệt đối không đọc .env, .env.docker, *.secret, credentials/*. Không xóa hoặc sửa lịch sử Flyway migration. Thiết kế import/migration riêng nếu cần chuyển dữ liệu PostgreSQL sang SQLite.

## Cách phiên AI khác tiếp tục

1. Đọc nhatky.md và prompt này.
2. Chạy git status --short --branch; đọc code, spec và ADR tương ứng để xác minh trạng thái thật.
3. Tiếp tục gate chưa hoàn tất, không lặp lại việc đã có bằng chứng đạt.
4. Sau mỗi gate, cập nhật nhatky.md với ngày, quyết định, file sửa, lệnh test, kết quả, blocker và bước tiếp theo.
5. Không tuyên bố hoàn tất khi chưa có build/test và acceptance evidence. Không tự merge/finish/push/deploy khi chưa có yêu cầu phù hợp.

Điều kiện hoàn thành cuối cùng là đặc tả V2 nhất quán, ứng dụng desktop local-first hoạt động với sáu khu vực, dữ liệu lịch sử an toàn, AI/OneDrive tùy chọn hoạt động theo hợp đồng, và đầy đủ bằng chứng kiểm thử.

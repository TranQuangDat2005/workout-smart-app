# Feature 025 — Kho thực phẩm và kế hoạch bữa ăn

| Version | Status | Updated | Use case | Related |
| --- | --- | --- | --- | --- |
| 2.5.9 | **UX REVIEW — DEV SERVER** | 2026-12-12 | UC-31 | UC-30, Feature 024 |

## Mục tiêu và phạm vi

Daily View là trung tâm: lập plan theo **ngày**, ghi actual đã ăn, sửa/hoàn tác và xem Target, Planned, Eaten, Remaining, Over, Forecast. Tuần/tháng chỉ tổng hợp tiến độ và điều hướng vào từng ngày. MVP gồm Food Reference, Pantry tổng gram + movement ledger, DailyMealPlan, meal nhiều thành phần, ConsumptionEvent append-only, EatenRecord projection, Macro Target Engine, offline/a11y và AI suggestion tùy chọn tại Daily View. AI ưu tiên thực phẩm trong kho, được đề xuất mua thêm, luôn qua deterministic validation, preview và User confirm; khi AI không khả dụng, lập kế hoạch thủ công/deterministic vẫn hoạt động. Phase 2 gồm lot/FEFO, expiration, yield, recipe batch, leftovers và recommender nâng cao.

## Bất biến

1. Unique `(profile_id, local_date)` cho DailyMealPlan; planned không trừ kho.
2. User chủ động xác nhận `Completed`/`Skipped`; không suy ra từ gram. Một meal có thể có nhiều consumption event.
3. ConsumptionEvent (`Recorded`, `Corrected`, `Reversed`) và PantryMovement là append-only; EatenRecord là projection dựng lại được.
4. EatenComponent snapshot tên, actual grams, P/F/C/calories, food version, conversion, source và note; phân loại `matched|partial|replacement|additional|unplanned`.
5. Chỉ source `Pantry` trừ đúng actual grams; `External|Other` không trừ kho; tồn canonical không âm.
6. Mutation nhiều bảng phải nguyên tử gồm canonical record, projection cần thiết, movement, receipt và sync outbox.
7. Cùng idempotency key/hash trả receipt cũ; key cũ với hash khác trả `idempotency_conflict`.
8. Nutrition chỉ từ verified reference/conversion; thiếu dữ liệu trả `needs_input`.
9. Rust fixed-point là canonical; P/C/F hợp lệ và tổng 100%. Không hard-code tỷ lệ y tế mặc định.
10. LLM không tạo canonical nutrition, tự mutation hoặc tự confirm.
11. Food identity trong pantry, planned và eaten phải truy vết về FoodReference/version hoặc snapshot hợp lệ.
12. Mỗi actual component chỉ được tính một lần trong Eaten/Forecast, kể cả correction, replacement và retry.
13. Mutation pantry/consumption phải có durable receipt và canonical payload hash trước side effect.
14. Sửa FoodReference không thay đổi confirmed consumption snapshot.
15. UI chỉ báo mutation thành công sau authoritative commit.

## Requirements EARS

### DAILY

- **FR-025-DAILY-001** — KHI mở ngày, THÌ hệ thống PHẢI tải plan, meals, eaten projection, target và history.
- **FR-025-DAILY-002** — NẾU ngày chưa có plan, THÌ hệ thống PHẢI cho tạo đúng một DailyMealPlan theo local date.
- **FR-025-DAILY-003** — KHI sửa plan, THÌ hệ thống PHẢI kiểm tra expected revision.
- **FR-025-DAILY-004** — KHI lập nhiều ngày, THÌ hệ thống PHẢI tạo daily plans riêng và chỉ tính demand dự kiến, không trừ kho.
- **FR-025-DAILY-005** — KHI xem Week/Month, THÌ hệ thống PHẢI hiển thị DailySummary và mở được ngày thiếu plan.

### NUT

- **FR-025-NUT-001** — KHI tính nutrition, THÌ hệ thống PHẢI scale verified values per 100g theo gram bằng fixed-point rounding canonical.
- **FR-025-NUT-002** — KHI nhập đơn vị ngoài gram, THÌ hệ thống PHẢI dùng verified gram-per-unit đúng food version.
- **FR-025-NUT-003** — NẾU thiếu nutrition/conversion/allergen bắt buộc, THÌ hệ thống PHẢI trả `needs_input` và không commit.
- **FR-025-NUT-004** — KHI tạo plan, THÌ hệ thống PHẢI áp dụng allergy/dietary policy.
- **FR-025-NUT-005** — KHI dùng món hỗn hợp, THÌ hệ thống PHẢI tính từ components hợp lệ hoặc verified composite.
- **FR-025-NUT-006** — KHI reference đổi version, THÌ eaten snapshot đã confirm PHẢI giữ nguyên.
- **FR-025-NUT-007** — KHI tạo FoodReference với khẩu phần cơ sở khác 100g, THÌ hệ thống PHẢI validate khẩu phần >0, chuẩn hóa về 100g và giữ measurement gốc.
- **FR-025-NUT-008** — KHI thêm/sửa FoodReference, THÌ hệ thống PHẢI lưu tên, khẩu phần cơ sở, P/C/F/calories, provenance và verification status.
- **FR-025-NUT-009** — KHI sửa reference đã được sử dụng, THÌ hệ thống PHẢI tạo version mới và giữ snapshot cũ.
- **FR-025-NUT-010** — KHI mở Kho thông tin dinh dưỡng, THÌ hệ thống PHẢI cho tìm kiếm, thêm, sửa, xem và ngừng sử dụng FoodReference.

### PAN

- **FR-025-PAN-001** — KHI nhập/điều chỉnh kho, THÌ hệ thống PHẢI validate identity, quantity, gram và revision.
- **FR-025-PAN-002** — KHI tồn đổi, THÌ movement và total PHẢI cập nhật trong một transaction.
- **FR-025-PAN-003** — KHI confirm source `Pantry`, THÌ hệ thống PHẢI trừ đúng actual grams.
- **FR-025-PAN-004** — KHI source `External|Other`, THÌ hệ thống PHẢI lưu provenance nhưng không trừ kho.
- **FR-025-PAN-005** — NẾU không đủ tồn, THÌ hệ thống PHẢI trả `insufficient_stock` và rollback.
- **FR-025-PAN-006** — KHI retry, THÌ idempotency PHẢI ngăn event/movement trùng.
- **FR-025-PAN-007** — KHI ghi actual, THÌ User PHẢI chọn source `Pantry|External|Other` cho từng component và thấy tồn khả dụng.

### MEAL

- **FR-025-MEAL-001** — KHI tạo/sửa meal, THÌ hệ thống PHẢI lưu stable identity, components và revision.
- **FR-025-MEAL-002** — KHI chọn “Ghi đã ăn”, THÌ hệ thống PHẢI cho nhập actual quantity/source từng component trước confirm.
- **FR-025-MEAL-003** — KHI chọn “Ghi thêm”, THÌ hệ thống PHẢI thêm event và giữ event cũ.
- **FR-025-MEAL-004** — KHI chọn “Ghi món ngoài kế hoạch”, THÌ hệ thống PHẢI tạo unplanned record theo local date.
- **FR-025-MEAL-005** — KHI confirm, THÌ event, snapshot, pantry effect và projection PHẢI commit nguyên tử.
- **FR-025-MEAL-006** — KHI chọn Completed/Skipped, THÌ hệ thống PHẢI ghi explicit transition; không Skip nếu còn effective consumption chưa xử lý.
- **FR-025-MEAL-007** — KHI sửa/undo, THÌ hệ thống PHẢI tạo compensating event/movement, hoàn tác ảnh hưởng kho và recompute projection để macro đã ăn chỉ gồm consumption còn hiệu lực.
- **FR-025-MEAL-008** — KHI ghi món ngoài kế hoạch, THÌ hệ thống PHẢI lưu food identity, actual grams, snapshot, source, local date và note rồi tính vào Eaten.
- **FR-025-MEAL-009** — KHI User xóa một mục chưa ăn khỏi ngày, THÌ hệ thống PHẢI chuyển planned item sang `Skipped` bằng mutation có revision thay vì hard-delete; NẾU còn consumption hiệu lực, THÌ PHẢI từ chối cho tới khi User bỏ ghi nhận đã ăn.

### MAC, AN, AI, OFF

- **FR-025-MAC-001** — KHI tính target, THÌ hệ thống PHẢI dùng TDEE + adjustment đã confirm từ Feature 024.
- **FR-025-MAC-002** — KHI cấu hình P/C/F, THÌ hệ thống PHẢI validate tổng 100%.
- **FR-025-MAC-003** — KHI tính và cung cấp dữ liệu tổng hợp, THÌ hệ thống PHẢI giữ Target, Planned, Eaten, Remaining, Over, Forecast thành các trường riêng biệt; UI ĐƯỢC PHÉP chọn tập con phù hợp với ngữ cảnh nhưng KHÔNG ĐƯỢC gộp sai semantics.
- **FR-025-MAC-004** — KHI target đổi, THÌ hệ thống PHẢI tạo effective-dated TargetRevision.
- **FR-025-MAC-005** — KHI tính macro target, THÌ hệ thống PHẢI dùng tỷ lệ thuộc TargetRevision hợp lệ và không dùng tỷ lệ hard-code trong UI/adapter.
- **FR-025-MAC-006** — KHI actual partial/replacement/undo, THÌ Forecast PHẢI dùng effective eaten + planned demand còn hiệu lực, không đếm trùng.
- **FR-025-AN-001** — KHI tổng hợp Week/Month, THÌ hệ thống PHẢI cộng DailySummary theo local date.
- **FR-025-AN-002** — KHI tổng hợp, THÌ hệ thống PHẢI cộng Remaining và Over riêng, không net.
- **FR-025-AN-003** — KHI correction/backdate/target đổi, THÌ hệ thống PHẢI recompute summaries liên quan.
- **FR-025-AI-001** — KHI User yêu cầu AI gợi ý món, THÌ Daily View PHẢI hiển thị preview ưu tiên Pantry, nêu phần cần mua thêm và chỉ cập nhật plan sau confirm.
- **FR-025-AI-002** — NẾU AI không khả dụng, THÌ manual/deterministic planning PHẢI tiếp tục hoạt động.
- **FR-025-OFF-001** — TẠI Tauri runtime, KHI mutation, THÌ Rust PHẢI validate lại và SQLite commit trước UI success.
- **FR-025-OFF-002** — NẾU transaction/revision lỗi, THÌ hệ thống PHẢI giữ state cũ và trả typed error.
- **FR-025-OFF-003** — KHI offline, THÌ local planning/consumption PHẢI hoạt động với dữ liệu hiện có.
- **FR-025-OFF-004** — KHI migrate/sync replay, THÌ hệ thống PHẢI bảo toàn legacy data và không nhân đôi effect.
- **FR-025-OFF-005** — KHI dùng keyboard/screen reader/viewport nhỏ, THÌ UI PHẢI accessible và không overflow ngang.
- **FR-025-OFF-006** — KHI confirm mutation, THÌ hệ thống PHẢI lưu durable receipt gồm idempotency key, canonical payload hash và result trong authoritative transaction.
- **FR-025-OFF-007** — KHI retry sau crash/restart, THÌ hệ thống PHẢI trả receipt cũ nếu hash trùng và conflict nếu hash khác.
- **FR-025-OFF-008** — KHI cutover JSON sang relational, THÌ hệ thống PHẢI bảo toàn stable identity, snapshots, history, pantry quantities và V2 metadata, chỉ giữ một authoritative mutation path.
- **FR-025-OFF-009** — KHI upgrade, THÌ hệ thống PHẢI không kích hoạt lại V1 importer đã retired.

### UI

- **FR-025-UI-001** — KHI mở Dinh dưỡng, THÌ UI PHẢI có truy cập nhất quán tới “Kho thông tin dinh dưỡng”, “Kho thực phẩm” và “Thực đơn”.
- **FR-025-UI-002** — KHI mở Thực đơn, THÌ ngày PHẢI là đơn vị thao tác canonical; Tuần/Tháng chỉ là chế độ xem.
- **FR-025-UI-003** — KHI mở Thực đơn ngày, THÌ UI PHẢI hiển thị bốn thẻ Protein, Carb, Fat và Kcal; mỗi thẻ PHẢI trình bày lượng đã ăn trên mục tiêu đã xác nhận, đồng thời vẫn hiển thị trạng thái từng mục thực phẩm.
- **FR-025-UI-004** — KHI hiển thị biểu mẫu dinh dưỡng, THÌ UI PHẢI có nhãn nhìn thấy được, đơn vị rõ ràng và dùng thuật ngữ người dùng thay cho tên entity/kỹ thuật nội bộ.
- **FR-025-UI-005** — KHI mở Thực đơn ngày, THÌ UI PHẢI ưu tiên thứ tự ngày → tổng quan chính → vùng thêm/cài đặt → thực phẩm trong ngày; action của mỗi mục PHẢI nằm cạnh trạng thái và dùng nút icon gọn có accessible name.
- **FR-025-UI-006** — NẾU thiếu dữ liệu thực phẩm hoặc tồn kho để tiếp tục, THÌ UI PHẢI giải thích bước cần làm và cung cấp điều hướng trực tiếp tới màn hình liên quan.
- **FR-025-UI-007** — KHI lập thực đơn tự động, THÌ hệ thống CHỈ ĐƯỢC dùng khối lượng mỗi khẩu phần đã được User xác minh; NẾU thiếu khẩu phần xác minh, THÌ PHẢI trả `needs_input` thay vì tự suy ra khối lượng canonical.
- **FR-025-UI-008** — KHI xem Tuần/Tháng, THÌ UI PHẢI dùng cùng bốn thẻ Protein, Carb, Fat và Kcal như chế độ Ngày; giá trị đã ăn và mục tiêu PHẢI là tổng canonical của từng ngày trong khoảng, đồng thời danh sách vẫn cho phép mở từng ngày.
- **FR-025-UI-009** — KHI mutation hoàn tất, THÌ UI PHẢI thông báo thành công bằng live region; KHI điều hướng di động mở, THÌ focus PHẢI được giữ trong điều hướng, đóng bằng Escape và trả về nút đã mở.
- **FR-025-UI-010** — KHI điều hướng chính đã cung cấp lối vào Dữ liệu thực phẩm, Kho thực phẩm và Thực đơn, THÌ nội dung mỗi màn hình KHÔNG ĐƯỢC lặp lại thanh nút hướng dẫn ba bước; biểu mẫu PHẢI dùng bố cục phẳng, không hiển thị viền `fieldset` mặc định và chỉ dùng một lớp khung trực quan cho mỗi nhóm nội dung.
- **FR-025-UI-011** — NẾU màn hình Dữ liệu thực phẩm chưa cung cấp trình biên tập thành phần món ăn, THÌ UI KHÔNG ĐƯỢC hiển thị công tắc “Món hỗn hợp”; bản ghi mới PHẢI là thực phẩm đơn và khi sửa dữ liệu cũ PHẢI bảo toàn loại đã lưu.
- **FR-025-UI-012** — KHI User chọn file `.csv`, `.tsv` hoặc `.xlsx` tại Dữ liệu thực phẩm, THÌ hệ thống PHẢI tìm hàng tiêu đề `Tên Món, Gram/ml, Protein, Carb, Fat, Calo`, hỗ trợ số thập phân dấu phẩy/dấu chấm và tạo preview mà chưa mutation.
- **FR-025-UI-013** — KHI preview import có ô trống, số âm, tên trùng hoặc khối lượng cơ sở nhỏ hơn macro tương ứng, THÌ hệ thống PHẢI đánh dấu đúng dòng, không thay ô trống bằng 0 và không tự suy đoán khối lượng canonical.
- **FR-025-UI-014** — KHI User xác nhận import, THÌ hệ thống CHỈ ĐƯỢC ghi các dòng hợp lệ qua FoodReference trust boundary hiện tại, báo riêng số dòng thành công/thất bại và không nhập lại tên đã tồn tại.
- **FR-025-UI-015** — NẾU file vượt 2 MiB, không có hàng tiêu đề hợp lệ hoặc không có dòng hợp lệ, THÌ hệ thống PHẢI từ chối trước mutation bằng thông báo có thể sửa được.
- **FR-025-UI-016** — KHI mở Thực đơn, THÌ UI PHẢI áp dụng nhịp khoảng cách nhất quán theo hệ 8 px giữa thanh công cụ, tổng quan, danh sách thực phẩm và các vùng mở rộng; KHI viewport hẹp, THÌ khoảng cách PHẢI thu gọn nhưng vẫn phân biệt rõ các nhóm nội dung và không gây tràn ngang.
- **FR-025-UI-017** — KHI thanh công cụ Thực đơn hiển thị ô chọn ngày trong ngữ cảnh điều hướng ngày trước/ngày sau và chế độ Ngày/Tuần/Tháng, THÌ UI ĐƯỢC PHÉP ẩn nhãn “Ngày” khỏi phần nhìn thấy để giảm lặp; ô chọn ngày vẫn PHẢI có accessible name “Ngày”.
- **FR-025-UI-018** — KHI hiển thị bốn thẻ tiến độ ở Ngày/Tuần/Tháng, THÌ Protein/Carb/Fat PHẢI dùng gram đã ăn và gram mục tiêu từ canonical summary/TargetRevision, Kcal PHẢI dùng kcal đã ăn và kcal mục tiêu; Tuần/Tháng PHẢI cộng TargetRevision hiệu lực của từng ngày thay vì nhân một target đại diện; UI KHÔNG ĐƯỢC hiển thị chú thích lặp “Đã ăn / mục tiêu” hoặc hàng phụ “Đã lên kế hoạch/Dự báo/Vượt”.
- **FR-025-UI-019** — NẾU form Dữ liệu thực phẩm chưa cung cấp ngữ cảnh chính sách ăn uống hoàn chỉnh, THÌ UI KHÔNG ĐƯỢC hiển thị selector “Chế độ ăn”; FoodReference mới PHẢI dùng danh sách dietary tag rỗng và khi sửa bản ghi cũ PHẢI bảo toàn các tag đã lưu.
- **FR-025-UI-020** — NẾU form Dữ liệu thực phẩm không cần cấu hình khẩu phần cho luồng nhập thủ công cơ bản, THÌ UI KHÔNG ĐƯỢC hiển thị trường “Khối lượng mỗi khẩu phần”; FoodReference mới PHẢI dùng danh sách conversion rỗng và khi sửa bản ghi cũ PHẢI bảo toàn conversion hợp lệ đã lưu.
- **FR-025-UI-021** — KHI User thêm thực phẩm vào một ngày, THÌ UI PHẢI chỉ yêu cầu chọn FoodReference và khối lượng, KHÔNG ĐƯỢC yêu cầu nhập tên bữa; hệ thống PHẢI tự dùng tên FoodReference làm nhãn persistence tương thích và trình bày danh sách dưới dạng “Thực phẩm trong ngày”.
- **FR-025-UI-022** — KHI hiển thị một mục thực phẩm trong ngày, THÌ UI KHÔNG ĐƯỢC hiển thị disclosure “Tùy chọn khác” hoặc các nút “Ghi thêm/Đánh dấu đã dùng/Bỏ qua”; capability history/correction canonical PHẢI được giữ nguyên ở domain nhưng không lộ trong màn hình đơn giản này.
- **FR-025-UI-023** — KHI User ghi đã ăn hoặc cập nhật lượng cho một mục thực phẩm trong ngày, THÌ UI PHẢI tự dùng source `Pantry` và KHÔNG ĐƯỢC hiển thị selector “Nguồn”; trust boundary PHẢI từ chối nếu không tìm thấy hoặc không đủ tồn kho thay vì tự chuyển source.
- **FR-025-UI-024** — KHI render chế độ Ngày, THÌ disclosure “Thêm thực phẩm vào ngày” và “Cài đặt mục tiêu và công cụ nâng cao” PHẢI xuất hiện trước heading “Thực phẩm trong ngày”, không thay đổi trạng thái mở/đóng hay mutation behavior.
- **FR-025-UI-025** — KHI hiển thị một mục thực phẩm trong ngày, THÌ card PHẢI cho biết “Đã ăn” hoặc “Chưa ăn”, hiển thị `Tên thực phẩm (khối lượng)` và bốn chỉ số Protein/Carb/Fat/Kcal; trước khi ghi dùng lượng dự kiến, sau khi ghi/correction dùng lượng effective và scale từ nutrition snapshot của component.
- **FR-025-UI-026** — KHI User chọn action “Đánh dấu đã ăn” trên mục chưa ăn, THÌ hệ thống PHẢI tạo consumption hiệu lực và cộng nutrition vào bốn thẻ tổng quan; KHI User chọn “Hoàn tác đã ăn” trên toolbar, THÌ hệ thống PHẢI tạo reversal, hoàn kho Pantry, đổi về “Chưa ăn” và loại nutrition đó khỏi tổng quan.
- **FR-025-UI-027** — KHI hiển thị action của mục thực phẩm, THÌ UI PHẢI dùng icon-only button có tooltip/`aria-label` cho Đánh dấu đã ăn, Hoàn tác đã ăn, Sửa, Lưu, Xóa khỏi ngày và Đã mua bù; action PHẢI đúng với trạng thái hiện tại và vùng sửa PHẢI ẩn mặc định để card không tràn ngang.
- **FR-025-UI-028** — NẾU lượng dự kiến/thực tế của mục chưa ăn lớn hơn tồn Pantry hiện có, THÌ UI PHẢI hiển thị action “Đã mua bù” với đúng lượng thiếu; KHI User xác nhận action, THÌ hệ thống PHẢI tăng tồn qua pantry trust boundary trước khi cho ghi ăn, không tự bù âm thầm.
- **FR-025-UI-029** — KHI mục ở trạng thái “Chưa ăn”, THÌ toolbar PHẢI có icon “Xóa khỏi ngày” và yêu cầu xác nhận trước mutation; KHI xóa thành công, mục `Skipped` PHẢI biến mất khỏi danh sách hoạt động. KHI mục đang “Đã ăn”, THÌ action xóa KHÔNG ĐƯỢC hiển thị cho tới khi User bỏ ghi nhận đã ăn.
- **FR-025-UI-030** — KHI mở “Cài đặt mục tiêu và công cụ nâng cao”, THÌ UI KHÔNG ĐƯỢC hiển thị section hoặc form “Ghi món ngoài kế hoạch”; capability `unplanned` canonical PHẢI được giữ trong domain/history nhưng không lộ trên màn hình Thực đơn đơn giản.
- **FR-025-UI-031** — KHI mục ở trạng thái “Đã ăn”, THÌ toolbar PHẢI hiển thị action icon “Hoàn tác đã ăn” mà không yêu cầu mở vùng Sửa; KHI action thành công, THÌ UI PHẢI reload dữ liệu authoritative, hoàn kho và cho phép ghi hoặc xóa mục lại.
- **FR-025-UI-032** — KHI render trạng thái “Đã ăn/Chưa ăn” của card, THÌ UI PHẢI dùng consumption event còn hiệu lực làm nguồn trạng thái; NẾU event đã `Reversed` nhưng planned item còn state legacy `Completed`, THÌ card PHẢI hiển thị “Chưa ăn” nhất quán với action và macro projection.
- **FR-025-UI-033** — KHI mục đang “Đã ăn”, THÌ UI KHÔNG ĐƯỢC hiển thị action hoặc vùng “Sửa”; User PHẢI chọn “Hoàn tác đã ăn” trước, sau đó mới được sửa lượng dự kiến và ghi đã ăn lại.
- **FR-025-UI-034** — KHI danh sách FoodReference dùng để thêm thực phẩm vào ngày có nhiều mục, THÌ UI PHẢI cung cấp một searchable combobox duy nhất để vừa nhập tên vừa chọn gợi ý, lọc tức thời không phân biệt hoa/thường hoặc dấu tiếng Việt; UI KHÔNG ĐƯỢC trình bày ô tìm kiếm và `<select>` thành hai field tách rời. NẾU không có kết quả, THÌ PHẢI hiển thị trạng thái rỗng và không cho submit một food ID ngoài tập kết quả.
- **FR-025-UI-035** — KHI mở “Cài đặt mục tiêu và công cụ nâng cao”, THÌ UI PHẢI cung cấp section “Thông số bản thân” gồm tuổi, giới tính sinh học, chiều cao, cân nặng và mức vận động; KHI lưu hợp lệ, THÌ PHẢI persist qua profile trust boundary, refresh profile đang dùng và dùng thông số mới cho lần tính TDEE tiếp theo.

## Phép tính và acceptance

```text
calorieTarget = confirmedTDEE + confirmedAdjustment
macroGrams = calorieTarget × macroRatio / kcalPerGram
remaining = max(target - eaten, 0)
over = max(eaten - target, 0)
forecast = eaten + plannedRemaining
```

- 100g có 31g protein thì 200g phải là 62g theo verified reference.
- Ghi 100g Pantry rồi ghi thêm 50g tạo hai event, effective 150g, kho trừ 150g.
- Retry sau crash không trừ lần hai; External/Other không trừ kho.
- Undo/correction giữ history và tạo effect bù; planned edit không đổi eaten/pantry.
- Toggle một mục `Chưa dùng → Đã dùng → Chưa dùng` phải đưa Eaten macro/kcal và tồn Pantry về đúng giá trị ban đầu sau lượt hủy.
- Partial vẫn có thể Completed do User xác nhận; Remaining âm hiển thị 0 và Over dương.
- Target đổi giữa tháng dùng revision đúng ngày; DST/timezone/backdate giữ local-date metadata.
- Concurrent confirm/stock change phải conflict hoặc insufficient, không partial commit.
- Legacy thiếu metadata được bảo toàn và đánh dấu needs-input, không bịa dữ liệu.
- FoodReference nhập theo khẩu phần khác 100g được chuẩn hóa chính xác và giữ measurement gốc.
- Macro percentages tổng khác 100% bị từ chối; tỷ lệ hợp lệ tạo TargetRevision, không dùng hard-code.
- Retry cùng key/hash sau restart chỉ có một event/movement; cùng key khác hash conflict.
- Plan thiếu tồn hiển thị shortage theo ngày nhưng không trừ kho; AI preview nêu phần cần mua thêm.

## Nghiệm thu

Gate A phải xác minh authoritative writes, document/projection/outbox boundary, sync replay và highest migration. Gate B/C khóa requirement, schema, IPC và cutover. D0–D8 cần evidence; fresh/rerun/upgrade, Rust/IPC/React/sync/E2E, offline/a11y/responsive phải PASS; module mới coverage tối thiểu 80%.

Gate A→E nền tảng đã PASS theo `tasks.md` và `gate-e-report.md`. Đợt UX remediation 2.2.0 đang thực hiện; chưa build production, commit, push hoặc deploy.

- **FR-025-UI-036** — KHI người dùng mở Nhập từ CSV hoặc Excel tại Dữ liệu thực phẩm, hệ thống PHẢI cho tải tệp CSV mẫu UTF-8 có đúng tiêu đề importer và có dòng minh họa. UI PHẢI hướng dẫn thay số minh họa bằng dữ liệu người dùng đã kiểm tra.
- **FR-025-UI-037** — KHI file nhập thực phẩm có quá 10.000 dòng dữ liệu, THÌ hệ thống PHẢI báo người dùng tách file; file có từ 10.000 dòng dữ liệu trở xuống KHÔNG ĐƯỢC bị báo quá giới hạn.

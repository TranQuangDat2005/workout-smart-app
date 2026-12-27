# Chạy WorkoutSmart trên web

Dùng Node.js 26 và PostgreSQL 17. Tạo database riêng cho ứng dụng với tài khoản có quyền tạo bảng trong schema trống. Cấp `DATABASE_URL` qua môi trường của tiến trình Node. Thay các giá trị mẫu và mã hóa URL cho ký tự đặc biệt. Với dịch vụ từ xa, dùng chuỗi kết nối TLS của nhà cung cấp. Giữ thông tin kết nối ngoài Git và các biến VITE_.

Từ thư mục dự án, chạy

```powershell
$env:DATABASE_URL = 'postgresql://USER:PASSWORD@localhost:5432/workoutsmart'
npm.cmd ci --prefix backend/web
cd web
npm.cmd ci
npm.cmd run build
npm.cmd start
```

Mở http://127.0.0.1:8080 trên máy chủ để dùng thử. Chọn **Tạo tài khoản**, nhập email, mật khẩu và thiết lập hồ sơ. Đăng nhập cùng tài khoản từ thiết bị khác để tải dữ liệu đã lưu. Nếu có xung đột phiên bản, tải lại trang trước khi nhập lại thay đổi.

## Nhập dữ liệu web từ SQLite một lần

1. Dừng máy chủ cũ và sao lưu toàn bộ thư mục `.workoutsmart-web` của tài khoản chạy dịch vụ, kể cả WAL nếu có. Giữ bản gốc để khôi phục. Chỉ dùng database web, không dùng SQLite của desktop.
2. Cài phụ thuộc backend như trên. Đặt DATABASE_URL trỏ đến PostgreSQL trống, dừng mọi tiến trình ghi và chạy từ gốc dự án với đường dẫn bản sao.

```powershell
node backend/web/import-sqlite.mjs 'D:\Backup\accounts.sqlite'
```

3. Kiểm tra số tài khoản, đăng nhập và đối chiếu hồ sơ, lịch tập trước khi mở dịch vụ. Công cụ đọc SQLite ở chế độ chỉ đọc, giữ ID, mật khẩu đã băm, phiên còn hạn, phiên bản dữ liệu và hạn mức AI. Nếu đích đã có tài khoản, công cụ từ chối nhập. Lỗi khi sao chép sẽ hoàn tác toàn bộ hàng đã nhập. Không có bước tự động nhập lúc khởi động.
4. Nếu cần quay lại trước khi nhận dữ liệu mới, dừng phiên bản mới rồi chạy lại bản cũ với database SQLite gốc. Sau khi nhận dữ liệu mới phải đối soát các thay đổi trên PostgreSQL trước khi quay lại.

## Kiểm thử

Đặt TEST_DATABASE_URL trỏ đến database thử nghiệm riêng, cho phép tạo schema và kết nối trực tiếp. Mỗi lần chạy tạo schema ngẫu nhiên và dọn sau khi chạy. Từ web, chạy `npm run build` rồi `npm run test:accounts`. Các lệnh E2E cũng dùng TEST_DATABASE_URL.

## Phục vụ nhiều thiết bị

Dùng một tiến trình Node kết nối đến PostgreSQL. Đặt reverse proxy HTTPS trước địa chỉ loopback của ứng dụng. Chuyển tiếp toàn bộ đường dẫn, kể cả `/api/account/`, về cùng tiến trình. Người dùng truy cập cùng URL HTTPS từ máy tính và điện thoại. Cấu hình tiến trình trước khi chạy:

```powershell
$env:WORKOUTSMART_HTTPS = '1'
$env:PORT = '8080'
$env:WORKOUTSMART_TRUST_PROXY = '1'
npm.cmd start
```

Reverse proxy phải ghi địa chỉ khách hàng vào `X-Forwarded-For`, và tiến trình Node chỉ được nhận kết nối từ proxy. Khi đặt `WORKOUTSMART_TRUST_PROXY=1`, giới hạn 24 lượt đăng nhập/đăng ký mỗi phút được đếm theo địa chỉ khách hàng (mục cuối của tiêu đề). Không đặt biến này khi trình duyệt nối thẳng Node, vì kẻ tấn công có thể giả địa chỉ để né giới hạn.

Sao lưu PostgreSQL bằng pg_dump hoặc dịch vụ sao lưu của nhà cung cấp. Cookie phiên hết hạn sau bảy ngày. Mật khẩu được băm bằng scrypt (N=2^17, r=8, p=1); tài khoản tạo bởi phiên bản 2.5.3 vẫn đăng nhập được và được băm lại ở lần đăng nhập thành công tiếp theo. Ứng dụng cần kết nối máy chủ để mở và lưu dữ liệu. Mỗi tài khoản mới bắt đầu với hồ sơ trống. Các tích hợp cần Tauri như kho khóa của hệ điều hành vẫn dùng trên desktop.

## Vị trí frontend và backend

- `web/src` chứa React. Lệnh `npm.cmd run build` trong `web` xuất tài nguyên tĩnh sang `web/dist`.
- `backend/web` chứa API tài khoản và lưu trữ PostgreSQL. Từ thư mục gốc, chạy `node backend/web/start.mjs --api-only` để phục vụ API độc lập. Reverse proxy phục vụ `web/dist` và chuyển `/api/account/` tới tiến trình Node trên cùng origin.
- Khi chạy thử, `npm.cmd start` trong `web` gọi backend Node và phục vụ frontend đã build cùng origin.
- Sau khi build, `npm.cmd run test:e2e:production` chạy toàn bộ kịch bản Chromium trên server Node thật, kèm tiêu đề bảo mật. Khi reverse proxy tự phục vụ `web/dist` ở chế độ API-only, hãy đặt cùng Content-Security-Policy và Strict-Transport-Security ở proxy.
- `backend/src` và các migration Flyway thuộc Spring Boot V1. `web/src-tauri` chứa runtime desktop.
- `backend/web/postgres` chứa migration PostgreSQL của API web, được áp dụng theo thứ tự version khi khởi động. Chỉ thêm file mới; không sửa file đã phát hành.

## Bật nhà cung cấp AI cho Trợ lý web

Tạo khóa riêng cho WorkoutSmart ở các dịch vụ muốn bật. Cấp khóa qua kho bí mật và ánh xạ vào biến môi trường của tiến trình Node. Có thể bật nhiều dịch vụ cùng lúc. Khởi động lại backend sau khi đổi khóa và thu hồi khóa cũ. [OWASP Secrets Management](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html)

| Nhà cung cấp | Biến môi trường | Model mặc định |
| --- | --- | --- |
| [Groq](https://console.groq.com/keys) | `GROQ_API_KEY` | `openai/gpt-oss-20b` |
| [OpenAI](https://platform.openai.com/api-keys) | `OPENAI_API_KEY` | `gpt-5-mini` |
| [Google Gemini](https://aistudio.google.com/apikey) | `GEMINI_API_KEY` | `gemini-3.1-flash-lite` |
| [OpenRouter](https://openrouter.ai/keys) | `OPENROUTER_API_KEY` | `openai/gpt-oss-20b` |

Người dùng tải lại trang và mở **Cài đặt → Nhà cung cấp AI** để xem trạng thái. **Đã cấp khóa** nghĩa là backend đã nhận biến cấu hình. Để thử kết nối, chọn **Mở Trợ lý AI**, đổi **Chế độ trả lời** từ ngoại tuyến sang dịch vụ đã cấu hình và gửi một câu hỏi.

Người dùng cũng có thể tự nhập khóa API của riêng mình trong **Cài đặt → Nhà cung cấp AI**. Khóa đó được lưu trong `localStorage` của trình duyệt theo đúng tài khoản, gửi kèm mỗi câu hỏi và được ưu tiên trước khóa của máy chủ; backend không lưu nó. Khóa không đồng bộ sang thiết bị khác. Vì khóa đi qua mạng cùng mỗi yêu cầu, chỉ dùng bản web qua HTTPS ngoài máy chủ cục bộ.

Backend chỉ gửi câu hỏi hiện tại và chỉ dẫn hệ thống đến dịch vụ đã chọn. Với OpenRouter, ứng dụng yêu cầu định tuyến tới dịch vụ không thu thập dữ liệu theo bộ lọc của OpenRouter. Backend kiểm tra phiên và giữ mọi khóa ngoài PostgreSQL, log, phản hồi và dữ liệu tài khoản. Hạn mức dùng chung cho tất cả dịch vụ là 20 lượt mỗi tài khoản và 200 lượt mỗi ngày UTC cho một database, kể cả lượt đã gọi provider nhưng bị lỗi. Một tiến trình cho phép 3 yêu cầu đồng thời, mỗi câu hỏi tối đa 4.000 ký tự, yêu cầu sinh tối đa 512 token theo cấu hình của từng API và thời hạn 15 giây. [Groq](https://console.groq.com/docs/your-data) · [OpenAI](https://developers.openai.com/api/docs/guides/your-data) · [Google Gemini](https://aistudio.google.com/docs/pricing) · [OpenRouter](https://openrouter.ai/docs/guides/routing/provider-selection#requiring-providers-to-comply-with-data-policies)

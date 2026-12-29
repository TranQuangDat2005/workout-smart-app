# WorkoutSmart trên laptop Ubuntu hoặc VPS

Bản này dành cho Linux x86_64 có systemd. GitHub Actions build image Linux amd64 nên laptop chỉ cần chạy Docker. Cùng cấu hình hoạt động trên VPS. Máy cần bật và có mạng khi sử dụng. Thử truy cập sau khi đóng nắp và sau một lần khởi động lại. Cấu hình máy không ngủ khi cắm điện, giữ thông gió và theo dõi dung lượng ổ đĩa.

Khi chạy dịch vụ cho nhiều thành viên, đọc [hướng dẫn SaaS và quản trị](saas-admin.md) để đặt khóa chủ và tạo tài khoản quản trị.

## 1. Chuẩn bị máy chủ

Cài [Docker Engine và Compose plugin trên Ubuntu](https://docs.docker.com/engine/install/ubuntu/), Git, OpenSSL và util-linux. Dùng Docker Engine 28 trở lên và Compose hỗ trợ --wait. Dùng thư mục /opt/workoutsmart do root quản lý vì các timer chạy bằng root. Các lệnh sau chạy trong shell quản trị trên laptop. Chỉ dùng mã đã xem xét. Với repo riêng, dùng deploy key chỉ đọc hoặc sao chép mã qua máy tin cậy.

```bash
sudo -i
uname -m
docker compose version
systemctl enable --now docker
git clone --branch feature/intelligent-pt-nutrition https://github.com/TranQuangDat2005/workout-smart-app.git /opt/workoutsmart
cd /opt/workoutsmart
umask 077
test -e .env || sed -e "s/^ADMIN_PASSWORD=.*/ADMIN_PASSWORD=$(openssl rand -hex 32)/" \
  -e "s/^POSTGRES_PASSWORD=.*/POSTGRES_PASSWORD=$(openssl rand -hex 32)/" deploy/host.env.example > .env
chmod 600 .env
docker compose config -q
```

Nếu có gói workoutsmart-host.tar.gz, thay dòng git clone bằng `mkdir -p /opt/workoutsmart && tar -xzf /duong-dan/workoutsmart-host.tar.gz -C /opt/workoutsmart`. Gói này chỉ dùng với image GHCR sau khi publish, không chứa mã nguồn để build cục bộ.

Clone sau khi nhánh đã chứa các file triển khai. Lần đầu chỉ tạo .env khi chưa có. Hai mật khẩu được dùng khi khởi tạo volume PostgreSQL mới. Không thay chúng bằng cách tạo lại .env khi đã có dữ liệu. Giữ bản sao bí mật an toàn. Không dùng .env.docker cũ.

Nếu muốn thử ngay với mã tại chỗ, chạy `docker compose up -d --build --wait` rồi `curl -fsS http://127.0.0.1:8080/`. Máy yếu có thể bỏ qua build và dùng image từ bước 2. Chỉ cổng HTTP loopback được ánh xạ. Không chuyển tiếp cổng 5432, 8080 hay SSH trên router. Dùng HTTPS qua tên miền để đăng nhập. Với SQLite cũ, đọc [hướng dẫn nhập](web-multi-user.md) trước khi tạo tài khoản mới.

## 2. Phát hành qua GitHub

Trong Settings → Secrets and variables → Actions → Variables của repository, đặt các **Repository variables** sau trước khi push.

| Tên | Giá trị |
| --- | --- |
| SELF_HOST_ENABLED | true |
| SELF_HOST_BRANCH | feature/intelligent-pt-nutrition hoặc main, mặc định main |
| VERCEL_ENABLED | false nếu chỉ dùng laptop |

Tạo environment `self-host` giới hạn đúng nhánh phát hành, bảo vệ nhánh và bật người duyệt nếu cần. File workflow vẫn tên `.github/workflows/vercel.yml` để dùng chung các kiểm thử cũ. Push lên nhánh đã chọn chạy Jest, build, kiểm thử PostgreSQL, build Docker và chạy thử stack mới trên runner. Job publish chỉ đẩy image mang SHA và tag production sau khi kiểm tra thành công. Pull request chỉ chạy CI. Kiểm tra quyền ghi GitHub Packages của workflow và quyền truy cập package nếu tên đã tồn tại. Không cần lưu khóa SSH, token Tunnel hoặc mật khẩu database trên GitHub.

Trên laptop, nếu package GHCR riêng tư, chạy `docker login ghcr.io -u TEN_GITHUB` bằng root và nhập [token chỉ có read:packages](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry) tại lời nhắc. Giữ cấu hình Docker của root riêng tư. Sau khi job publish xanh, chạy trong /opt/workoutsmart

```bash
bash deploy/update.sh
docker compose ps
curl -i http://127.0.0.1:8080/api/account/state
```

Mong đợi 401 kèm JSON khi chưa có cookie. Nếu dùng fork, sửa RELEASE_IMAGE trong .env theo tên repo viết thường. Không đặt APP_IMAGE trong .env. Script chọn image bằng RELEASE_IMAGE.

## 3. Tên miền công khai qua Cloudflare Tunnel

Dùng tên miền đã quản lý DNS trên Cloudflare. [Tạo tunnel do Cloudflare quản lý](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/get-started/create-remote-tunnel/), chọn Docker, sao chép riêng giá trị token vào .env trên laptop. Compose chạy connector thay cho lệnh docker run. Đặt hai dòng sau, thay token mẫu.

```dotenv
COMPOSE_PROFILES=public
TUNNEL_TOKEN=THAY_BANG_TOKEN_THAT
```

Thêm Published application route, ví dụ `fit.example.com`, loại HTTP, URL `app:8080`. Đây là tên dịch vụ trong mạng Docker. Bật chuyển hướng HTTPS tại Cloudflare và bỏ qua cache cho /api/* nếu dùng quy tắc cache tùy chỉnh. Tunnel tạo kết nối ra ngoài nên dùng được sau CGNAT. Không cần IP tĩnh hoặc mở cổng router.

**Lưu ý về quyền truy cập** Ứng dụng cho phép khách tự đăng ký. Nếu chỉ dùng cá nhân, cấu hình Cloudflare Access giới hạn email trước khi công khai. Trong chế độ SaaS, các tài khoản được dùng dịch vụ AI mặc định theo hạn mức. Tắt dịch vụ hoặc đặt hạn mức tổng bằng 0 để dừng cấp lượt. Token Tunnel chỉ lưu trong .env. Không chia sẻ kết quả docker compose config có chứa bí mật.

```bash
bash deploy/update.sh
docker compose logs --tail 30 tunnel
curl -i https://fit.example.com/api/account/state
```

Thay bằng tên miền thật. Khi không bật Access, kiểm tra 401 JSON, đăng nhập bằng điện thoại qua 4G và tải lại hồ sơ. Nếu chỉ chạy bản build tại chỗ, thay lệnh update bằng `docker compose up -d --no-build --wait`. Muốn ngừng công khai, gỡ route trong Cloudflare rồi chạy `docker compose --profile public stop tunnel` và xóa giá trị COMPOSE_PROFILES trong .env.

## 4. Bật cập nhật và sao lưu

```bash
install -m 644 deploy/workoutsmart*.service deploy/workoutsmart*.timer /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now workoutsmart@update.timer workoutsmart-backup.timer
systemctl list-timers 'workoutsmart*'
journalctl -u workoutsmart@update.service -n 40
```

Máy tự kéo image mỗi 5 phút. Thay đổi Compose, script, timer hoặc cấu hình máy chủ cần được xem xét và đồng bộ riêng. Khi đổi image, script sao lưu PostgreSQL và giữ image trước bằng tag workoutsmart:rollback. Nếu kiểm tra sức khỏe thất bại, script thử chạy lại image đó. Lần cài đầu chưa có bản để quay lại. Có thể gián đoạn ngắn khi thay container. Kiểm tra sức khỏe nội bộ không kiểm tra DNS hay kết nối Cloudflare.

Timer sao lưu lúc 03:30 giờ máy chủ. Các bản dump trong .host/backups chứa dữ liệu riêng tư. Sao chép có mã hóa sang thiết bị khác, kiểm tra phục hồi và đặt lịch dọn bản cũ theo dung lượng. Không chạy docker compose down -v trên máy thật vì sẽ mất volume. Không tự động hạ schema. Khi migration không tương thích, dừng cập nhật và khôi phục vào database riêng để đối soát trước khi chuyển lại.

```bash
# Tạm dừng cập nhật và chạy lại image trước nếu có
systemctl disable --now workoutsmart@update.timer
APP_IMAGE=workoutsmart:rollback docker compose up -d --no-build --wait
# Thử phục hồi một bản dump vào database mới, thay TEN_FILE
docker compose exec -T db createdb -U postgres -O workout restore_check
docker compose exec -T db pg_restore -U postgres -d restore_check --exit-on-error < .host/backups/TEN_FILE.dump
```

Khi đã phát hành bản sửa, chạy lại bash deploy/update.sh và bật lại timer. Theo dõi docker system df và dung lượng ổ đĩa. Cập nhật định kỳ Docker, PostgreSQL cùng phiên bản major và cloudflared trong thời gian bảo trì.

Nếu lần đổi image thất bại, script ghi ID lỗi ở .host/failed để tránh lặp lại cùng bản lỗi. Muốn thử lại sau khi khắc phục cấu hình, chạy `mv .host/failed .host/failed.old` nếu tệp tồn tại.

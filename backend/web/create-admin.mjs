import { randomBytes } from "node:crypto";
import { provisionAdmin } from "./accounts.mjs";

const email = process.argv[2];
if (!email || !process.stdout.isTTY)
  throw Error("Chạy trong terminal riêng: node create-admin.mjs EMAIL");
const password = randomBytes(24).toString("base64url");
await provisionAdmin(process.env.DATABASE_URL, email, password);
console.log(
  "Đã tạo quản trị viên",
  email,
  "\nMật khẩu, lưu ngay vào trình quản lý mật khẩu:",
  password,
);

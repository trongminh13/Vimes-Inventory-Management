# Vimes Inventory

Bài test cho vị trí Backend/Fullstack tại VIMES. Viết ứng dụng quản lý phiếu nhập kho theo mẫu số 01-VT, dùng Node.js + Express + PostgreSQL phía server và React ở client.

Stack: TypeScript, Express 5, pg (libpq trong Docker), React 19, React Query, Zod, Argon2, JWT.

## Chạy nhanh bằng Docker

```bash
docker compose up --build
```

Mở http://localhost:8080 — tài khoản mặc định `admin / Vimes@Kho2026`.

Swagger UI: http://localhost:8080/docs

## Chạy local (không Docker)

Cần PostgreSQL đang chạy, tạo database trước rồi copy env:

```bash
cp .env.example .env
# Sửa DATABASE_URL, JWT_SECRET trong .env cho phù hợp
npm install
npm run dev -w @vimes/api   # port 3000
npm run dev -w @vimes/web   # port 5173
```

Lần đầu cần tạo tài khoản admin:

```bash
ADMIN_USERNAME=admin ADMIN_PASSWORD=... ADMIN_DISPLAY_NAME=Admin npm run bootstrap-admin -w @vimes/api
```

## Kiểm tra

```bash
npm run typecheck
npm test
npm run format:check
```

Integration test cần database riêng (không dùng database chính), truyền `DATABASE_URL` trỏ vào db có hậu tố `_test`:

```bash
DATABASE_URL=postgres://...@localhost:5432/vimes_test npm run test:integration -w @vimes/api
```

## Cấu trúc

```
apps/
  api/      Express API, migration, domain logic
  web/      React SPA
apps/api/sql/
  001_schema.sql    Schema chính (products, receipts, inventory...)
  002_security.sql  Users, sessions, audit_logs
```

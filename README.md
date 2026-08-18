# VIMES Inventory

Ứng dụng quản lý phiếu nhập kho sử dụng React, TypeScript, Express và PostgreSQL (`pg-native`/`libpq` trong Docker).

## Chạy ứng dụng

```bash
docker compose up --build
```

Mở http://localhost:8080

## Đăng nhập

- Tên đăng nhập: `admin`
- Mật khẩu: `Vimes@Kho2026`

## Chức năng

- Tạo, sửa và xóa phiếu nhập nháp.
- Hoàn tất hoặc hủy phiếu và tự động cập nhật tồn kho.
- Quản lý kho, sản phẩm, đơn vị tính và lịch sử biến động.
- Đăng nhập và phân quyền người dùng.

## Kiểm tra

```bash
npm install
npm run typecheck
npm test
npm run build
```

Swagger: http://localhost:8080/docs

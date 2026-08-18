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

Unit test bao gồm validation, tính thành tiền/tổng tiền, đọc số tiền và payload danh mục.
Integration test kiểm tra xác thực, CSRF, transaction tạo phiếu và cập nhật tồn kho.

Integration test chỉ chạy trên database có tên kết thúc bằng `_test`:

```bash
DATABASE_URL=postgres://vimes:vimes@localhost:5432/vimes_test npm run test:integration -w @vimes/api
```

Swagger: http://localhost:8080/docs

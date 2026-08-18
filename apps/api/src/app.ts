import crypto from 'node:crypto';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { pinoHttp } from 'pino-http';
import swaggerUi from 'swagger-ui-express';
import { ZodError } from 'zod';
import { pool, rows } from './db.js';
import { AppError } from './errors.js';
import { createReceipt, deleteReceipt, getReceipt, transition, updateReceipt } from './receipts.js';
import { allow, csrf, login, loginLimit, logout, refresh, requireAuth } from './auth.js';
import { catalogRouter } from './catalog.js';
const origins = (process.env.CORS_ORIGINS ?? 'http://localhost:5173,http://localhost:8080').split(
  ','
);
export const app = express();
app.use(
  helmet({ contentSecurityPolicy: false }),
  cors({
    origin: (o, cb) =>
      !o || origins.includes(o)
        ? cb(null, true)
        : cb(new AppError(403, 'ORIGIN_DENIED', 'Origin không được phép')),
    credentials: true,
  }),
  cookieParser(),
  express.json({ limit: '1mb' }),
  pinoHttp({
    redact: ['req.headers.cookie', 'req.body.password', 'res.headers["set-cookie"]'],
    genReqId: (req: any) => String(req.headers['x-request-id'] ?? crypto.randomUUID()),
  })
);
const api = express.Router();
const asyncRoute = (fn: any) => (req: any, res: any, next: any) =>
  Promise.resolve(fn(req, res, next)).catch(next);
api.post('/auth/login', loginLimit, asyncRoute(login));
api.post('/auth/refresh', csrf, asyncRoute(refresh));
api.use(requireAuth);
api.get('/auth/me', (req, res) => res.json({ data: { user: req.actor } }));
api.use(csrf);
api.post('/auth/logout', asyncRoute(logout));
api.get(
  '/receipts',
  asyncRoute(async (req: any, res: any) => {
    const page = Math.max(1, Number(req.query.page) || 1),
      limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20)),
      search = String(req.query.search ?? ''),
      status = String(req.query.status ?? '');
    const where = `r.deleted_at IS NULL AND ($1='' OR r.status::text=$1) AND ($2='' OR r.receipt_no ILIKE '%'||$2||'%' OR coalesce(r.deliverer_name,'') ILIKE '%'||$2||'%')`;
    const data = await rows(
      `SELECT r.id,r.receipt_no,r.receipt_date,r.status,r.total_amount,r.deliverer_name,w.name warehouse_name,r.created_at FROM receipts r JOIN warehouses w ON w.id=r.warehouse_id WHERE ${where} ORDER BY r.created_at DESC LIMIT $3 OFFSET $4`,
      [status, search, limit, (page - 1) * limit]
    );
    const count = Number(
      (
        await rows<{ count: string }>(`SELECT count(*) FROM receipts r WHERE ${where}`, [
          status,
          search,
        ])
      )[0]?.count ?? 0
    );
    res.json({ data, meta: { page, limit, total: count } });
  })
);
api.post(
  '/receipts',
  allow('WAREHOUSE_STAFF'),
  asyncRoute(async (req: any, res: any) =>
    res.status(201).json({ data: await createReceipt(req.body, req.actor?.id, req.id) })
  )
);
api.get(
  '/receipts/:id',
  asyncRoute(async (req: any, res: any) => res.json({ data: await getReceipt(req.params.id) }))
);
api.put(
  '/receipts/:id',
  allow('WAREHOUSE_STAFF'),
  asyncRoute(async (req: any, res: any) =>
    res.json({ data: await updateReceipt(req.params.id, req.body, req.actor?.id, req.id) })
  )
);
api.delete(
  '/receipts/:id',
  allow('WAREHOUSE_STAFF'),
  asyncRoute(async (req: any, res: any) => {
    await deleteReceipt(req.params.id, req.actor?.id, req.id);
    res.status(204).end();
  })
);
api.post(
  '/receipts/:id/complete',
  allow('MANAGER'),
  asyncRoute(async (req: any, res: any) =>
    res.json({ data: await transition(req.params.id, 'complete', req.actor?.id, req.id) })
  )
);
api.post(
  '/receipts/:id/cancel',
  allow('MANAGER'),
  asyncRoute(async (req: any, res: any) =>
    res.json({ data: await transition(req.params.id, 'cancel', req.actor?.id, req.id) })
  )
);
api.use(catalogRouter);
api.get(
  '/inventory',
  asyncRoute(async (req: any, res: any) =>
    res.json({
      data: await rows(
        `SELECT b.*,w.code warehouse_code,w.name warehouse_name,p.sku,p.name product_name,u.name unit_name FROM inventory_balances b JOIN warehouses w ON w.id=b.warehouse_id JOIN products p ON p.id=b.product_id JOIN units u ON u.id=p.unit_id WHERE ($1::uuid IS NULL OR b.warehouse_id=$1) ORDER BY w.name,p.name`,
        [req.query.warehouseId || null]
      ),
    })
  )
);
api.get(
  '/inventory/movements',
  asyncRoute(async (_req: any, res: any) =>
    res.json({
      data: await rows(
        `SELECT m.*,r.receipt_no,p.sku,p.name product_name,w.name warehouse_name FROM inventory_movements m JOIN receipts r ON r.id=m.receipt_id JOIN products p ON p.id=m.product_id JOIN warehouses w ON w.id=m.warehouse_id ORDER BY m.created_at DESC LIMIT 200`
      ),
    })
  )
);
const openapi = {
  openapi: '3.0.3',
  info: {
    title: 'VIMES Inventory API',
    version: '1.0.0',
    description: 'API quản lý phiếu nhập và tồn kho',
  },
  servers: [{ url: '/api/v1' }],
  paths: {
    '/receipts': {
      get: { summary: 'Danh sách phiếu nhập', responses: { '200': { description: 'Thành công' } } },
      post: {
        summary: 'Tạo phiếu nháp',
        responses: {
          '201': { description: 'Đã tạo' },
          '422': { description: 'Dữ liệu không hợp lệ' },
        },
      },
    },
    '/receipts/{id}': {
      get: { summary: 'Chi tiết phiếu', responses: { '200': { description: 'Thành công' } } },
      put: { summary: 'Sửa phiếu nháp', responses: { '200': { description: 'Đã sửa' } } },
      delete: { summary: 'Xóa mềm phiếu nháp', responses: { '204': { description: 'Đã xóa' } } },
    },
    '/receipts/{id}/complete': {
      post: {
        summary: 'Hoàn tất và cộng tồn',
        responses: { '200': { description: 'Đã hoàn tất' } },
      },
    },
    '/receipts/{id}/cancel': {
      post: { summary: 'Hủy và đảo tồn', responses: { '200': { description: 'Đã hủy' } } },
    },
    '/inventory': {
      get: { summary: 'Danh sách tồn kho', responses: { '200': { description: 'Thành công' } } },
    },
  },
};
Object.assign(openapi.paths, {
  '/units': { get: { summary: 'Danh sách đơn vị tính' }, post: { summary: 'Tạo đơn vị tính' } },
  '/warehouses': { get: { summary: 'Danh sách kho' }, post: { summary: 'Tạo kho' } },
  '/products': { get: { summary: 'Danh sách sản phẩm' }, post: { summary: 'Tạo sản phẩm' } },
  '/units/{id}': {
    put: { summary: 'Sửa đơn vị tính' },
    delete: { summary: 'Ngừng sử dụng đơn vị tính' },
  },
  '/warehouses/{id}': { put: { summary: 'Sửa kho' }, delete: { summary: 'Ngừng sử dụng kho' } },
  '/products/{id}': {
    put: { summary: 'Sửa sản phẩm' },
    delete: { summary: 'Ngừng sử dụng sản phẩm' },
  },
});
app.get(
  '/health',
  asyncRoute(async (_req: any, res: any) => {
    await pool.query('SELECT 1');
    res.json({ status: 'ok' });
  })
);
app.use('/docs', swaggerUi.serve, swaggerUi.setup(openapi));
app.get('/openapi.json', (_req, res) => res.json(openapi));
app.use('/api/v1', api);
app.use((error: any, req: any, res: any, _next: any) => {
  req.log?.error(error);
  if (error instanceof ZodError)
    return res
      .status(422)
      .json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Dữ liệu không hợp lệ',
          details: error.flatten(),
          requestId: req.id,
        },
      });
  if (error instanceof AppError)
    return res
      .status(error.status)
      .json({
        error: {
          code: error.code,
          message: error.message,
          details: error.details,
          requestId: req.id,
        },
      });
  const known: Record<string, [number, string, string]> = {
    '22P02': [400, 'INVALID_ID', 'Định dạng định danh không hợp lệ'],
    '23503': [422, 'REFERENCE_ERROR', 'Dữ liệu tham chiếu không hợp lệ'],
    '23505': [409, 'DUPLICATE', 'Mã dữ liệu đã tồn tại'],
    '23514': [422, 'CONSTRAINT_ERROR', 'Dữ liệu vi phạm ràng buộc'],
  };
  const m = known[error?.code];
  if (m) return res.status(m[0]).json({ error: { code: m[1], message: m[2], requestId: req.id } });
  res
    .status(500)
    .json({
      error: { code: 'INTERNAL_ERROR', message: 'Có lỗi hệ thống xảy ra', requestId: req.id },
    });
});

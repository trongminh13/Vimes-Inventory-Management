import express from 'express';
import { z } from 'zod';
import { allow } from './auth.js';
import { pool, rows } from './db.js';
import { AppError } from './errors.js';

const code = (max: number) => z.string().trim().min(1).max(max);
export const unitSchema = z.object({ code: code(20), name: code(100) }).strict();
export const warehouseSchema = z
  .object({
    code: code(30),
    name: code(150),
    address: z.string().trim().max(10_000).optional().default(''),
  })
  .strict();
export const productSchema = z
  .object({
    sku: code(50),
    name: code(200),
    brand: z.string().trim().max(100).optional().default(''),
    specification: z.string().trim().max(10_000).optional().default(''),
    unit_id: z.string().uuid(),
  })
  .strict();

const definitions = {
  units: { table: 'units', fields: ['code', 'name'], schema: unitSchema },
  warehouses: { table: 'warehouses', fields: ['code', 'name', 'address'], schema: warehouseSchema },
  products: {
    table: 'products',
    fields: ['sku', 'name', 'brand', 'specification', 'unit_id'],
    schema: productSchema,
  },
} as const;

const asyncRoute =
  (handler: express.RequestHandler): express.RequestHandler =>
  (req, res, next) =>
    Promise.resolve(handler(req, res, next)).catch(next);
export const catalogRouter = express.Router();

for (const [path, definition] of Object.entries(definitions)) {
  const table = definition.table;
  const fields = definition.fields as readonly string[];
  catalogRouter.get(
    '/' + path,
    asyncRoute(async (req, res) => {
      const active = req.query.all === 'true' ? '' : 'WHERE t.active=true';
      const join = path === 'products' ? ' LEFT JOIN units u ON u.id=t.unit_id ' : '';
      const extra = path === 'products' ? ',u.name unit_name,u.code unit_code' : '';
      res.json({
        data: await rows(`SELECT t.*${extra} FROM ${table} t ${join} ${active} ORDER BY t.name`),
      });
    })
  );
  catalogRouter.post(
    '/' + path,
    allow('MANAGER'),
    asyncRoute(async (req, res) => {
      const input = definition.schema.parse(req.body) as Record<string, unknown>;
      const values = fields.map((field) => input[field]);
      const params = fields.map((_, index) => '$' + (index + 1)).join(',');
      const result = await pool.query(
        `INSERT INTO ${table}(${fields.join(',')}) VALUES(${params}) RETURNING *`,
        values
      );
      res.status(201).json({ data: result.rows[0] });
    })
  );
  catalogRouter.put(
    '/' + path + '/:id',
    allow('MANAGER'),
    asyncRoute(async (req, res) => {
      const input = definition.schema.parse(req.body) as Record<string, unknown>;
      const values = fields.map((field) => input[field]);
      const sets = fields.map((field, index) => `${field}=$${index + 2}`).join(',');
      const result = await pool.query(
        `UPDATE ${table} SET ${sets},updated_at=now() WHERE id=$1 RETURNING *`,
        [req.params.id, ...values]
      );
      if (!result.rowCount) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy dữ liệu');
      res.json({ data: result.rows[0] });
    })
  );
  catalogRouter.delete(
    '/' + path + '/:id',
    allow('MANAGER'),
    asyncRoute(async (req, res) => {
      const result = await pool.query(
        `UPDATE ${table} SET active=false,updated_at=now() WHERE id=$1 RETURNING id`,
        [req.params.id]
      );
      if (!result.rowCount) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy dữ liệu');
      res.status(204).end();
    })
  );
}

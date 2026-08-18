import crypto from 'node:crypto';
import argon2 from 'argon2';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app } from './app.js';
import { pool } from './db.js';
import { migrate } from './migrate.js';
const agent = request.agent(app),
  suffix = crypto.randomUUID().slice(0, 8),
  ids: { unit?: string; warehouse?: string; product?: string; user?: string; receipts: string[] } =
    { receipts: [] };
let csrf = '';
beforeAll(async () => {
  const db = (await pool.query('select current_database() name')).rows[0].name;
  if (process.env.ALLOW_INTEGRATION_DB !== 'true' && !db.endsWith('_test'))
    throw new Error(`Từ chối chạy integration test trên database ${db}; hãy dùng *_test`);
  await migrate();
  ids.unit = (
    await pool.query('INSERT INTO units(code,name) VALUES($1,$2) RETURNING id', [
      'T' + suffix,
      'Test unit',
    ])
  ).rows[0].id;
  ids.warehouse = (
    await pool.query('INSERT INTO warehouses(code,name) VALUES($1,$2) RETURNING id', [
      'W' + suffix,
      'Test warehouse',
    ])
  ).rows[0].id;
  ids.product = (
    await pool.query('INSERT INTO products(sku,name,unit_id) VALUES($1,$2,$3) RETURNING id', [
      'P' + suffix,
      'Test product',
      ids.unit,
    ])
  ).rows[0].id;
  ids.user = (
    await pool.query(
      `INSERT INTO users(username,display_name,password_hash,role) VALUES($1,'Test manager',$2,'MANAGER') RETURNING id`,
      ['manager' + suffix, await argon2.hash('Test-password-123!')]
    )
  ).rows[0].id;
  const login: any = await agent
    .post('/api/v1/auth/login')
    .send({ username: 'manager' + suffix, password: 'Test-password-123!' });
  expect(login.status).toBe(200);
  csrf =
    (login.headers['set-cookie'] as string[])
      .map((x: string) => x.match(/^vimes_csrf=([^;]+)/)?.[1])
      .find(Boolean) ?? '';
});
afterAll(async () => {
  if (ids.receipts.length) {
    await pool.query('DELETE FROM inventory_movements WHERE receipt_id=ANY($1::uuid[])', [
      ids.receipts,
    ]);
    await pool.query('DELETE FROM receipt_items WHERE receipt_id=ANY($1::uuid[])', [ids.receipts]);
    await pool.query('DELETE FROM receipts WHERE id=ANY($1::uuid[])', [ids.receipts]);
  }
  await pool.query('DELETE FROM inventory_balances WHERE warehouse_id=$1', [ids.warehouse]);
  await pool.query('DELETE FROM audit_logs WHERE actor_id=$1', [ids.user]);
  await pool.query('DELETE FROM users WHERE id=$1', [ids.user]);
  await pool.query('DELETE FROM products WHERE id=$1', [ids.product]);
  await pool.query('DELETE FROM warehouses WHERE id=$1', [ids.warehouse]);
  await pool.query('DELETE FROM units WHERE id=$1', [ids.unit]);
  await pool.end();
});
const payload = () => ({
  receiptDate: '2026-08-18',
  reason: 'Integration test',
  warehouseId: ids.warehouse,
  items: [{ productId: ids.product, documentQty: '3', actualQty: '3', unitPrice: '12.50' }],
});
const post = (url: string) => agent.post(url).set('X-CSRF-Token', decodeURIComponent(csrf));
describe('secured receipt API', () => {
  it('chặn anonymous và CSRF thiếu', async () => {
    expect((await request(app).get('/api/v1/receipts')).status).toBe(401);
    expect((await agent.post('/api/v1/receipts').send(payload())).status).toBe(403);
  });
  it('rollback product không hợp lệ', async () => {
    const before = Number((await pool.query('SELECT count(*) FROM receipts')).rows[0].count);
    expect(
      (
        await post('/api/v1/receipts').send({
          ...payload(),
          items: [{ ...payload().items[0], productId: crypto.randomUUID() }],
        })
      ).status
    ).toBe(422);
    expect(Number((await pool.query('SELECT count(*) FROM receipts')).rows[0].count)).toBe(before);
  });
  it('tạo, hoàn tất và hủy có đảo tồn', async () => {
    const created = await post('/api/v1/receipts').send(payload());
    expect(created.status).toBe(201);
    ids.receipts.push(created.body.data.id);
    const id = created.body.data.id;
    expect((await post(`/api/v1/receipts/${id}/complete`)).body.data.status).toBe('COMPLETED');
    expect(
      (
        await pool.query(
          'SELECT quantity FROM inventory_balances WHERE warehouse_id=$1 AND product_id=$2',
          [ids.warehouse, ids.product]
        )
      ).rows[0].quantity
    ).toBe('3.000');
    expect((await post(`/api/v1/receipts/${id}/complete`)).status).toBe(409);
    expect((await post(`/api/v1/receipts/${id}/cancel`)).body.data.status).toBe('CANCELLED');
    expect(
      (
        await pool.query(
          'SELECT quantity FROM inventory_balances WHERE warehouse_id=$1 AND product_id=$2',
          [ids.warehouse, ids.product]
        )
      ).rows[0].quantity
    ).toBe('0.000');
  });
});

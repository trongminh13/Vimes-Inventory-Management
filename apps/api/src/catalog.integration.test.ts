import crypto from 'node:crypto';
import argon2 from 'argon2';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app } from './app.js';
import { pool } from './db.js';
import { migrate } from './migrate.js';
const agent = request.agent(app),
  suffix = crypto.randomUUID().slice(0, 8);
let csrf = '',
  userId = '',
  unitId = '';
beforeAll(async () => {
  const database = (await pool.query('select current_database() name')).rows[0].name;
  if (!database.endsWith('_test'))
    throw new Error(`Từ chối chạy integration test trên database ${database}`);
  await migrate();
  userId = (
    await pool.query(
      `INSERT INTO users(username,display_name,password_hash,role) VALUES($1,'Catalog manager',$2,'MANAGER') RETURNING id`,
      ['catalog' + suffix, await argon2.hash('Test-password-123!')]
    )
  ).rows[0].id;
  const login: any = await agent
    .post('/api/v1/auth/login')
    .send({ username: 'catalog' + suffix, password: 'Test-password-123!' });
  csrf =
    (login.headers['set-cookie'] as string[])
      .map((value) => value.match(/^vimes_csrf=([^;]+)/)?.[1])
      .find(Boolean) ?? '';
});
afterAll(async () => {
  if (unitId) await pool.query('DELETE FROM units WHERE id=$1', [unitId]);
  await pool.query('DELETE FROM audit_logs WHERE actor_id=$1', [userId]);
  await pool.query('DELETE FROM users WHERE id=$1', [userId]);
  await pool.end();
});
const write = (method: 'post' | 'put' | 'delete', url: string) =>
  agent[method](url).set('X-CSRF-Token', decodeURIComponent(csrf));
describe('catalog API', () => {
  it('trả cùng lỗi xác thực khi thông tin đăng nhập sai nhưng đúng kiểu dữ liệu', async () => {
    const response = await request(app)
      .post('/api/v1/auth/login')
      .send({ username: 'admin', password: 'sai' });
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('chặn CSRF và validate payload strict', async () => {
    expect((await agent.post('/api/v1/units').send({ code: 'X', name: 'X' })).status).toBe(403);
    expect((await write('post', '/api/v1/units').send({ code: ' ', name: 'X' })).status).toBe(422);
    expect(
      (await write('post', '/api/v1/units').send({ code: 'X' + suffix, name: 'X', admin: true }))
        .status
    ).toBe(422);
  });
  it('tạo, sửa, bắt trùng và ngừng sử dụng', async () => {
    const code = 'C' + suffix;
    const created = await write('post', '/api/v1/units').send({
      code: ' ' + code + ' ',
      name: ' Đơn vị test ',
    });
    expect(created.status).toBe(201);
    expect(created.body.data.code).toBe(code);
    unitId = created.body.data.id;
    expect((await write('post', '/api/v1/units').send({ code, name: 'Trùng' })).status).toBe(409);
    const updated = await write('put', '/api/v1/units/' + unitId).send({
      code,
      name: 'Đơn vị đã sửa',
    });
    expect(updated.status).toBe(200);
    expect(updated.body.data.name).toBe('Đơn vị đã sửa');
    expect((await write('delete', '/api/v1/units/' + unitId)).status).toBe(204);
    expect(
      (await agent.get('/api/v1/units')).body.data.some((unit: any) => unit.id === unitId)
    ).toBe(false);
  });
});

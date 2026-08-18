import argon2 from 'argon2';
import { z } from 'zod';
import { migrate } from './migrate.js';
import { pool } from './db.js';
const input = z
  .object({
    ADMIN_USERNAME: z.string().min(3),
    ADMIN_PASSWORD: z.string().min(10),
    ADMIN_DISPLAY_NAME: z.string().min(1),
    ADMIN_FORCE_RESET: z.enum(['true', 'false']).optional().default('false'),
  })
  .parse(process.env);
await migrate();
const hashed = await argon2.hash(input.ADMIN_PASSWORD, { type: argon2.argon2id });
const sql =
  input.ADMIN_FORCE_RESET === 'true'
    ? `INSERT INTO users(username,display_name,password_hash,role) VALUES($1,$2,$3,'ADMIN') ON CONFLICT(username) DO UPDATE SET display_name=$2,password_hash=$3,role='ADMIN',active=true,password_changed_at=now(),updated_at=now()`
    : `INSERT INTO users(username,display_name,password_hash,role) VALUES($1,$2,$3,'ADMIN') ON CONFLICT(username) DO NOTHING`;
const result = await pool.query(sql, [input.ADMIN_USERNAME, input.ADMIN_DISPLAY_NAME, hashed]);
console.log(
  result.rowCount
    ? `Admin ${input.ADMIN_USERNAME} đã được tạo/cập nhật`
    : `Admin ${input.ADMIN_USERNAME} đã tồn tại, không đổi mật khẩu`
);
await pool.end();

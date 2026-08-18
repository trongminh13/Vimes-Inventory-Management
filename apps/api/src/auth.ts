import crypto from 'node:crypto';
import argon2 from 'argon2';
import type { RequestHandler, Request } from 'express';
import jwt from 'jsonwebtoken';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { pool } from './db.js';
import { AppError } from './errors.js';
export type Role = 'VIEWER' | 'WAREHOUSE_STAFF' | 'MANAGER' | 'ADMIN';
export type Actor = { id: string; username: string; displayName: string; role: Role };
const secret =
  process.env.JWT_SECRET ??
  (process.env.NODE_ENV === 'production' ? '' : 'development-only-change-me');
if (!secret) throw new Error('JWT_SECRET is required in production');
const secure = process.env.NODE_ENV === 'production';
const cookie = { httpOnly: true, secure, sameSite: 'strict' as const, path: '/' };
const hash = (v: string) => crypto.createHash('sha256').update(v).digest('hex');
const access = (u: Actor) =>
  jwt.sign(u, secret, { expiresIn: '15m', issuer: 'vimes-api', audience: 'vimes-web' });
const opaque = () => crypto.randomBytes(48).toString('base64url');
declare global {
  namespace Express {
    interface Request {
      actor?: Actor;
    }
  }
}
export const requireAuth: RequestHandler = (req, _res, next) => {
  try {
    const token = req.cookies?.vimes_access;
    if (!token) throw 0;
    req.actor = jwt.verify(token, secret, { issuer: 'vimes-api', audience: 'vimes-web' }) as Actor;
    next();
  } catch {
    next(new AppError(401, 'UNAUTHENTICATED', 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn'));
  }
};
const rank: Record<Role, number> = { VIEWER: 0, WAREHOUSE_STAFF: 1, MANAGER: 2, ADMIN: 3 };
export const allow =
  (minimum: Role): RequestHandler =>
  (req, _res, next) =>
    req.actor && rank[req.actor.role] >= rank[minimum]
      ? next()
      : next(new AppError(403, 'FORBIDDEN', 'Bạn không có quyền thực hiện thao tác này'));
export const csrf: RequestHandler = (req, _res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const header = req.get('x-csrf-token');
  if (!header || header !== req.cookies?.vimes_csrf)
    return next(new AppError(403, 'CSRF_INVALID', 'CSRF token không hợp lệ'));
  next();
};
async function issue(res: any, user: Actor, sessionId: string = crypto.randomUUID()) {
  const refresh = opaque();
  await pool.query(
    `INSERT INTO sessions(id,user_id,refresh_hash,expires_at) VALUES($1,$2,$3,now()+interval '7 days') ON CONFLICT(id) DO UPDATE SET refresh_hash=$3,expires_at=now()+interval '7 days',last_used_at=now()`,
    [sessionId, user.id, hash(refresh)]
  );
  res.cookie('vimes_access', access(user), { ...cookie, maxAge: 15 * 60_000 });
  res.cookie('vimes_refresh', `${sessionId}.${refresh}`, { ...cookie, maxAge: 7 * 86400_000 });
  const token = opaque();
  res.cookie('vimes_csrf', token, { secure, sameSite: 'strict', path: '/', maxAge: 7 * 86400_000 });
  return token;
}
export const loginLimit = rateLimit({
  windowMs: 15 * 60_000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
});
const loginSchema = z.object({
  username: z.string().trim().min(3).max(80),
  password: z.string().min(10).max(200),
});
export async function login(req: Request, res: any) {
  const input = loginSchema.parse(req.body);
  const row = (
    await pool.query('SELECT * FROM users WHERE lower(username)=lower($1) AND active=true', [
      input.username,
    ])
  ).rows[0];
  if (!row || !(await argon2.verify(row.password_hash, input.password)))
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Tên đăng nhập hoặc mật khẩu không đúng');
  const user: Actor = {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    role: row.role,
  };
  req.actor = user;
  await issue(res, user);
  await audit(req, 'LOGIN', 'user', user.id);
  res.json({ data: { user } });
}
export async function refresh(req: Request, res: any) {
  const raw = String(req.cookies?.vimes_refresh ?? ''),
    [id, token] = raw.split('.');
  if (!id || !token) throw new AppError(401, 'INVALID_REFRESH', 'Refresh token không hợp lệ');
  const row = (
    await pool.query(
      `SELECT s.*,u.username,u.display_name,u.role,u.active FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.id=$1 AND s.revoked_at IS NULL AND s.expires_at>now() FOR UPDATE`,
      [id]
    )
  ).rows[0];
  if (
    !row ||
    !row.active ||
    !crypto.timingSafeEqual(Buffer.from(row.refresh_hash), Buffer.from(hash(token)))
  )
    throw new AppError(401, 'INVALID_REFRESH', 'Refresh token không hợp lệ');
  const user: Actor = {
    id: row.user_id,
    username: row.username,
    displayName: row.display_name,
    role: row.role,
  };
  await issue(res, user, id);
  res.json({ data: { user } });
}
export async function logout(req: Request, res: any) {
  const id = String(req.cookies?.vimes_refresh ?? '').split('.')[0];
  if (id) await pool.query('UPDATE sessions SET revoked_at=now() WHERE id=$1', [id]);
  res.clearCookie('vimes_access', cookie);
  res.clearCookie('vimes_refresh', cookie);
  res.clearCookie('vimes_csrf', { path: '/' });
  res.status(204).end();
}
export async function audit(
  req: Request,
  action: string,
  type: string,
  id?: string,
  metadata: Record<string, unknown> = {}
) {
  await pool.query(
    'INSERT INTO audit_logs(actor_id,action,entity_type,entity_id,request_id,metadata) VALUES($1,$2,$3,$4,$5,$6)',
    [req.actor?.id ?? null, action, type, id ?? null, req.id ?? null, metadata]
  );
}

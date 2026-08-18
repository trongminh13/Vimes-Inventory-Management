import { Decimal } from 'decimal.js';

const BASE = import.meta.env.VITE_API_URL ?? '/api/v1';
const cookie = (name: string) =>
  document.cookie
    .split('; ')
    .find((x) => x.startsWith(name + '='))
    ?.split('=')
    .slice(1)
    .join('=');
const headers = (method: string, extra?: HeadersInit) => ({
  'Content-Type': 'application/json',
  ...(!['GET', 'HEAD'].includes(method)
    ? { 'X-CSRF-Token': decodeURIComponent(cookie('vimes_csrf') ?? '') }
    : {}),
  ...extra,
});
let refreshing: Promise<boolean> | null = null;
async function refresh() {
  if (!refreshing)
    refreshing = fetch(BASE + '/auth/refresh', {
      method: 'POST',
      credentials: 'include',
      headers: headers('POST'),
    })
      .then((r) => r.ok)
      .finally(() => {
        refreshing = null;
      });
  return refreshing;
}
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string,
    public details?: unknown
  ) {
    super(message);
  }
}
export async function api<T = unknown>(
  path: string,
  init: RequestInit = {},
  retried = false
): Promise<T> {
  const method = init.method ?? 'GET';
  const response = await fetch(BASE + path, {
    ...init,
    credentials: 'include',
    headers: headers(method, init.headers),
  });
  if (response.status === 401 && !retried && !path.startsWith('/auth/')) {
    if (await refresh()) return api<T>(path, init, true);
  }
  if (response.status === 204) return undefined as T;
  const body = await response.json();
  if (!response.ok)
    throw new ApiError(
      body.error?.message ?? 'Có lỗi xảy ra',
      response.status,
      body.error?.code,
      body.error?.details
    );
  return (body.meta ? body : (body.data ?? body)) as T;
}
export const money = (v: string | number) =>
  new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 2,
  }).format(Number(v));
export const dateVN = (v: string) => new Intl.DateTimeFormat('vi-VN').format(new Date(v));
export const lineAmount = (quantity: string | number, price: string | number) =>
  new Decimal(quantity || 0)
    .mul(price || 0)
    .toDecimalPlaces(2)
    .toNumber();
export const receiptTotal = (
  items: Array<{ actualQty: string | number; unitPrice: string | number }>
) =>
  items
    .reduce(
      (sum, item) =>
        sum.add(new Decimal(item.actualQty || 0).mul(item.unitPrice || 0).toDecimalPlaces(2)),
      new Decimal(0)
    )
    .toNumber();
const digits = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];
const readTrio = (value: number, full = false) => {
  const hundred = Math.floor(value / 100),
    ten = Math.floor((value % 100) / 10),
    unit = value % 10,
    parts: string[] = [];
  if (hundred || full) parts.push(digits[hundred]!, 'trăm');
  if (ten > 1) parts.push(digits[ten]!, 'mươi');
  else if (ten === 1) parts.push('mười');
  else if (unit && hundred) parts.push('lẻ');
  if (unit) {
    if (unit === 1 && ten > 1) parts.push('mốt');
    else if (unit === 5 && ten) parts.push('lăm');
    else parts.push(digits[unit]!);
  }
  return parts.join(' ');
};
export const moneyInWords = (raw: string | number) => {
  let value = Math.floor(Number(raw));
  if (!Number.isSafeInteger(value) || value < 0) return '';
  if (value === 0) return 'Không đồng';
  const scales = ['', 'nghìn', 'triệu', 'tỷ'],
    groups: number[] = [];
  while (value) {
    groups.unshift(value % 1000);
    value = Math.floor(value / 1000);
  }
  const parts: string[] = [];
  groups.forEach((group, index) => {
    if (!group) return;
    const position = groups.length - 1 - index;
    parts.push(
      `${readTrio(group, index > 0 && group < 100)} ${scales[position % 4]}${position >= 4 ? ' tỷ'.repeat(Math.floor(position / 3)) : ''}`.trim()
    );
  });
  const result = parts.join(' ').replace(/\s+/g, ' ');
  return result[0]!.toUpperCase() + result.slice(1) + ' đồng';
};

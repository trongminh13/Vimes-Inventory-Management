import { Decimal } from 'decimal.js';
import { z } from 'zod';

const decimal = (scale: number, positive = false) =>
  z
    .union([z.string(), z.number()])
    .transform(String)
    .refine(
      (v) =>
        /^\d+(\.\d+)?$/.test(v) &&
        new Decimal(v).decimalPlaces() <= scale &&
        (positive ? new Decimal(v).gt(0) : new Decimal(v).gte(0)) &&
        new Decimal(v).lt('1000000000000000'),
      'Giá trị số không hợp lệ'
    );
export const itemSchema = z.object({
  productId: z.string().uuid(),
  documentQty: decimal(3),
  actualQty: decimal(3, true),
  unitPrice: decimal(2),
});
export const receiptSchema = z
  .object({
    receiptDate: z.string().date(),
    organization: z.string().max(150).optional().default(''),
    department: z.string().max(150).optional().default(''),
    debitAccount: z.string().max(30).optional().default(''),
    creditAccount: z.string().max(30).optional().default(''),
    delivererName: z.string().max(150).optional().default(''),
    invoiceNumber: z.string().max(80).optional().default(''),
    invoiceDate: z.string().date().nullish(),
    invoiceIssuer: z.string().max(200).optional().default(''),
    reason: z.string().trim().min(1, 'Lý do nhập là bắt buộc'),
    warehouseId: z.string().uuid(),
    location: z.string().max(500).optional().default(''),
    originalDocumentCount: z.coerce.number().int().min(0).max(999).optional().default(0),
    warehouseKeeperName: z.string().max(150).optional().default(''),
    chiefAccountantName: z.string().max(150).optional().default(''),
    items: z.array(itemSchema).min(1, 'Phiếu phải có ít nhất một mặt hàng').max(500),
  })
  .superRefine((value, ctx) => {
    const seen = new Set<string>();
    value.items.forEach((i, index) => {
      if (seen.has(i.productId))
        ctx.addIssue({
          code: 'custom',
          path: ['items', index, 'productId'],
          message: 'Sản phẩm bị trùng',
        });
      seen.add(i.productId);
    });
  });

export function totals(items: Array<{ actualQty: string | number; unitPrice: string | number }>) {
  const lines = items.map((i) => new Decimal(i.actualQty).mul(i.unitPrice).toDecimalPlaces(2));
  return {
    lines: lines.map(String),
    total: lines.reduce((a, b) => a.add(b), new Decimal(0)).toFixed(2),
  };
}
const digit = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];
function trio(n: number, full = false) {
  const h = Math.floor(n / 100),
    t = Math.floor((n % 100) / 10),
    u = n % 10;
  const p: string[] = [];
  if (h || full) {
    p.push(digit[h]!, 'trăm');
  }
  if (t > 1) p.push(digit[t]!, 'mươi');
  else if (t === 1) p.push('mười');
  else if (u && h) p.push('lẻ');
  if (u) {
    if (u === 1 && t > 1) p.push('mốt');
    else if (u === 5 && t) p.push('lăm');
    else p.push(digit[u]!);
  }
  return p.join(' ');
}
export function moneyInWords(value: string | number) {
  let n = Math.floor(Number(value));
  if (!Number.isSafeInteger(n) || n < 0) throw new Error('Số tiền không hợp lệ');
  if (n === 0) return 'Không đồng';
  const scale = ['', 'nghìn', 'triệu', 'tỷ'];
  const groups: number[] = [];
  while (n) {
    groups.unshift(n % 1000);
    n = Math.floor(n / 1000);
  }
  const parts: string[] = [];
  groups.forEach((v, index) => {
    if (!v) return;
    const position = groups.length - 1 - index;
    parts.push(
      `${trio(v, index > 0 && v < 100)} ${scale[position % 4]}${position >= 4 ? ' tỷ'.repeat(Math.floor(position / 3)) : ''}`.trim()
    );
  });
  const s = parts.join(' ').replace(/\s+/g, ' ');
  return s[0]!.toUpperCase() + s.slice(1) + ' đồng';
}

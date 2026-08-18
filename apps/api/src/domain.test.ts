import { describe, expect, it } from 'vitest';
import { moneyInWords, receiptSchema, totals } from './domain.js';
describe('receipt domain', () => {
  it('tính tiền decimal chính xác', () =>
    expect(
      totals([
        { actualQty: 3, unitPrice: 10.15 },
        { actualQty: 2, unitPrice: 0.1 },
        { actualQty: 0.201, unitPrice: 5 },
      ])
    ).toEqual({ lines: ['30.45', '0.2', '1.01'], total: '31.66' }));
  it('đọc tổng tiền', () => expect(moneyInWords('1505')).toBe('Một nghìn năm trăm lẻ năm đồng'));
  it('từ chối mặt hàng trùng', () => {
    const base = {
      receiptDate: '2026-08-18',
      reason: 'Nhập',
      warehouseId: crypto.randomUUID(),
      items: [{ productId: crypto.randomUUID(), documentQty: 1, actualQty: 1, unitPrice: 1 }],
    };
    base.items.push({ ...base.items[0]! });
    expect(() => receiptSchema.parse(base)).toThrow();
  });
  it('từ chối số lượng âm', () =>
    expect(() =>
      receiptSchema.parse({
        receiptDate: '2026-08-18',
        reason: 'x',
        warehouseId: crypto.randomUUID(),
        items: [{ productId: crypto.randomUUID(), documentQty: 1, actualQty: -1, unitPrice: 1 }],
      })
    ).toThrow());
});

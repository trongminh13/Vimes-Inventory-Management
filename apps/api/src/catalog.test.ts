import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { productSchema, unitSchema, warehouseSchema } from './catalog.js';
describe('catalog validation', () => {
  it('trim mã và tên', () =>
    expect(unitSchema.parse({ code: ' CAI ', name: ' Cái ' })).toEqual({
      code: 'CAI',
      name: 'Cái',
    }));
  it('từ chối chuỗi rỗng và quá dài', () => {
    expect(() => unitSchema.parse({ code: ' ', name: 'Cái' })).toThrow();
    expect(() => warehouseSchema.parse({ code: 'K'.repeat(31), name: 'Kho' })).toThrow();
  });
  it('từ chối UUID sai', () =>
    expect(() =>
      productSchema.parse({ sku: 'SP', name: 'Sản phẩm', unit_id: 'invalid' })
    ).toThrow());
  it('từ chối field lạ', () =>
    expect(() =>
      productSchema.parse({
        sku: 'SP',
        name: 'Sản phẩm',
        unit_id: crypto.randomUUID(),
        admin: true,
      })
    ).toThrow());
});

import { describe, expect, it } from 'vitest';
import { catalogPayload } from './catalogPayload';

const mixed = {
  sku: 'SP-01',
  code: 'CAI',
  name: 'Cái',
  brand: 'VIMES',
  specification: 'Tiêu chuẩn',
  address: 'Hồ Chí Minh',
  unit_id: '6edbc629-e10c-4146-a1d6-0f49745bfed8',
};

describe('catalog payload', () => {
  it('chỉ gửi field của đơn vị tính', () => {
    expect(catalogPayload('units', mixed)).toEqual({ code: 'CAI', name: 'Cái' });
  });

  it('chỉ gửi field của kho', () => {
    expect(catalogPayload('warehouses', mixed)).toEqual({
      code: 'CAI',
      name: 'Cái',
      address: 'Hồ Chí Minh',
    });
  });

  it('chỉ gửi field của sản phẩm', () => {
    expect(catalogPayload('products', mixed)).toEqual({
      sku: 'SP-01',
      name: 'Cái',
      brand: 'VIMES',
      specification: 'Tiêu chuẩn',
      unit_id: '6edbc629-e10c-4146-a1d6-0f49745bfed8',
    });
  });
});

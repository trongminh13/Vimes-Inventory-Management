import { describe, expect, it } from 'vitest';
import { dateVN, lineAmount, money, moneyInWords, receiptTotal } from './api';
describe('định dạng và tính tiền giao diện', () => {
  it('định dạng tiền Việt Nam', () => expect(money('62502.50')).toContain('62.502,5'));
  it('định dạng ngày', () => expect(dateVN('2026-08-18T00:00:00Z')).toBe('18/8/2026'));
  it('tính thành tiền và tổng tiền', () => {
    expect(lineAmount('3', '10.15')).toBe(30.45);
    expect(lineAmount('0.201', '5')).toBe(1.01);
    expect(
      receiptTotal([
        { actualQty: '3', unitPrice: '10.15' },
        { actualQty: '2', unitPrice: '.1' },
        { actualQty: '0.201', unitPrice: '5' },
      ])
    ).toBe(31.66);
  });
  it('đọc tổng tiền', () => expect(moneyInWords(1505)).toBe('Một nghìn năm trăm lẻ năm đồng'));
});

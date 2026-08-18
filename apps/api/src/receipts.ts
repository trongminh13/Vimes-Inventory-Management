import { Decimal } from 'decimal.js';
import type { PoolClient } from 'pg';
import { tx } from './db.js';
import { receiptSchema, totals, moneyInWords } from './domain.js';
import { AppError } from './errors.js';

type Input = ReturnType<typeof receiptSchema.parse>;

async function audit(
  c: PoolClient,
  actorId: string | undefined,
  action: string,
  receiptId: string,
  requestId?: string
) {
  await c.query(
    "INSERT INTO audit_logs(actor_id,action,entity_type,entity_id,request_id) VALUES($1,$2,'receipt',$3,$4)",
    [actorId ?? null, action, receiptId, requestId ?? null]
  );
}

async function replaceItems(c: PoolClient, id: string, input: Input) {
  const productIds = input.items.map((i) => i.productId);
  const products = await c.query(
    `SELECT p.id,p.sku,p.name,u.name unit FROM products p JOIN units u ON u.id=p.unit_id WHERE p.id=ANY($1::uuid[]) AND p.active=true AND u.active=true`,
    [productIds]
  );
  if (products.rowCount !== input.items.length)
    throw new AppError(422, 'INVALID_PRODUCT', 'Có sản phẩm hoặc đơn vị tính không hoạt động');
  await c.query('DELETE FROM receipt_items WHERE receipt_id=$1', [id]);
  const map = new Map(products.rows.map((p) => [p.id, p]));
  for (const [index, item] of input.items.entries()) {
    const p = map.get(item.productId)!;
    await c.query(
      `INSERT INTO receipt_items(receipt_id,line_no,product_id,sku_snapshot,name_snapshot,unit_snapshot,document_qty,actual_qty,unit_price) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [
        id,
        index + 1,
        item.productId,
        p.sku,
        p.name,
        p.unit,
        item.documentQty,
        item.actualQty,
        item.unitPrice,
      ]
    );
  }
  const calc = totals(input.items);
  await c.query(
    'UPDATE receipts SET total_amount=$2,amount_in_words=$3,updated_at=now() WHERE id=$1',
    [id, calc.total, moneyInWords(calc.total)]
  );
}

const values = (input: Input) => [
  input.receiptDate,
  input.organization,
  input.department,
  input.debitAccount,
  input.creditAccount,
  input.delivererName,
  input.invoiceNumber,
  input.invoiceDate || null,
  input.invoiceIssuer,
  input.reason,
  input.warehouseId,
  input.location,
  input.originalDocumentCount,
  input.warehouseKeeperName,
  input.chiefAccountantName,
];

export async function createReceipt(raw: unknown, actorId?: string, requestId?: string) {
  const input = receiptSchema.parse(raw);
  return tx(async (c) => {
    if (
      !(await c.query('SELECT 1 FROM warehouses WHERE id=$1 AND active=true', [input.warehouseId]))
        .rowCount
    )
      throw new AppError(422, 'INVALID_WAREHOUSE', 'Kho không tồn tại hoặc đã ngừng hoạt động');
    const no = (
      await c.query(
        `SELECT 'PN-'||to_char(current_date,'YYYY')||'-'||lpad(nextval('receipt_number_seq')::text,6,'0') no`
      )
    ).rows[0].no;
    const r = (
      await c.query(
        `INSERT INTO receipts(receipt_no,receipt_date,organization,department,debit_account,credit_account,deliverer_name,invoice_number,invoice_date,invoice_issuer,reason,warehouse_id,location,original_document_count,warehouse_keeper_name,chief_accountant_name,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17) RETURNING *`,
        [no, ...values(input), actorId ?? null]
      )
    ).rows[0];
    await replaceItems(c, r.id, input);
    await audit(c, actorId, 'CREATE', r.id, requestId);
    return getReceiptWith(c, r.id);
  });
}

export async function updateReceipt(
  id: string,
  raw: unknown,
  actorId?: string,
  requestId?: string
) {
  const input = receiptSchema.parse(raw);
  return tx(async (c) => {
    if (
      !(await c.query('SELECT 1 FROM warehouses WHERE id=$1 AND active=true', [input.warehouseId]))
        .rowCount
    )
      throw new AppError(422, 'INVALID_WAREHOUSE', 'Kho không tồn tại hoặc đã ngừng hoạt động');
    const r = await c.query(
      `UPDATE receipts SET receipt_date=$2,organization=$3,department=$4,debit_account=$5,credit_account=$6,deliverer_name=$7,invoice_number=$8,invoice_date=$9,invoice_issuer=$10,reason=$11,warehouse_id=$12,location=$13,original_document_count=$14,warehouse_keeper_name=$15,chief_accountant_name=$16,updated_at=now() WHERE id=$1 AND status='DRAFT' AND deleted_at IS NULL RETURNING id`,
      [id, ...values(input)]
    );
    if (!r.rowCount) throw new AppError(409, 'RECEIPT_LOCKED', 'Chỉ có thể sửa phiếu nháp');
    await replaceItems(c, id, input);
    await audit(c, actorId, 'UPDATE', id, requestId);
    return getReceiptWith(c, id);
  });
}

async function getReceiptWith(c: PoolClient, id: string) {
  const r = (
    await c.query(
      `SELECT r.*,w.code warehouse_code,w.name warehouse_name,u.display_name creator_name FROM receipts r JOIN warehouses w ON w.id=r.warehouse_id LEFT JOIN users u ON u.id=r.created_by WHERE r.id=$1 AND r.deleted_at IS NULL`,
      [id]
    )
  ).rows[0];
  if (!r) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy phiếu');
  r.items = (
    await c.query('SELECT * FROM receipt_items WHERE receipt_id=$1 ORDER BY line_no', [id])
  ).rows;
  r.audit = (
    await c.query(
      `SELECT a.action,a.created_at,u.display_name actor_name FROM audit_logs a LEFT JOIN users u ON u.id=a.actor_id WHERE a.entity_type='receipt' AND a.entity_id=$1 ORDER BY a.created_at`,
      [id]
    )
  ).rows;
  return r;
}
export const getReceipt = (id: string) => tx((c) => getReceiptWith(c, id));

export async function deleteReceipt(id: string, actorId?: string, requestId?: string) {
  return tx(async (c) => {
    const r = await c.query(
      `UPDATE receipts SET deleted_at=now(),updated_at=now() WHERE id=$1 AND status='DRAFT' AND deleted_at IS NULL RETURNING id`,
      [id]
    );
    if (!r.rowCount) throw new AppError(409, 'RECEIPT_LOCKED', 'Chỉ có thể xóa phiếu nháp');
    await audit(c, actorId, 'DELETE', id, requestId);
  });
}

export async function transition(
  id: string,
  action: 'complete' | 'cancel',
  actorId?: string,
  requestId?: string
) {
  return tx(async (c) => {
    const r = (
      await c.query('SELECT * FROM receipts WHERE id=$1 AND deleted_at IS NULL FOR UPDATE', [id])
    ).rows[0];
    if (!r) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy phiếu');
    const expected = action === 'complete' ? 'DRAFT' : 'COMPLETED';
    if (r.status !== expected)
      throw new AppError(409, 'INVALID_STATUS', `Phiếu không ở trạng thái ${expected}`);
    const items = (
      await c.query('SELECT * FROM receipt_items WHERE receipt_id=$1 ORDER BY line_no', [id])
    ).rows;
    if (!items.length) throw new AppError(422, 'EMPTY_RECEIPT', 'Phiếu không có mặt hàng');
    for (const item of items) {
      const delta =
        action === 'complete'
          ? new Decimal(item.actual_qty)
          : new Decimal(item.actual_qty).negated();
      await c.query(
        `INSERT INTO inventory_balances(warehouse_id,product_id,quantity) VALUES($1,$2,0) ON CONFLICT DO NOTHING`,
        [r.warehouse_id, item.product_id]
      );
      const b = await c.query(
        `UPDATE inventory_balances SET quantity=quantity+$3,updated_at=now() WHERE warehouse_id=$1 AND product_id=$2 AND quantity+$3>=0 RETURNING quantity`,
        [r.warehouse_id, item.product_id, delta.toFixed(3)]
      );
      if (!b.rowCount)
        throw new AppError(409, 'INSUFFICIENT_STOCK', 'Không thể đảo phiếu vì tồn kho không đủ');
      await c.query(
        `INSERT INTO inventory_movements(receipt_id,receipt_item_id,warehouse_id,product_id,movement_type,quantity_delta) VALUES($1,$2,$3,$4,$5,$6)`,
        [
          id,
          item.id,
          r.warehouse_id,
          item.product_id,
          action === 'complete' ? 'RECEIPT' : 'REVERSAL',
          delta.toFixed(3),
        ]
      );
    }
    const status = action === 'complete' ? 'COMPLETED' : 'CANCELLED',
      actorColumn = action === 'complete' ? 'completed_by' : 'cancelled_by',
      timeColumn = action === 'complete' ? 'completed_at' : 'cancelled_at';
    await c.query(
      `UPDATE receipts SET status=$2,${actorColumn}=$3,${timeColumn}=now(),updated_at=now() WHERE id=$1`,
      [id, status, actorId ?? null]
    );
    await audit(c, actorId, action === 'complete' ? 'COMPLETE' : 'CANCEL', id, requestId);
    return getReceiptWith(c, id);
  });
}

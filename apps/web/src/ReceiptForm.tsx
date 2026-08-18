import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { api, lineAmount, money, moneyInWords, receiptTotal } from './api';

type Product = {
  id: string;
  sku: string;
  name: string;
  brand?: string;
  specification?: string;
  unit_name: string;
};
type Warehouse = { id: string; code: string; name: string };
type Item = {
  clientId: string;
  productId: string;
  documentQty: string;
  actualQty: string;
  unitPrice: string;
};
type FormState = Record<string, unknown> & { warehouseId: string; items: Item[] };
const emptyItem = (): Item => ({
  clientId: crypto.randomUUID(),
  productId: '',
  documentQty: '1',
  actualQty: '1',
  unitPrice: '0',
});
const blank = (): FormState => ({
  receiptDate: new Date().toISOString().slice(0, 10),
  organization: 'VIMES',
  department: 'Kho',
  debitAccount: '156',
  creditAccount: '331',
  delivererName: '',
  invoiceNumber: '',
  invoiceDate: null,
  invoiceIssuer: '',
  reason: 'Nhập hàng',
  warehouseId: '',
  location: '',
  originalDocumentCount: 0,
  warehouseKeeperName: '',
  chiefAccountantName: '',
  items: [emptyItem()],
});
const fields = [
  ['Ngày nhập', 'receiptDate', 'date'],
  ['Đơn vị', 'organization', 'text'],
  ['Bộ phận', 'department', 'text'],
  ['Người giao hàng', 'delivererName', 'text'],
  ['Số hóa đơn', 'invoiceNumber', 'text'],
  ['Ngày hóa đơn', 'invoiceDate', 'date'],
  ['Đơn vị phát hành', 'invoiceIssuer', 'text'],
  ['Lý do nhập', 'reason', 'text'],
  ['Địa điểm kho', 'location', 'text'],
  ['Tài khoản Nợ', 'debitAccount', 'text'],
  ['Tài khoản Có', 'creditAccount', 'text'],
  ['Số chứng từ gốc', 'originalDocumentCount', 'number'],
  ['Thủ kho', 'warehouseKeeperName', 'text'],
  ['Kế toán trưởng', 'chiefAccountantName', 'text'],
] as const;

export function ReceiptForm() {
  const { id } = useParams(),
    navigate = useNavigate(),
    queryClient = useQueryClient();
  const [form, setForm] = useState<FormState>(blank()),
    [error, setError] = useState(''),
    [itemWarning, setItemWarning] = useState('');
  const {
    data: products,
    isLoading: productsLoading,
    error: productsError,
  } = useQuery({
    queryKey: ['products'],
    queryFn: () => api<Product[]>('/products'),
  });
  const {
    data: warehouses,
    isLoading: warehousesLoading,
    error: warehousesError,
  } = useQuery({
    queryKey: ['warehouses'],
    queryFn: () => api<Warehouse[]>('/warehouses'),
  });
  const {
    data: old,
    isLoading,
    error: receiptError,
  } = useQuery<any>({
    queryKey: ['receipt', id],
    queryFn: () => api('/receipts/' + id),
    enabled: Boolean(id),
  });
  useEffect(() => {
    if (old)
      setForm({
        receiptDate: old.receipt_date.slice(0, 10),
        organization: old.organization ?? '',
        department: old.department ?? '',
        debitAccount: old.debit_account ?? '',
        creditAccount: old.credit_account ?? '',
        delivererName: old.deliverer_name ?? '',
        invoiceNumber: old.invoice_number ?? '',
        invoiceDate: old.invoice_date?.slice(0, 10) ?? null,
        invoiceIssuer: old.invoice_issuer ?? '',
        reason: old.reason,
        warehouseId: old.warehouse_id,
        location: old.location ?? '',
        originalDocumentCount: old.original_document_count,
        warehouseKeeperName: old.warehouse_keeper_name ?? '',
        chiefAccountantName: old.chief_accountant_name ?? '',
        items: old.items.map((item: any) => ({
          clientId: item.id ?? crypto.randomUUID(),
          productId: item.product_id,
          documentQty: item.document_qty,
          actualQty: item.actual_qty,
          unitPrice: item.unit_price,
        })),
      });
  }, [old]);
  const save = useMutation({
    mutationFn: () => {
      const { items, ...receipt } = form;
      const payload = {
        ...receipt,
        items: items.map(({ clientId: _clientId, ...item }) => item),
      };
      return api(id ? '/receipts/' + id : '/receipts', {
        method: id ? 'PUT' : 'POST',
        body: JSON.stringify(payload),
      });
    },
    onSuccess: async (receipt: any) => {
      queryClient.setQueryData(['receipt', receipt.id], receipt);
      await queryClient.invalidateQueries({ queryKey: ['receipts'] });
      navigate('/receipts/' + receipt.id);
    },
    onError: (reason: Error) => setError(reason.message),
  });
  const set = (key: string, value: unknown) => setForm((current) => ({ ...current, [key]: value }));
  const setItem = (index: number, key: keyof Item, value: string) =>
    setForm((current) => ({
      ...current,
      items: current.items.map((item, position) =>
        position === index ? { ...item, [key]: value } : item
      ),
    }));
  const total = receiptTotal(form.items);
  if (id && isLoading) return <div className="empty">Đang tải phiếu…</div>;
  if (receiptError) return <div className="alert">{(receiptError as Error).message}</div>;
  const catalogsLoading = productsLoading || warehousesLoading;
  const catalogError = productsError || warehousesError;
  return (
    <>
      <header>
        <div>
          <h1>{id ? 'Sửa phiếu nháp' : 'Tạo phiếu nhập'}</h1>
          <p>Thông tin theo Mẫu số 01-VT</p>
        </div>
      </header>
      <form
        className="panel form"
        onSubmit={(event) => {
          event.preventDefault();
          setError('');
          save.mutate();
        }}
      >
        {catalogsLoading && <div className="empty">Đang tải danh mục…</div>}
        {catalogError && <div className="alert">{(catalogError as Error).message}</div>}
        {error && <div className="alert">{error}</div>}
        <div className="grid">
          {fields.map(([label, key, type]) => (
            <label key={key}>
              <span>{label}</span>
              <input
                type={type}
                value={String(form[key] ?? '')}
                onChange={(event) =>
                  set(key, type === 'number' ? Number(event.target.value) : event.target.value)
                }
              />
            </label>
          ))}
          <label>
            <span>Kho nhập</span>
            <select
              required
              value={form.warehouseId}
              onChange={(event) => set('warehouseId', event.target.value)}
            >
              <option value="">Chọn kho</option>
              {warehouses?.map((warehouse) => (
                <option key={warehouse.id} value={warehouse.id}>
                  {warehouse.code} — {warehouse.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="section-title">
          <h2>Hàng hóa</h2>
          <button
            type="button"
            onClick={() =>
              setForm((current) => ({ ...current, items: [...current.items, emptyItem()] }))
            }
          >
            <Plus />
            Thêm dòng
          </button>
        </div>
        <div className="receipt-table">
          <table>
            <thead>
              <tr>
                <th>STT</th>
                <th>Sản phẩm, nhãn hiệu, quy cách</th>
                <th>Đơn vị</th>
                <th>Theo chứng từ</th>
                <th>Thực nhập</th>
                <th>Đơn giá</th>
                <th>Thành tiền</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {form.items.map((item, index) => {
                const product = products?.find((candidate) => candidate.id === item.productId);
                return (
                  <tr key={item.clientId}>
                    <td data-label="STT">{index + 1}</td>
                    <td data-label="Sản phẩm">
                      <select
                        required
                        value={item.productId}
                        onChange={(event) => setItem(index, 'productId', event.target.value)}
                      >
                        <option value="">Chọn sản phẩm</option>
                        {products?.map((candidate) => (
                          <option key={candidate.id} value={candidate.id}>
                            {candidate.sku} — {candidate.name}
                          </option>
                        ))}
                      </select>
                      {product && (
                        <small>
                          {[product.brand, product.specification].filter(Boolean).join(' · ')}
                        </small>
                      )}
                    </td>
                    <td data-label="Đơn vị">{product?.unit_name ?? '—'}</td>
                    <td data-label="Theo chứng từ">
                      <input
                        aria-label="Số lượng theo chứng từ"
                        type="number"
                        min="0"
                        step=".001"
                        value={item.documentQty}
                        onChange={(event) => setItem(index, 'documentQty', event.target.value)}
                      />
                    </td>
                    <td data-label="Thực nhập">
                      <input
                        aria-label="Số lượng thực nhập"
                        type="number"
                        min=".001"
                        step=".001"
                        value={item.actualQty}
                        onChange={(event) => setItem(index, 'actualQty', event.target.value)}
                      />
                    </td>
                    <td data-label="Đơn giá">
                      <input
                        aria-label="Đơn giá"
                        type="number"
                        min="0"
                        step=".01"
                        value={item.unitPrice}
                        onChange={(event) => setItem(index, 'unitPrice', event.target.value)}
                      />
                    </td>
                    <td data-label="Thành tiền">
                      <strong>{money(lineAmount(item.actualQty, item.unitPrice))}</strong>
                    </td>
                    <td>
                      <button
                        className="danger-text"
                        type="button"
                        onClick={() => {
                          if (form.items.length === 1) {
                            setItemWarning(
                              'Không thể xóa dòng cuối. Phiếu phải có ít nhất một mặt hàng.'
                            );
                            return;
                          }
                          setItemWarning('');
                          setForm((current) => ({
                            ...current,
                            items: current.items.filter((_, position) => position !== index),
                          }));
                        }}
                      >
                        Xóa
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {itemWarning && <div className="alert item-warning">{itemWarning}</div>}
        <div className="total">
          <div>
            <small>Tổng số tiền</small>
            <strong>{money(total)}</strong>
            <small>{moneyInWords(total)}</small>
          </div>
        </div>
        <div className="actions">
          <button type="button" disabled={save.isPending} onClick={() => navigate(-1)}>
            Quay lại
          </button>
          <button
            className="primary"
            disabled={save.isPending || catalogsLoading || !!catalogError}
          >
            {save.isPending ? 'Đang lưu…' : id ? 'Lưu thay đổi' : 'Lưu phiếu nháp'}
          </button>
        </div>
      </form>
    </>
  );
}

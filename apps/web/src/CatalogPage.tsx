import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { api } from './api';
type Kind = 'products' | 'warehouses' | 'units';
const rank = { VIEWER: 0, WAREHOUSE_STAFF: 1, MANAGER: 2, ADMIN: 3 } as const;
export function CatalogPage({ userRole }: { userRole: keyof typeof rank }) {
  const [kind, setKind] = useState<Kind>('products'),
    [editing, setEditing] = useState<any>(null),
    [form, setForm] = useState<any>({}),
    [error, setError] = useState('');
  const qc = useQueryClient(),
    canManage = rank[userRole] >= rank.MANAGER;
  const { data } = useQuery<any[]>({ queryKey: [kind], queryFn: () => api('/' + kind) });
  const { data: units } = useQuery<any[]>({ queryKey: ['units'], queryFn: () => api('/units') });
  const done = () => {
      setEditing(null);
      setForm({});
      setError('');
      qc.invalidateQueries({ queryKey: [kind] });
    },
    failed = (reason: Error) => setError(reason.message);
  const save = useMutation({
    mutationFn: () =>
      api('/' + kind + (editing?.id ? '/' + editing.id : ''), {
        method: editing?.id ? 'PUT' : 'POST',
        body: JSON.stringify(form),
      }),
    onSuccess: done,
    onError: failed,
  });
  const stop = useMutation({
    mutationFn: (id: string) => api('/' + kind + '/' + id, { method: 'DELETE' }),
    onSuccess: done,
    onError: failed,
  });
  const start = (item?: any) => {
      setError('');
      setEditing(item ?? { new: true });
      setForm(
        item
          ? {
              sku: item.sku,
              code: item.code,
              name: item.name,
              brand: item.brand ?? '',
              specification: item.specification ?? '',
              address: item.address ?? '',
              unit_id: item.unit_id,
            }
          : {}
      );
    },
    pending = save.isPending || stop.isPending;
  return (
    <>
      <header>
        <div>
          <h1>Danh mục</h1>
          <p>Kho, sản phẩm và đơn vị tính</p>
        </div>
        {canManage && (
          <button className="primary" onClick={() => start()}>
            <Plus />
            Thêm mới
          </button>
        )}
      </header>
      <div className="tabs">
        {(
          [
            ['products', 'Sản phẩm'],
            ['warehouses', 'Kho'],
            ['units', 'Đơn vị tính'],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            className={kind === value ? 'active' : ''}
            onClick={() => {
              setKind(value);
              setEditing(null);
              setError('');
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {error && <div className="alert">{error}</div>}
      {editing && (
        <form
          className="panel form"
          onSubmit={(event) => {
            event.preventDefault();
            setError('');
            save.mutate();
          }}
        >
          <div className="grid">
            <label>
              <span>{kind === 'products' ? 'SKU' : 'Mã'}</span>
              <input
                required
                maxLength={kind === 'products' ? 50 : kind === 'warehouses' ? 30 : 20}
                value={kind === 'products' ? (form.sku ?? '') : (form.code ?? '')}
                onChange={(event) =>
                  setForm({ ...form, [kind === 'products' ? 'sku' : 'code']: event.target.value })
                }
              />
            </label>
            <label>
              <span>Tên</span>
              <input
                required
                maxLength={kind === 'products' ? 200 : kind === 'warehouses' ? 150 : 100}
                value={form.name ?? ''}
                onChange={(event) => setForm({ ...form, name: event.target.value })}
              />
            </label>
            {kind === 'products' && (
              <>
                <label>
                  <span>Nhãn hiệu</span>
                  <input
                    maxLength={100}
                    value={form.brand ?? ''}
                    onChange={(event) => setForm({ ...form, brand: event.target.value })}
                  />
                </label>
                <label>
                  <span>Quy cách</span>
                  <input
                    value={form.specification ?? ''}
                    onChange={(event) => setForm({ ...form, specification: event.target.value })}
                  />
                </label>
                <label>
                  <span>Đơn vị tính</span>
                  <select
                    required
                    value={form.unit_id ?? ''}
                    onChange={(event) => setForm({ ...form, unit_id: event.target.value })}
                  >
                    <option value="">Chọn đơn vị</option>
                    {units?.map((unit) => (
                      <option key={unit.id} value={unit.id}>
                        {unit.name}
                      </option>
                    ))}
                  </select>
                </label>
              </>
            )}
            {kind === 'warehouses' && (
              <label>
                <span>Địa chỉ</span>
                <input
                  value={form.address ?? ''}
                  onChange={(event) => setForm({ ...form, address: event.target.value })}
                />
              </label>
            )}
          </div>
          <div className="actions">
            <button type="button" disabled={pending} onClick={() => setEditing(null)}>
              Hủy
            </button>
            <button className="primary" disabled={pending}>
              {save.isPending ? 'Đang lưu…' : 'Lưu'}
            </button>
          </div>
        </form>
      )}
      <section className="panel">
        <table>
          <thead>
            <tr>
              <th>Mã</th>
              <th>Tên</th>
              <th>Thông tin</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {data?.map((item) => (
              <tr key={item.id}>
                <td>{item.sku || item.code}</td>
                <td>{item.name}</td>
                <td>{item.unit_name || item.address || '—'}</td>
                <td>
                  {canManage && (
                    <>
                      <button disabled={pending} onClick={() => start(item)}>
                        Sửa
                      </button>
                      <button
                        disabled={pending}
                        onClick={() => confirm('Ngừng sử dụng?') && stop.mutate(item.id)}
                      >
                        Ngừng dùng
                      </button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}

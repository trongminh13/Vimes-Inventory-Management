import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { api } from './api';
import { catalogPayload, type CatalogKind as Kind } from './catalogPayload';
const rank = { VIEWER: 0, WAREHOUSE_STAFF: 1, MANAGER: 2, ADMIN: 3 } as const;
export function CatalogPage({ userRole }: { userRole: keyof typeof rank }) {
  const [kind, setKind] = useState<Kind>('products'),
    [editing, setEditing] = useState<any>(null),
    [form, setForm] = useState<any>({}),
    [error, setError] = useState(''),
    [confirmingId, setConfirmingId] = useState<string | null>(null);
  const qc = useQueryClient(),
    canManage = rank[userRole] >= rank.MANAGER;
  const {
    data,
    isLoading,
    error: loadError,
  } = useQuery<any[]>({
    queryKey: [kind],
    queryFn: () => api('/' + kind),
  });
  const { data: units, error: unitsError } = useQuery<any[]>({
    queryKey: ['units'],
    queryFn: () => api('/units'),
  });
  const done = () => {
      setEditing(null);
      setForm({});
      setError('');
      setConfirmingId(null);
      qc.invalidateQueries({ queryKey: [kind] });
    },
    failed = (reason: Error) => setError(reason.message);
  const save = useMutation({
    mutationFn: () =>
      api('/' + kind + (editing?.id ? '/' + editing.id : ''), {
        method: editing?.id ? 'PUT' : 'POST',
        body: JSON.stringify(catalogPayload(kind, form)),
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
      if (!item) setForm({});
      else if (kind === 'products')
        setForm({
          sku: item.sku,
          name: item.name,
          brand: item.brand ?? '',
          specification: item.specification ?? '',
          unit_id: item.unit_id,
        });
      else if (kind === 'warehouses')
        setForm({ code: item.code, name: item.name, address: item.address ?? '' });
      else setForm({ code: item.code, name: item.name });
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
      {(error || loadError || (kind === 'products' && unitsError)) && (
        <div className="alert">
          {error || (loadError as Error)?.message || (unitsError as Error)?.message}
        </div>
      )}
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
        {isLoading && <div className="empty">Đang tải danh mục…</div>}
        {!isLoading && !loadError && !data?.length && (
          <div className="empty">Danh mục chưa có dữ liệu.</div>
        )}
        <table>
          <thead>
            <tr>
              <th>Mã</th>
              <th>Tên</th>
              {kind !== 'units' && <th>{kind === 'products' ? 'Đơn vị tính' : 'Địa chỉ'}</th>}
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {data?.map((item) => (
              <tr key={item.id}>
                <td>{item.sku || item.code}</td>
                <td>{item.name}</td>
                {kind !== 'units' && (
                  <td>
                    {kind === 'products'
                      ? item.unit_name || 'Chưa cập nhật'
                      : item.address || 'Chưa cập nhật'}
                  </td>
                )}
                <td>
                  {canManage && (
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button disabled={pending} onClick={() => start(item)}>
                        Sửa
                      </button>
                      {confirmingId === item.id ? (
                        <span className="inline-confirm" role="status">
                          Xác nhận ngừng dùng?
                          <button
                            className="danger"
                            disabled={pending}
                            onClick={() => stop.mutate(item.id)}
                          >
                            {stop.isPending ? 'Đang xử lý…' : 'Xác nhận'}
                          </button>
                          <button disabled={pending} onClick={() => setConfirmingId(null)}>
                            Hủy
                          </button>
                        </span>
                      ) : (
                        <button disabled={pending} onClick={() => setConfirmingId(item.id)}>
                          Ngừng dùng
                        </button>
                      )}
                    </div>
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

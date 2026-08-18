import { createContext, useContext, useEffect, useState } from 'react';
import { NavLink, Route, Routes, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Boxes, ClipboardList, LogOut, Package, Plus, Warehouse } from 'lucide-react';
import { api, dateVN, money } from './api';
import { ReceiptFormNew } from './ReceiptForm';
import { CatalogPage } from './CatalogPage';
type User = {
  id: string;
  username: string;
  displayName: string;
  role: 'VIEWER' | 'WAREHOUSE_STAFF' | 'MANAGER' | 'ADMIN';
};
type Product = {
  id: string;
  sku: string;
  name: string;
  brand?: string;
  specification?: string;
  unit_name: string;
};
type Wh = { id: string; code: string; name: string };
const UserCtx = createContext<User>(null!);
const rank = { VIEWER: 0, WAREHOUSE_STAFF: 1, MANAGER: 2, ADMIN: 3 };
const can = (u: User, r: keyof typeof rank) => rank[u.role] >= rank[r];
const badge = (s: string) => (
  <span className={'badge ' + s.toLowerCase()}>
    {s === 'DRAFT' ? 'Nháp' : s === 'COMPLETED' ? 'Hoàn tất' : 'Đã hủy'}
  </span>
);
function Header({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children?: any;
}) {
  return (
    <header>
      <div>
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </div>
      {children}
    </header>
  );
}
function Field({ label, children }: { label: string; children: any }) {
  return (
    <label>
      <span>{label}</span>
      {children}
    </label>
  );
}
function Layout() {
  const u = useContext(UserCtx),
    qc = useQueryClient();
  const out = useMutation({
    mutationFn: () => api('/auth/logout', { method: 'POST' }),
    onSuccess: () => qc.setQueryData(['me'], null),
  });
  return (
    <div className="shell">
      <aside>
        <div className="brand">
          <Boxes /> VIMES
        </div>
        <small>
          {u.displayName} · {u.role}
        </small>
        <nav>
          <NavLink to="/">
            <ClipboardList /> Phiếu nhập
          </NavLink>
          <NavLink to="/inventory">
            <Warehouse /> Tồn kho
          </NavLink>
          <NavLink to="/catalog">
            <Package /> Danh mục
          </NavLink>
          <button onClick={() => out.mutate()}>
            <LogOut /> Đăng xuất
          </button>
        </nav>
      </aside>
      <main>
        <Routes>
          <Route path="/" element={<Receipts />} />
          <Route path="/receipts/new" element={<ReceiptFormNew />} />
          <Route path="/receipts/:id/edit" element={<ReceiptFormNew />} />
          <Route path="/receipts/:id" element={<ReceiptDetail />} />
          <Route path="/inventory" element={<Inventory />} />
          <Route path="/catalog" element={<CatalogPage userRole={u.role} />} />
        </Routes>
      </main>
    </div>
  );
}
function Login() {
  const qc = useQueryClient();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [e, setE] = useState('');
  const m = useMutation({
    mutationFn: () =>
      api('/auth/login', { method: 'POST', body: JSON.stringify({ username, password }) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['me'] }),
    onError: (x: Error) => setE(x.message),
  });
  return (
    <div className="login">
      <form
        className="panel"
        onSubmit={(x) => {
          x.preventDefault();
          m.mutate();
        }}
      >
        <h1>VIMES</h1>
        <p>Quản lý nhập kho</p>
        {e && <div className="alert">{e}</div>}
        <Field label="Tên đăng nhập">
          <input value={username} onChange={(x) => setUsername(x.target.value)} required />
        </Field>
        <Field label="Mật khẩu">
          <input
            type="password"
            value={password}
            onChange={(x) => setPassword(x.target.value)}
            required
          />
        </Field>
        <button className="primary">Đăng nhập</button>
      </form>
    </div>
  );
}
function Receipts() {
  const u = useContext(UserCtx),
    nav = useNavigate();
  const [q, setQ] = useState(''),
    [status, setStatus] = useState('');
  const { data }: any = useQuery({
    queryKey: ['receipts', q, status],
    queryFn: () => api(`/receipts?search=${encodeURIComponent(q)}&status=${status}`),
  });
  return (
    <>
      <Header title="Phiếu nhập kho" subtitle="Theo dõi chứng từ nhập và tồn kho">
        {can(u, 'WAREHOUSE_STAFF') && (
          <button className="primary" onClick={() => nav('/receipts/new')}>
            <Plus />
            Tạo phiếu
          </button>
        )}
      </Header>
      <section className="panel">
        <div className="filters">
          <input
            placeholder="Tìm số phiếu, người giao…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Tất cả</option>
            <option value="DRAFT">Nháp</option>
            <option value="COMPLETED">Hoàn tất</option>
            <option value="CANCELLED">Đã hủy</option>
          </select>
        </div>
        <table>
          <thead>
            <tr>
              <th>Số phiếu</th>
              <th>Ngày</th>
              <th>Kho</th>
              <th>Người giao</th>
              <th>Tổng tiền</th>
              <th>Trạng thái</th>
            </tr>
          </thead>
          <tbody>
            {data?.data?.map((r: any) => (
              <tr key={r.id} onClick={() => nav('/receipts/' + r.id)}>
                <td className="strong">{r.receipt_no}</td>
                <td>{dateVN(r.receipt_date)}</td>
                <td>{r.warehouse_name}</td>
                <td>{r.deliverer_name || '—'}</td>
                <td>{money(r.total_amount)}</td>
                <td>{badge(r.status)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}
const blank = () => ({
  receiptDate: new Date().toISOString().slice(0, 10),
  organization: 'VIMES',
  department: 'Kho',
  debitAccount: '156',
  creditAccount: '331',
  delivererName: '',
  invoiceNumber: '',
  invoiceDate: null as string | null,
  invoiceIssuer: '',
  reason: 'Nhập hàng',
  warehouseId: '',
  location: '',
  originalDocumentCount: 0,
  warehouseKeeperName: '',
  chiefAccountantName: '',
  items: [{ productId: '', documentQty: '1', actualQty: '1', unitPrice: '0' }],
});
function ReceiptForm() {
  const { id } = useParams(),
    nav = useNavigate();
  const [p, setP] = useState<any>(blank()),
    [err, setErr] = useState('');
  const { data: products } = useQuery({
    queryKey: ['products'],
    queryFn: () => api<Product[]>('/products'),
  });
  const { data: wh } = useQuery({
    queryKey: ['warehouses'],
    queryFn: () => api<Wh[]>('/warehouses'),
  });
  const { data: old }: any = useQuery({
    queryKey: ['receipt', id],
    queryFn: () => api('/receipts/' + id),
    enabled: !!id,
  });
  useEffect(() => {
    if (old)
      setP({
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
        items: old.items.map((x: any) => ({
          productId: x.product_id,
          documentQty: x.document_qty,
          actualQty: x.actual_qty,
          unitPrice: x.unit_price,
        })),
      });
  }, [old]);
  const save = useMutation({
    mutationFn: () =>
      api(id ? '/receipts/' + id : '/receipts', {
        method: id ? 'PUT' : 'POST',
        body: JSON.stringify(p),
      }),
    onSuccess: (r: any) => nav('/receipts/' + r.id),
    onError: (e: Error) => setErr(e.message),
  });
  const set = (k: string, v: any) => setP({ ...p, [k]: v }),
    item = (i: number, k: string, v: string) =>
      setP({ ...p, items: p.items.map((x: any, n: number) => (n === i ? { ...x, [k]: v } : x)) });
  return (
    <>
      <Header
        title={id ? 'Sửa phiếu nháp' : 'Tạo phiếu nhập'}
        subtitle="Thông tin theo Mẫu số 01-VT"
      />
      <form
        className="panel form"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        {err && <div className="alert">{err}</div>}
        <div className="grid">
          {[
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
          ].map(([l, k, t]) => (
            <Field key={k} label={l}>
              <input
                type={t}
                value={p[k] ?? ''}
                onChange={(e) => set(k, t === 'number' ? Number(e.target.value) : e.target.value)}
              />
            </Field>
          ))}
          <Field label="Kho nhập">
            <select
              required
              value={p.warehouseId}
              onChange={(e) => set('warehouseId', e.target.value)}
            >
              <option value="">Chọn kho</option>
              {wh?.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.code} — {x.name}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <div className="section-title">
          <h2>Hàng hóa</h2>
          <button
            type="button"
            onClick={() =>
              setP({
                ...p,
                items: [
                  ...p.items,
                  { productId: '', documentQty: '1', actualQty: '1', unitPrice: '0' },
                ],
              })
            }
          >
            <Plus />
            Thêm dòng
          </button>
        </div>
        {p.items.map((x: any, i: number) => (
          <div className="item" key={i}>
            <b>{i + 1}</b>
            <select
              value={x.productId}
              onChange={(e) => item(i, 'productId', e.target.value)}
              required
            >
              <option value="">Chọn sản phẩm</option>
              {products?.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.sku} — {v.name}
                </option>
              ))}
            </select>
            {['documentQty', 'actualQty', 'unitPrice'].map((k) => (
              <input
                key={k}
                type="number"
                step={k === 'unitPrice' ? '.01' : '.001'}
                value={x[k]}
                onChange={(e) => item(i, k, e.target.value)}
              />
            ))}
            <strong>{money(Number(x.actualQty) * Number(x.unitPrice))}</strong>
            {p.items.length > 1 && (
              <button
                type="button"
                onClick={() =>
                  setP({ ...p, items: p.items.filter((_: any, n: number) => n !== i) })
                }
              >
                Xóa
              </button>
            )}
          </div>
        ))}
        <div className="actions">
          <button type="button" onClick={() => nav(-1)}>
            Quay lại
          </button>
          <button className="primary">{id ? 'Lưu thay đổi' : 'Lưu phiếu nháp'}</button>
        </div>
      </form>
    </>
  );
}
function ReceiptDetail() {
  const u = useContext(UserCtx),
    { id } = useParams(),
    nav = useNavigate(),
    qc = useQueryClient();
  const { data: r }: any = useQuery({
    queryKey: ['receipt', id],
    queryFn: () => api('/receipts/' + id),
  });
  const act = useMutation({
    mutationFn: (a: string) => api(`/receipts/${id}/${a}`, { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['receipt', id] }),
  });
  const del = useMutation({
    mutationFn: () => api('/receipts/' + id, { method: 'DELETE' }),
    onSuccess: () => nav('/'),
  });
  if (!r) return <p>Đang tải…</p>;
  return (
    <>
      <Header title={r.receipt_no} subtitle={r.reason}>
        <div className="actions">
          {r.status === 'DRAFT' && can(u, 'WAREHOUSE_STAFF') && (
            <>
              <button onClick={() => nav(`/receipts/${id}/edit`)}>Sửa</button>
              <button onClick={() => confirm('Xóa phiếu?') && del.mutate()}>Xóa</button>
            </>
          )}
          {r.status === 'DRAFT' && can(u, 'MANAGER') && (
            <button className="primary" onClick={() => act.mutate('complete')}>
              Hoàn tất
            </button>
          )}
          {r.status === 'COMPLETED' && can(u, 'MANAGER') && (
            <button className="danger" onClick={() => act.mutate('cancel')}>
              Hủy phiếu
            </button>
          )}
        </div>
      </Header>
      <section className="panel">
        {badge(r.status)}
        <div className="summary">
          <b>{r.warehouse_name}</b>
          <span>{r.deliverer_name || '—'}</span>
          <span>{r.invoice_number || 'Không có hóa đơn'}</span>
          <span>{r.creator_name || '—'}</span>
        </div>
        <div className="receipt-table">
          <table>
            <thead>
              <tr>
                <th>STT</th>
                <th>Sản phẩm</th>
                <th>Đơn vị</th>
                <th>Theo chứng từ</th>
                <th>Thực nhập</th>
                <th>Đơn giá</th>
                <th>Thành tiền</th>
              </tr>
            </thead>
            <tbody>
              {r.items.map((x: any) => (
                <tr key={x.id}>
                  <td>{x.line_no}</td>
                  <td>
                    {x.sku_snapshot} — {x.name_snapshot}
                  </td>
                  <td>{x.unit_snapshot}</td>
                  <td>{x.document_qty}</td>
                  <td>{x.actual_qty}</td>
                  <td>{money(x.unit_price)}</td>
                  <td>{money(x.line_total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="total">
          <div>
            <small>Tổng số tiền</small>
            <strong>{money(r.total_amount)}</strong>
            <small>{r.amount_in_words}</small>
          </div>
        </div>
        <h2>Lịch sử</h2>
        {r.audit?.map((a: any) => (
          <p key={a.created_at}>
            {dateVN(a.created_at)} · {a.action} · {a.actor_name || 'Hệ thống'}
          </p>
        ))}
      </section>
    </>
  );
}
function Inventory() {
  const { data }: any = useQuery({ queryKey: ['inventory'], queryFn: () => api('/inventory') });
  const { data: mov }: any = useQuery({
    queryKey: ['movements'],
    queryFn: () => api('/inventory/movements'),
  });
  return (
    <>
      <Header title="Tồn kho" subtitle="Số dư và lịch sử biến động" />
      <section className="panel">
        <table>
          <tbody>
            {data?.map((x: any) => (
              <tr key={x.warehouse_id + x.product_id}>
                <td>{x.warehouse_name}</td>
                <td>
                  {x.sku} — {x.product_name}
                </td>
                <td className="stock">
                  {x.quantity} {x.unit_name}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <h2>Biến động gần đây</h2>
        {mov?.map((x: any) => (
          <p key={x.id}>
            {x.receipt_no} · {x.product_name} · {x.quantity_delta}
          </p>
        ))}
      </section>
    </>
  );
}
function Catalog() {
  const u = useContext(UserCtx),
    [kind, setKind] = useState('products'),
    [editing, setEditing] = useState<any>(null),
    [form, setForm] = useState<any>({});
  const qc = useQueryClient();
  const { data }: any = useQuery({ queryKey: [kind], queryFn: () => api('/' + kind) });
  const { data: units }: any = useQuery({ queryKey: ['units'], queryFn: () => api('/units') });
  const done = () => {
    setEditing(null);
    setForm({});
    qc.invalidateQueries({ queryKey: [kind] });
  };
  const save = useMutation({
    mutationFn: () =>
      api('/' + kind + (editing ? '/' + editing.id : ''), {
        method: editing ? 'PUT' : 'POST',
        body: JSON.stringify(form),
      }),
    onSuccess: done,
  });
  const stop = useMutation({
    mutationFn: (id: string) => api('/' + kind + '/' + id, { method: 'DELETE' }),
    onSuccess: done,
  });
  const start = (x?: any) => {
    setEditing(x ?? { new: true });
    setForm(
      x
        ? {
            sku: x.sku,
            code: x.code,
            name: x.name,
            brand: x.brand ?? '',
            specification: x.specification ?? '',
            address: x.address ?? '',
            unit_id: x.unit_id,
          }
        : {}
    );
  };
  return (
    <>
      <Header title="Danh mục" subtitle="Kho, sản phẩm và đơn vị tính">
        {can(u, 'MANAGER') && (
          <button className="primary" onClick={() => start()}>
            <Plus />
            Thêm mới
          </button>
        )}
      </Header>
      <div className="tabs">
        {[
          ['products', 'Sản phẩm'],
          ['warehouses', 'Kho'],
          ['units', 'Đơn vị tính'],
        ].map((x) => (
          <button
            key={x[0]}
            className={kind === x[0] ? 'active' : ''}
            onClick={() => {
              setKind(x[0]);
              setEditing(null);
            }}
          >
            {x[1]}
          </button>
        ))}
      </div>
      {editing && (
        <form
          className="panel form"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          <div className="grid">
            <Field label={kind === 'products' ? 'SKU' : 'Mã'}>
              <input
                required
                value={kind === 'products' ? (form.sku ?? '') : (form.code ?? '')}
                onChange={(e) =>
                  setForm({ ...form, [kind === 'products' ? 'sku' : 'code']: e.target.value })
                }
              />
            </Field>
            <Field label="Tên">
              <input
                required
                value={form.name ?? ''}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </Field>
            {kind === 'products' && (
              <>
                <Field label="Nhãn hiệu">
                  <input
                    value={form.brand ?? ''}
                    onChange={(e) => setForm({ ...form, brand: e.target.value })}
                  />
                </Field>
                <Field label="Quy cách">
                  <input
                    value={form.specification ?? ''}
                    onChange={(e) => setForm({ ...form, specification: e.target.value })}
                  />
                </Field>
                <Field label="Đơn vị tính">
                  <select
                    required
                    value={form.unit_id ?? ''}
                    onChange={(e) => setForm({ ...form, unit_id: e.target.value })}
                  >
                    <option value="">Chọn đơn vị</option>
                    {units?.map((x: any) => (
                      <option key={x.id} value={x.id}>
                        {x.name}
                      </option>
                    ))}
                  </select>
                </Field>
              </>
            )}
            {kind === 'warehouses' && (
              <Field label="Địa chỉ">
                <input
                  value={form.address ?? ''}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                />
              </Field>
            )}
          </div>
          <div className="actions">
            <button type="button" onClick={() => setEditing(null)}>
              Hủy
            </button>
            <button className="primary">Lưu</button>
          </div>
        </form>
      )}
      <section className="panel">
        <table>
          <tbody>
            {data?.map((x: any) => (
              <tr key={x.id}>
                <td>{x.sku || x.code}</td>
                <td>{x.name}</td>
                <td>{x.unit_name || x.address || '—'}</td>
                <td>
                  {can(u, 'MANAGER') && (
                    <>
                      <button onClick={() => start(x)}>Sửa</button>
                      <button onClick={() => confirm('Ngừng sử dụng?') && stop.mutate(x.id)}>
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
function App() {
  const { data, error, isLoading } = useQuery({
    queryKey: ['me'],
    queryFn: () => api<{ user: User }>('/auth/me'),
    retry: false,
  });
  if (isLoading) return <div className="empty">Đang kiểm tra phiên…</div>;
  return error || !data ? (
    <Login />
  ) : (
    <UserCtx.Provider value={data.user}>
      <Layout />
    </UserCtx.Provider>
  );
}
export default App;

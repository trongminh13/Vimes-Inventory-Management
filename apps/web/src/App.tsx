import { createContext, useContext, useEffect, useState } from 'react';
import { NavLink, Route, Routes, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Boxes, ClipboardList, LoaderCircle, LogOut, Package, Plus, Warehouse } from 'lucide-react';
import { api, dateVN, money } from './api';
import { ReceiptForm } from './ReceiptForm';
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
          <Route path="/receipts/new" element={<ReceiptForm />} />
          <Route path="/receipts/:id/edit" element={<ReceiptForm />} />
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
          if (m.isPending) return;
          setE('');
          m.mutate();
        }}
      >
        <h1>VIMES</h1>
        <p>Quản lý nhập kho</p>
        {e && (
          <div className="alert login-error" role="alert" aria-live="polite">
            {e}
          </div>
        )}
        <Field label="Tên đăng nhập">
          <input
            autoComplete="username"
            value={username}
            disabled={m.isPending}
            onChange={(x) => {
              setUsername(x.target.value);
              if (e) setE('');
            }}
            required
          />
        </Field>
        <Field label="Mật khẩu">
          <input
            type="password"
            autoComplete="current-password"
            value={password}
            disabled={m.isPending}
            onChange={(x) => {
              setPassword(x.target.value);
              if (e) setE('');
            }}
            required
          />
        </Field>
        <button className="primary login-submit" disabled={m.isPending}>
          {m.isPending && <LoaderCircle className="spinner" />}
          {m.isPending ? 'Đang đăng nhập…' : 'Đăng nhập'}
        </button>
      </form>
    </div>
  );
}
function Receipts() {
  const u = useContext(UserCtx),
    nav = useNavigate();
  const [q, setQ] = useState(''),
    [status, setStatus] = useState('');
  const { data, isLoading, error }: any = useQuery({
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
        {error && <div className="alert">{error.message}</div>}
        {isLoading ? (
          <div className="empty">Đang tải danh sách phiếu…</div>
        ) : !data?.data?.length ? (
          <div className="empty">Chưa có phiếu nhập phù hợp.</div>
        ) : (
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
                  <td>{r.deliverer_name || 'Chưa cập nhật'}</td>
                  <td>{money(r.total_amount)}</td>
                  <td>{badge(r.status)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}
function ReceiptDetail() {
  const u = useContext(UserCtx),
    { id } = useParams(),
    nav = useNavigate(),
    qc = useQueryClient();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [actionError, setActionError] = useState('');
  const {
    data: r,
    isLoading,
    error,
  }: any = useQuery({
    queryKey: ['receipt', id],
    queryFn: () => api('/receipts/' + id),
  });
  const act = useMutation({
    mutationFn: (a: string) => api(`/receipts/${id}/${a}`, { method: 'POST' }),
    onSuccess: async () => {
      setActionError('');
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['receipt', id] }),
        qc.invalidateQueries({ queryKey: ['receipts'] }),
        qc.invalidateQueries({ queryKey: ['inventory'] }),
        qc.invalidateQueries({ queryKey: ['movements'] }),
      ]);
    },
    onError: (reason: Error) => setActionError(reason.message),
  });
  const del = useMutation({
    mutationFn: () => api('/receipts/' + id, { method: 'DELETE' }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['receipts'] });
      nav('/');
    },
  });
  if (isLoading) return <div className="empty">Đang tải phiếu…</div>;
  if (error) return <div className="alert">{error.message}</div>;
  if (!r) return <div className="empty">Không tìm thấy phiếu.</div>;
  return (
    <>
      <Header title={r.receipt_no} subtitle={r.reason}>
        <div className="actions">
          {r.status === 'DRAFT' && can(u, 'WAREHOUSE_STAFF') && (
            <>
              <button onClick={() => nav(`/receipts/${id}/edit`)}>Sửa</button>
              {confirmDelete ? (
                <span className="inline-confirm" role="status">
                  Xóa phiếu nháp này?
                  <button className="danger" disabled={del.isPending} onClick={() => del.mutate()}>
                    {del.isPending ? 'Đang xóa…' : 'Xác nhận'}
                  </button>
                  <button disabled={del.isPending} onClick={() => setConfirmDelete(false)}>
                    Hủy
                  </button>
                </span>
              ) : (
                <button className="danger-text" onClick={() => setConfirmDelete(true)}>
                  Xóa
                </button>
              )}
            </>
          )}
          {r.status === 'DRAFT' && can(u, 'MANAGER') && (
            <button
              className="primary"
              disabled={act.isPending}
              onClick={() => act.mutate('complete')}
            >
              {act.isPending ? 'Đang xử lý…' : 'Hoàn tất'}
            </button>
          )}
          {r.status === 'COMPLETED' && can(u, 'MANAGER') && (
            <button
              className="danger"
              disabled={act.isPending}
              onClick={() => act.mutate('cancel')}
            >
              {act.isPending ? 'Đang xử lý…' : 'Hủy phiếu'}
            </button>
          )}
        </div>
      </Header>
      {actionError && <div className="alert">{actionError}</div>}
      <section className="panel">
        {badge(r.status)}
        <div className="summary">
          <div>
            <small>Kho nhập</small>
            <b>{r.warehouse_name}</b>
          </div>
          <div>
            <small>Người giao hàng</small>
            <span>{r.deliverer_name || 'Chưa cập nhật'}</span>
          </div>
          <div>
            <small>Số hóa đơn</small>
            <span>{r.invoice_number || 'Không có hóa đơn'}</span>
          </div>
          <div>
            <small>Người tạo</small>
            <span>{r.creator_name || 'Hệ thống'}</span>
          </div>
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
  const { data, isLoading, error }: any = useQuery({
    queryKey: ['inventory'],
    queryFn: () => api('/inventory'),
  });
  const {
    data: mov,
    isLoading: movementsLoading,
    error: movementsError,
  }: any = useQuery({
    queryKey: ['movements'],
    queryFn: () => api('/inventory/movements'),
  });
  return (
    <>
      <Header title="Tồn kho" subtitle="Số dư và lịch sử biến động" />
      <section className="panel">
        {(error || movementsError) && (
          <div className="alert">{error?.message || movementsError?.message}</div>
        )}
        {(isLoading || movementsLoading) && <div className="empty">Đang tải tồn kho…</div>}
        {!isLoading && !error && !data?.length && (
          <div className="empty">Chưa có số dư tồn kho.</div>
        )}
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
        {!movementsLoading && !movementsError && !mov?.length && (
          <div className="empty">Chưa có biến động kho.</div>
        )}
        <table>
          <thead>
            <tr>
              <th>Thời gian</th>
              <th>Chứng từ</th>
              <th>Kho</th>
              <th>Sản phẩm</th>
              <th style={{ textAlign: 'right' }}>Số lượng</th>
            </tr>
          </thead>
          <tbody>
            {mov?.map((x: any) => (
              <tr key={x.id}>
                <td>{new Date(x.created_at).toLocaleString('vi-VN')}</td>
                <td className="strong">{x.receipt_no}</td>
                <td>{x.warehouse_name}</td>
                <td>
                  {x.sku} — {x.product_name}
                </td>
                <td
                  style={{
                    textAlign: 'right',
                    color: Number(x.quantity_delta) > 0 ? '#126c48' : '#ba3434',
                    fontWeight: 'bold',
                  }}
                >
                  {Number(x.quantity_delta) > 0 ? '+' : ''}
                  {x.quantity_delta}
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

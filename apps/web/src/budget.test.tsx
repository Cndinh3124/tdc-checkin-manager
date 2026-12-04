import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const calls: unknown[][] = [];
let role: 'SCHOOL_ADMIN' | 'FACULTY_MANAGER' = 'SCHOOL_ADMIN';
const year = { id: 'y1', name: '2026–2027', startDate: '2000-01-01', endDate: '2999-12-31', locked: false };
const unit = { id: 'u1', name: 'Khoa CNTT', code: 'CNTT', type: 'FACULTY', isActive: true };
const exp = (o: Record<string, unknown>) => ({
  id: 'e1', code: 'ĐNC-0001', academicYearId: 'y1', unit: { id: 'u1', name: 'Khoa CNTT' }, plan: null, content: 'Mua nước uống', amount: 1_000_000,
  requesterName: 'Nguyễn Văn A', status: 'PENDING', outOfPlan: null, warning: 'NO_PLAN', approvedAt: null, approvedByName: null, cancelReason: null, createdAt: '2026-11-01T00:00:00Z', ...o,
});
let expenses = [exp({}), exp({ id: 'e2', code: 'ĐNC-0002', plan: { id: 'p1', content: 'Hội thao', amount: 5_000_000 }, warning: null })];
let catalog = [{ id: 's1', title: 'TM. BTV ĐOÀN TRƯỜNG\nBÍ THƯ', name: 'Tô Thanh My', sortOrder: 1 }, { id: 's2', title: 'Phụ trách tài chính', name: 'Lê Thị Kim Thanh', sortOrder: 2 }, { id: 's3', title: 'Phó Bí thư', name: 'Trần Văn Bình', sortOrder: 3 }];
const plans = [{ id: 'p1', academicYearId: 'y1', unit: { id: 'u1', name: 'Khoa CNTT' }, content: 'Hội thao', amount: 5_000_000, approvedAmount: 4_000_000, pendingAmount: 0, remaining: 1_000_000 }];

vi.mock('./api', async (orig) => ({
  ...(await orig<typeof import('./api')>()),
  api: (...a: unknown[]) => {
    calls.push(a);
    const path = String(a[1]);
    if (path.startsWith('/admin/academic-years')) return Promise.resolve([year]);
    if (path.startsWith('/admin/units')) return Promise.resolve({ items: [unit], total: 1, page: 1, limit: 100 });
    if (path === '/admin/budget/signers' && a[0] === 'GET') return Promise.resolve({ items: catalog });
    if (path.startsWith('/admin/budget/plans')) return Promise.resolve({ items: plans, total: 1 });
    if (path.startsWith('/admin/budget/expenses') && a[0] === 'GET') return Promise.resolve({ items: expenses, total: expenses.length, page: 1, limit: 20, totalAmount: 0 });
    return Promise.resolve({});
  },
}));
vi.mock('./auth', () => ({ useAuth: () => ({ user: { role, unitId: 'u1', fullName: 'Trần Thị B' } }) }));
const { BudgetExpenses } = await import('./pages/budget/BudgetExpenses');
const { BudgetSigners } = await import('./pages/budget/BudgetSigners');
const { PieChart } = await import('./components/PieChart');

describe('Bieu do tron Doan - Hoi phi', () => {
  it('hien ty le da chi; chua co du tru thi hien gach ngang; vuot 100% thi bao vuot', () => {
    const { rerender } = render(<PieChart ratio={0.333} label="x" />);
    expect(screen.getByText('33.3%')).toBeInTheDocument();
    rerender(<PieChart ratio={null} label="x" />);
    expect(screen.getByText('—')).toBeInTheDocument();
    rerender(<PieChart ratio={1.5} label="x" />);
    expect(screen.getByText('150%')).toBeInTheDocument();
    expect(screen.getByText('vượt dự trù')).toBeInTheDocument();
  });
});

describe('Man De nghi chi', () => {
  beforeEach(() => {
    calls.length = 0; role = 'SCHOOL_ADMIN';
    expenses = [exp({}), exp({ id: 'e2', code: 'ĐNC-0002', plan: { id: 'p1', content: 'Hội thao', amount: 5_000_000 }, warning: null })];
  });

  it('Doan truong thay nut Duyet; lenh khong co du tru hien canh bao truoc khi duyet va goi API duyet', async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><BudgetExpenses /></MemoryRouter>);
    expect(await screen.findAllByRole('button', { name: 'Duyệt' })).toHaveLength(2);
    expect(screen.getAllByText('Không có dự trù').length).toBeGreaterThan(0);
    await user.click(screen.getAllByRole('button', { name: 'Duyệt' })[0]);
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Chi ngoài kế hoạch');
    await user.click(within(dialog).getByRole('button', { name: 'Duyệt' }));
    await waitFor(() => expect(calls.some((c) => c[0] === 'POST' && c[1] === '/admin/budget/expenses/e1/approve')).toBe(true));
  });

  it('duyet: nguoi ky chon san theo danh muc, bot / them nguoi cho tung phieu roi gui kem khi duyet', async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><BudgetExpenses /></MemoryRouter>);
    await user.click((await screen.findAllByRole('button', { name: 'Duyệt' }))[0]);
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByDisplayValue('Tô Thanh My')).toBeInTheDocument();
    expect(within(dialog).getByDisplayValue('Lê Thị Kim Thanh')).toBeInTheDocument();
    expect(within(dialog).getByDisplayValue('Trần Văn Bình')).toBeInTheDocument();
    expect(within(dialog).queryByLabelText('Thêm từ danh sách người ký')).not.toBeInTheDocument(); // ca danh muc da duoc chon
    // bot nguoi cuoi roi them lai tu danh muc, them mot nguoi go tay
    await user.click(within(dialog).getByRole('button', { name: 'Bỏ người ký 3' }));
    expect(within(dialog).queryByDisplayValue('Trần Văn Bình')).not.toBeInTheDocument();
    await user.selectOptions(within(dialog).getByLabelText('Thêm từ danh sách người ký'), 's3');
    expect(within(dialog).getByDisplayValue('Trần Văn Bình')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: '+ Thêm người khác' }));
    await user.type(within(dialog).getByLabelText('Chức danh 4'), 'Kế toán');
    await user.type(within(dialog).getByLabelText('Họ tên 4'), 'Võ Thị Kế');
    // bo nguoi dau tien (nghi viec)
    await user.click(within(dialog).getByRole('button', { name: 'Bỏ người ký 1' }));
    await user.click(within(dialog).getByRole('button', { name: 'Duyệt' }));
    await waitFor(() => expect(calls.some((c) => c[0] === 'POST' && c[1] === '/admin/budget/expenses/e1/approve')).toBe(true));
    const body = calls.find((c) => c[0] === 'POST' && c[1] === '/admin/budget/expenses/e1/approve')![2] as { signers: Array<{ name: string }> };
    expect(body.signers.map((s) => s.name)).toEqual(['Lê Thị Kim Thanh', 'Trần Văn Bình', 'Võ Thị Kế']);
  });

  it('khong bo het nguoi ky: nut Bo bi khoa khi chi con mot nguoi; toi da 5 nguoi', async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><BudgetExpenses /></MemoryRouter>);
    await user.click((await screen.findAllByRole('button', { name: 'Duyệt' }))[0]);
    const dialog = await screen.findByRole('dialog');
    await within(dialog).findByDisplayValue('Tô Thanh My');
    await user.click(within(dialog).getByRole('button', { name: 'Bỏ người ký 1' }));
    await user.click(within(dialog).getByRole('button', { name: 'Bỏ người ký 1' }));
    expect(within(dialog).getByRole('button', { name: 'Bỏ người ký 1' })).toBeDisabled();
    for (let i = 0; i < 4; i++) await user.click(within(dialog).getByRole('button', { name: '+ Thêm người khác' }));
    expect(within(dialog).getByRole('button', { name: '+ Thêm người khác' })).toBeDisabled();
    expect(within(dialog).getByText('Tối đa 5 người ký.')).toBeInTheDocument();
  });

  it('phieu da duyet: Doan truong co nut Nguoi ky de doi roi luu; khoa khong thay', async () => {
    const user = userEvent.setup();
    expenses = [exp({ id: 'e9', code: 'ĐNC-0009', status: 'APPROVED', warning: null, approvedAt: '2026-11-02T03:00:00Z', signers: [{ title: 'Quyền Bí thư', name: 'Ngô Quyền' }] })];
    render(<MemoryRouter><BudgetExpenses /></MemoryRouter>);
    await user.click(await screen.findByRole('button', { name: 'Người ký' }));
    const dialog = await screen.findByRole('dialog');
    const name = within(dialog).getByDisplayValue('Ngô Quyền');
    await user.clear(name);
    await user.type(name, 'Hà Thị Mới');
    await user.click(within(dialog).getByRole('button', { name: 'Lưu' }));
    await waitFor(() => expect(calls.some((c) => c[0] === 'PUT' && c[1] === '/admin/budget/expenses/e9/signers')).toBe(true));
    expect((calls.find((c) => c[0] === 'PUT')![2] as { signers: unknown[] }).signers).toEqual([{ title: 'Quyền Bí thư', name: 'Hà Thị Mới' }]);
  });

  it('TU CHOI: quan ly khoa khong thay nut Nguoi ky tren phieu da duyet', async () => {
    role = 'FACULTY_MANAGER';
    expenses = [exp({ id: 'e9', status: 'APPROVED', warning: null, approvedAt: '2026-11-02T03:00:00Z', signers: [] })];
    render(<MemoryRouter><BudgetExpenses /></MemoryRouter>);
    await screen.findByRole('button', { name: 'Xuất Word' });
    expect(screen.queryByRole('button', { name: 'Người ký' })).not.toBeInTheDocument();
  });

  it('TU CHOI: quan ly khoa khong thay nut Duyet nhung van sua / huy duoc de nghi cho duyet', async () => {
    role = 'FACULTY_MANAGER';
    render(<MemoryRouter><BudgetExpenses /></MemoryRouter>);
    await screen.findAllByText('Mua nước uống');
    expect(screen.queryByRole('button', { name: 'Duyệt' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Sửa' })).toHaveLength(2);
  });

  it('form lap de nghi canh bao khi khong chon du tru hoac so tien vuot phan con lai cua du tru', async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><BudgetExpenses /></MemoryRouter>);
    await user.click(await screen.findByRole('button', { name: '+ Lập đề nghị chi' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText(/Tổng tiền chi/), '500000');
    expect(within(dialog).getByRole('status')).toHaveTextContent('Không có dự trù');
    await user.selectOptions(within(dialog).getByLabelText('Liên kết dự trù'), 'p1');
    expect(within(dialog).queryByRole('status')).not.toBeInTheDocument(); // 500.000 <= con lai 1.000.000
    const amount = within(dialog).getByLabelText(/Tổng tiền chi/);
    await user.clear(amount);
    await user.type(amount, '2000000');
    expect(within(dialog).getByRole('status')).toHaveTextContent('Vượt số tiền dự trù');
  });
});

describe('Man Nguoi ky phieu', () => {
  beforeEach(() => { calls.length = 0; role = 'SCHOOL_ADMIN'; });

  it('liet ke danh muc, them nguoi ky moi (chuc danh 2 dong) va ngung dung', async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><BudgetSigners /></MemoryRouter>);
    expect(await screen.findByText('Tô Thanh My')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '+ Thêm người ký' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText(/Chức danh/), 'Kế toán');
    await user.type(within(dialog).getByLabelText('Họ tên'), 'Võ Thị Kế');
    await user.click(within(dialog).getByRole('button', { name: 'Lưu' }));
    await waitFor(() => expect(calls.some((c) => c[0] === 'POST' && c[1] === '/admin/budget/signers')).toBe(true));
    expect(calls.find((c) => c[0] === 'POST' && c[1] === '/admin/budget/signers')![2]).toEqual({ title: 'Kế toán', name: 'Võ Thị Kế' });
    await user.click(screen.getAllByRole('button', { name: 'Ngừng dùng' })[1]);
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Ngừng dùng' }));
    await waitFor(() => expect(calls.some((c) => c[0] === 'POST' && c[1] === '/admin/budget/signers/s2/deactivate')).toBe(true));
  });

  it('TU CHOI: quan ly khoa khong vao duoc man quan ly nguoi ky va khong goi API', async () => {
    role = 'FACULTY_MANAGER';
    render(<MemoryRouter><BudgetSigners /></MemoryRouter>);
    expect(await screen.findByRole('alert')).toHaveTextContent('Chỉ Đoàn trường');
    expect(calls.some((c) => String(c[1]).includes('/signers'))).toBe(false);
  });
});

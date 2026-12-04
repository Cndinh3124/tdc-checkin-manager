// Man dang nhap 2 buoc (A01) va chan bat buoc thiet lap 2FA
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const user = { id: '1', email: 'a@tdc.edu.vn', fullName: 'A', role: 'SCHOOL_ADMIN', unitId: 'u', mustChangePassword: false, twoFactorEnabled: true };
const setUser = vi.fn();
let step1: () => Promise<unknown> = async () => ({ challengeToken: 'tok' });
let step2: (...a: unknown[]) => Promise<unknown> = async () => user;
vi.mock('./api', async (orig) => ({
  ...(await orig<typeof import('./api')>()),
  login: () => step1(),
  loginTwoFactor: (...a: unknown[]) => step2(...a),
}));
vi.mock('./auth', () => ({ useAuth: () => ({ user: null, loading: false, setUser }) }));
const { Login } = await import('./pages/Login');
const { needsTwoFactorSetup } = await import('./pages/Layout');
const { ApiError } = await import('./api');

async function toStep2() {
  const u = userEvent.setup();
  render(<MemoryRouter><Login /></MemoryRouter>);
  await u.type(screen.getByLabelText('Email'), 'a@tdc.edu.vn');
  await u.type(screen.getByLabelText('Mật khẩu'), 'Mat-khau-manh-2026!');
  await u.click(screen.getByRole('button', { name: 'Đăng nhập' }));
  await screen.findByRole('heading', { name: 'Xác thực 2 bước' });
  return u;
}

describe('Dang nhap 2 buoc', () => {
  beforeEach(() => { setUser.mockClear(); step1 = async () => ({ challengeToken: 'tok' }); step2 = async () => user; });

  it('TK bat 2FA: sau mat khau hien o nhap ma 6 so, chua co phien; nhap dung -> vao he thong', async () => {
    const calls: unknown[][] = [];
    step2 = async (...a) => { calls.push(a); return user; };
    const u = await toStep2();
    expect(setUser).not.toHaveBeenCalled();
    await u.type(screen.getByLabelText('Mã 6 số'), '12ab34567'); // ky tu khong phai so bi bo, toi da 6
    expect(screen.getByLabelText('Mã 6 số')).toHaveValue('123456');
    await u.click(screen.getByRole('button', { name: 'Xác nhận' }));
    await waitFor(() => expect(setUser).toHaveBeenCalledWith(user));
    expect(calls).toEqual([['tok', { code: '123456' }]]);
  });

  it('ma sai: hien loi, xoa o nhap; chuyen sang ma khoi phuc gui recoveryCode', async () => {
    const calls: unknown[][] = [];
    step2 = async (...a) => { calls.push(a); throw new ApiError(401, 'INVALID_TWO_FACTOR_CODE', 'Mã xác thực không đúng hoặc đã dùng.'); };
    const u = await toStep2();
    await u.type(screen.getByLabelText('Mã 6 số'), '111111');
    await u.click(screen.getByRole('button', { name: 'Xác nhận' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Mã xác thực không đúng hoặc đã dùng.');
    expect(screen.getByLabelText('Mã 6 số')).toHaveValue('');
    await u.click(screen.getByRole('button', { name: /Dùng mã khôi phục/ }));
    await u.type(screen.getByLabelText('Mã khôi phục'), 'ABCDE-FGHJK');
    await u.click(screen.getByRole('button', { name: 'Xác nhận' }));
    await waitFor(() => expect(calls[1]).toEqual(['tok', { recoveryCode: 'ABCDE-FGHJK' }]));
  });

  it('phien buoc 1 het han -> ve lai man mat khau', async () => {
    step2 = async () => { throw new ApiError(401, 'CHALLENGE_EXPIRED', 'Phiên xác thực đã hết hạn, vui lòng đăng nhập lại.'); };
    const u = await toStep2();
    await u.type(screen.getByLabelText('Mã 6 số'), '111111');
    await u.click(screen.getByRole('button', { name: 'Xác nhận' }));
    expect(await screen.findByRole('heading', { name: 'Đăng nhập' })).toBeInTheDocument();
  });

  it('TK khong bat 2FA: dang nhap mot buoc nhu cu', async () => {
    step1 = async () => ({ user: { ...user, twoFactorEnabled: false } });
    const u = userEvent.setup();
    render(<MemoryRouter><Login /></MemoryRouter>);
    await u.type(screen.getByLabelText('Email'), 'a@tdc.edu.vn');
    await u.type(screen.getByLabelText('Mật khẩu'), 'Mat-khau-manh-2026!');
    await u.click(screen.getByRole('button', { name: 'Đăng nhập' }));
    await waitFor(() => expect(setUser).toHaveBeenCalled());
    expect(screen.queryByRole('heading', { name: 'Xác thực 2 bước' })).toBeNull();
  });
});

describe('needsTwoFactorSetup', () => {
  it('chi chan khi vai tro bat buoc ma chua bat', () => {
    expect(needsTwoFactorSetup({ twoFactorRequired: true, twoFactorEnabled: false })).toBe(true);
    expect(needsTwoFactorSetup({ twoFactorRequired: true, twoFactorEnabled: true })).toBe(false);
    expect(needsTwoFactorSetup({ twoFactorRequired: false, twoFactorEnabled: false })).toBe(false);
    expect(needsTwoFactorSetup({ twoFactorEnabled: false })).toBe(false);
  });
});

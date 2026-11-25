import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ACTIVITY_STATUS, ACTIVITY_STEPS, ActivityBadge, EVALUATION_LABEL, FIELD_LABEL, PARTICIPATION_GROUPS, participationText, REWARD_LABEL, vnd, WORKFLOW_LABEL } from './format';

describe('nhan hoat dong', () => {
  it('moi buoc cua tien trinh deu co nhan tieng Viet', () => {
    for (const s of ACTIVITY_STEPS) expect(ACTIVITY_STATUS[s][0]).toMatch(/\S/);
    expect(ACTIVITY_STEPS).toHaveLength(6);
  });
  it('moi hanh dong quy trinh va moi ket qua deu co nhan', () => {
    for (const a of ['SUBMIT', 'APPROVE', 'RETURN', 'SUBMIT_RESULT', 'EVALUATE', 'REWARD', 'REOPEN']) expect(WORKFLOW_LABEL[a]).toBeTruthy();
    expect(EVALUATION_LABEL.NOT_COMPLETED[1]).toBe('err');
    expect(REWARD_LABEL.REJECTED[1]).toBe('draft');
  });
  it('cac truong thuong gap khi so sanh phien ban co nhan', () => {
    for (const k of ['name', 'startAt', 'planUrl', 'links', 'coUnitIds']) expect(FIELD_LABEL[k]).toBeTruthy();
  });
  it('vnd: null la gach ngang, so co dau phan cach', () => {
    expect(vnd(null)).toBe('—');
    expect(vnd(0)).toBe('0 đ');
    expect(vnd(5_000_000)).toMatch(/^5[.,\s ]000[.,\s ]000 đ$/);
  });
  it('ActivityBadge hien nhan va mau, trang thai la thi hien nguyen ma', () => {
    const { rerender } = render(<ActivityBadge status="PENDING_PLAN" />);
    expect(screen.getByText('Chờ duyệt kế hoạch').className).toContain('wait');
    rerender(<ActivityBadge status="LOCKED" />);
    expect(screen.getByText('Đã chốt').className).toContain('ok');
    rerender(<ActivityBadge status="KHONG_BIET" />);
    expect(screen.getByText('KHONG_BIET').className).toContain('draft');
  });
});

describe('hinh thuc to chuc + ma SAM', () => {
  it('co dung 5 lua chon, khop ma o API, moi ma xuat hien mot lan', () => {
    const codes = PARTICIPATION_GROUPS.flatMap((g) => g.items.map(([v]) => v));
    expect(codes).toEqual(['ONSITE_SUPPORT', 'ONSITE_ATTEND', 'ONLINE_SUPPORT', 'ONLINE_ATTEND', 'COOP_ATTEND']);
    expect(PARTICIPATION_GROUPS.find((g) => g.title.startsWith('Phối hợp'))!.items).toHaveLength(1); // phoi hop: chi co sinh vien tham gia
  });
  it('participationText: ghep cac lua chon theo thu tu co dinh, rong thi gach ngang', () => {
    expect(participationText(['ONLINE_ATTEND', 'ONSITE_SUPPORT'])).toBe('Trực tiếp - có sinh viên hỗ trợ; Online - có sinh viên tham gia');
    expect(participationText(['COOP_ATTEND'])).toBe('Phối hợp - chỉ có sinh viên tham gia');
    expect(participationText([])).toBe('—');
  });
  it('lich su thay doi co nhan cho hinh thuc, hai ma SAM va thao tac sua ma', () => {
    for (const k of ['participation', 'samActivityCode', 'samSupportCode', 'samAttendCode', 'samAttendPoints', 'samSupportPoints']) expect(FIELD_LABEL[k]).toBeTruthy();
    expect(WORKFLOW_LABEL.SAM_CODES).toBeTruthy();
  });
});

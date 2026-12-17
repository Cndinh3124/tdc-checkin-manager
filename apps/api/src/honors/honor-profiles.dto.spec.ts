// Unit test DTO ho so xet danh hieu: chuan hoa MSSV / ho ten, lien he tuy chon (SDT, email)
import 'reflect-metadata';
import { describe, expect, it } from '@jest/globals';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { CreateHonorProfileDto, UpdateHonorProfileDto } from './honor-profiles.dto';

const UNIT = '7f1c1d64-1c2b-4c55-9a51-6b6a4d4bb001';

function parse<T extends object>(cls: new () => T, body: Record<string, unknown>) {
  const dto = plainToInstance(cls, body);
  const errors = validateSync(dto, { whitelist: true, forbidNonWhitelisted: true });
  return { dto, fields: errors.map((e) => e.property) };
}

describe('CreateHonorProfileDto', () => {
  const base = { mssv: ' 24211tm 1001 ', fullName: '  Nguyễn   Văn An ', className: 'CD24TT1', facultyUnitId: UNIT };

  it('chuan hoa MSSV (in hoa, bo khoang trang) va ho ten', () => {
    const { dto, fields } = parse(CreateHonorProfileDto, base);
    expect(fields).toEqual([]);
    expect(dto).toMatchObject({ mssv: '24211TM1001', fullName: 'Nguyễn Văn An' });
  });

  it('lien he tuy chon: bo trong duoc, chuoi rong -> null', () => {
    expect(parse(CreateHonorProfileDto, base).fields).toEqual([]);
    const { dto, fields } = parse(CreateHonorProfileDto, { ...base, phone: '  ', email: '' });
    expect(fields).toEqual([]);
    expect(dto.phone).toBeNull();
    expect(dto.email).toBeNull();
  });

  it('SDT: bo dau cach / cham / gach, +84 -> 0', () => {
    expect(parse(CreateHonorProfileDto, { ...base, phone: '0912.345.678' }).dto.phone).toBe('0912345678');
    expect(parse(CreateHonorProfileDto, { ...base, phone: '+84 912 345 678' }).dto.phone).toBe('0912345678');
  });

  it('SDT / email sai -> loi dung truong', () => {
    expect(parse(CreateHonorProfileDto, { ...base, phone: '12345' }).fields).toEqual(['phone']);
    expect(parse(CreateHonorProfileDto, { ...base, phone: '09123abc78' }).fields).toEqual(['phone']);
    expect(parse(CreateHonorProfileDto, { ...base, email: 'khong-phai-email' }).fields).toEqual(['email']);
  });

  it('email viet thuong', () => {
    expect(parse(CreateHonorProfileDto, { ...base, email: ' An.NV@TDC.edu.VN ' }).dto.email).toBe('an.nv@tdc.edu.vn');
  });

  it('thieu truong bat buoc / MSSV co ky tu la / don vi khong phai UUID', () => {
    expect(parse(CreateHonorProfileDto, { ...base, fullName: 'A' }).fields).toEqual(['fullName']);
    expect(parse(CreateHonorProfileDto, { ...base, mssv: '24211-TM' }).fields).toEqual(['mssv']);
    expect(parse(CreateHonorProfileDto, { ...base, facultyUnitId: 'CNTT' }).fields).toEqual(['facultyUnitId']);
    expect(parse(CreateHonorProfileDto, { ...base, className: '' }).fields).toEqual(['className']);
  });
});

describe('UpdateHonorProfileDto', () => {
  it('moi truong deu tuy chon; null de xoa lien he', () => {
    expect(parse(UpdateHonorProfileDto, {}).fields).toEqual([]);
    const { dto, fields } = parse(UpdateHonorProfileDto, { phone: null, email: null });
    expect(fields).toEqual([]);
    expect(dto).toMatchObject({ phone: null, email: null });
  });

  it('khong nhan truong la (vd portraitFileId)', () => {
    expect(parse(UpdateHonorProfileDto, { portraitFileId: UNIT }).fields).toEqual(['portraitFileId']);
  });
});

// Unit test HonorFilesService: kiem tra anh (dung luong, magic bytes, MIME), luu, xem theo pham vi, xoa tep mo coi
import { describe, expect, it, jest } from '@jest/globals';
import { HttpException } from '@nestjs/common';
import { createHash } from 'crypto';
import { CurrentUser } from '../common/current-user';
import { HONOR_FILE_MAX_BYTES, HonorFilesService, sniffImage } from './honor-files.service';

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBPVP8 ')]);

const actor: CurrentUser = {
  id: 'u-1', email: 'cntt@tdc.edu.vn', role: 'FACULTY_MANAGER', unitId: 'unit-cntt', mustChangePassword: false, ip: '127.0.0.1',
};

function code(fn: () => unknown): string | undefined {
  try {
    fn();
  } catch (e) {
    return ((e as HttpException).getResponse() as any).code;
  }
  return undefined;
}

describe('sniffImage', () => {
  it('nhan dang JPEG, PNG, WebP theo magic bytes', () => {
    expect(sniffImage(JPEG)).toBe('image/jpeg');
    expect(sniffImage(PNG)).toBe('image/png');
    expect(sniffImage(WEBP)).toBe('image/webp');
  });

  it('tu choi file khac (GIF, PDF, text, RIFF khong phai WEBP, qua ngan)', () => {
    expect(sniffImage(Buffer.from('GIF89a......'))).toBeNull();
    expect(sniffImage(Buffer.from('%PDF-1.7 ....'))).toBeNull();
    expect(sniffImage(Buffer.from('hello world'))).toBeNull();
    expect(sniffImage(Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WAVE')]))).toBeNull();
    expect(sniffImage(Buffer.from([0xff, 0xd8]))).toBeNull();
  });
});

describe('HonorFilesService.validate', () => {
  const svc = new HonorFilesService({} as any, {} as any);

  it('nhan anh hop le, tra MIME tu magic bytes (khong theo Content-Type)', () => {
    expect(svc.validate({ buffer: PNG, size: PNG.length, mimetype: 'image/jpeg' })).toBe('image/png');
    expect(svc.validate({ buffer: WEBP, size: WEBP.length, mimetype: 'application/octet-stream' })).toBe('image/webp');
    expect(svc.validate({ buffer: JPEG, size: JPEG.length })).toBe('image/jpeg');
  });

  it('thieu file -> FILE_REQUIRED', () => {
    expect(code(() => svc.validate(undefined))).toBe('FILE_REQUIRED');
    expect(code(() => svc.validate({ buffer: Buffer.alloc(0), size: 0 }))).toBe('FILE_REQUIRED');
  });

  it('dung 500 KB thi nhan, vuot 1 byte -> FILE_TOO_LARGE', () => {
    const ok = Buffer.concat([JPEG, Buffer.alloc(HONOR_FILE_MAX_BYTES - JPEG.length)]);
    expect(svc.validate({ buffer: ok, size: ok.length })).toBe('image/jpeg');
    const big = Buffer.concat([ok, Buffer.alloc(1)]);
    expect(code(() => svc.validate({ buffer: big, size: big.length }))).toBe('FILE_TOO_LARGE');
    // size khai bao lon hon thuc te cung bi chan
    expect(code(() => svc.validate({ buffer: JPEG, size: HONOR_FILE_MAX_BYTES + 1 }))).toBe('FILE_TOO_LARGE');
  });

  it('file gia doi duoi anh -> FILE_NOT_IMAGE', () => {
    const txt = Buffer.from('<script>alert(1)</script>');
    expect(code(() => svc.validate({ buffer: txt, size: txt.length, mimetype: 'image/jpeg' }))).toBe('FILE_NOT_IMAGE');
  });

  it('anh that nhung khai bao MIME khong cho phep (vd image/svg+xml, text/html) -> FILE_NOT_IMAGE', () => {
    expect(code(() => svc.validate({ buffer: PNG, size: PNG.length, mimetype: 'image/svg+xml' }))).toBe('FILE_NOT_IMAGE');
    expect(code(() => svc.validate({ buffer: JPEG, size: JPEG.length, mimetype: 'text/html' }))).toBe('FILE_NOT_IMAGE');
  });
});

describe('HonorFilesService.store', () => {
  it('ghi vao honor_files voi duong dan do server sinh, sha256, kich thuoc that', async () => {
    const insert = jest.fn();
    const m = { getRepository: () => ({ insert }) } as any;
    const svc = new HonorFilesService({} as any, {} as any);
    const r = await svc.store(m, actor, { buffer: WEBP, size: WEBP.length }, 'profiles/24211TM1001');
    expect(r).toMatchObject({ mime: 'image/webp', sizeBytes: WEBP.length });
    expect(r.sha256).toBe(createHash('sha256').update(WEBP).digest('hex'));
    const row = insert.mock.calls[0][0] as any;
    expect(row).toMatchObject({ id: r.id, mimeType: 'image/webp', sizeBytes: WEBP.length, uploadedBy: 'u-1', data: WEBP });
    expect(row.logicalPath).toBe(`profiles/24211TM1001/${r.id}.webp`);
  });

  it('khong ghi gi khi anh khong hop le', async () => {
    const insert = jest.fn();
    const svc = new HonorFilesService({} as any, {} as any);
    const m = { getRepository: () => ({ insert }) } as any;
    await expect(svc.store(m, actor, { buffer: Buffer.from('xx'), size: 2 }, 'profiles/X')).rejects.toThrow();
    expect(insert).not.toHaveBeenCalled();
  });
});

describe('HonorFilesService.readInScope', () => {
  function setup(owners: string[], templates: number, visible: string[]) {
    const query = jest.fn(async (sql: string) =>
      sql.includes('honor_templates') ? [{ n: templates }] : owners.map((unitId) => ({ unitId })),
    );
    const getOne = jest.fn(async () => ({ mimeType: 'image/png', data: PNG }));
    const qb: any = { addSelect: () => qb, where: () => qb, getOne };
    const ds = { query, getRepository: () => ({ createQueryBuilder: () => qb }) } as any;
    const scope = { canAccessUnit: jest.fn(async (_a: CurrentUser, u: string) => visible.includes(u)) } as any;
    return { svc: new HonorFilesService(ds, scope), getOne };
  }

  it('tep cua ho so trong pham vi -> tra anh', async () => {
    const { svc } = setup(['unit-cntt'], 0, ['unit-cntt']);
    await expect(svc.readInScope(actor, 'f-1')).resolves.toEqual({ mime: 'image/png', data: PNG });
  });

  it('tep cua khoa khac -> 404, khong doc du lieu', async () => {
    const { svc, getOne } = setup(['unit-kt'], 0, ['unit-cntt']);
    await expect(svc.readInScope(actor, 'f-1')).rejects.toMatchObject({ status: 404 });
    expect(getOne).not.toHaveBeenCalled();
  });

  it('tep mo coi (khong ai dung) -> 404', async () => {
    const { svc } = setup([], 0, ['unit-cntt']);
    await expect(svc.readInScope(actor, 'f-1')).rejects.toMatchObject({ status: 404 });
  });

  it('phoi nen dung chung toan truong -> ai cung xem duoc', async () => {
    const { svc } = setup([], 1, []);
    await expect(svc.readInScope(actor, 'f-1')).resolves.toMatchObject({ mime: 'image/png' });
  });
});

describe('HonorFilesService.deleteIfUnused', () => {
  it('con duoc dung -> giu; khong ai dung -> xoa; null -> bo qua', async () => {
    const del = jest.fn();
    const mk = (n: number) => ({ query: jest.fn(async () => [{ n }]), getRepository: () => ({ delete: del }) }) as any;
    const svc = new HonorFilesService({} as any, {} as any);
    expect(await svc.deleteIfUnused(mk(1), 'f-1')).toBe(false);
    expect(del).not.toHaveBeenCalled();
    expect(await svc.deleteIfUnused(mk(0), 'f-2')).toBe(true);
    expect(del).toHaveBeenCalledWith('f-2');
    expect(await svc.deleteIfUnused(mk(0), null)).toBe(false);
  });
});

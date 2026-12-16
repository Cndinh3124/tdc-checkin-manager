// Luu tep anh cua phan he Vinh danh trong bang honor_files (MEDIUMBLOB): container api chay read_only nen khong ghi dia.
// Dung chung cho anh chan dung (CN 1), minh chung (giai doan 2), phoi nen san pham vinh danh (giai doan 4).
import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { createHash, randomUUID } from 'crypto';
import { DataSource, EntityManager } from 'typeorm';
import { CurrentUser } from '../common/current-user';
import { Err } from '../common/errors';
import { UnitScopeService } from '../common/unit-scope.service';
import { HonorFile } from './entities';

// [BM] 500 KB (512000 byte), dong bo voi web (imageCompress) va gioi han multer
export const HONOR_FILE_MAX_BYTES = 512_000;
export const HONOR_IMAGE_MIMES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type HonorImageMime = (typeof HONOR_IMAGE_MIMES)[number];

export interface UploadedImage {
  buffer: Buffer;
  size: number;
  mimetype?: string;
}

export interface StoredFile {
  id: string;
  mime: HonorImageMime;
  sizeBytes: number;
  sha256: string;
}

@Injectable()
export class HonorFilesService {
  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly scope: UnitScopeService,
  ) {}

  // kiem tra anh, tra ve MIME that (theo magic bytes). Nem 400 neu khong hop le.
  validate(file: UploadedImage | undefined): HonorImageMime {
    if (!file?.buffer?.length) throw Err.bad('FILE_REQUIRED', 'Chưa chọn ảnh.');
    if (file.size > HONOR_FILE_MAX_BYTES || file.buffer.length > HONOR_FILE_MAX_BYTES) {
      throw Err.bad('FILE_TOO_LARGE', 'Ảnh tối đa 500 KB.');
    }
    const mime = sniffImage(file.buffer);
    if (!mime) throw Err.bad('FILE_NOT_IMAGE', 'Chỉ nhận ảnh JPG, PNG hoặc WebP.');
    // [BM] Content-Type khai bao phai la anh hop le (octet-stream = trinh duyet khong khai, bo qua);
    // khong bao gio tin no thay cho magic bytes
    const declared = file.mimetype?.toLowerCase();
    if (declared && declared !== 'application/octet-stream' && !(HONOR_IMAGE_MIMES as readonly string[]).includes(declared)) {
      throw Err.bad('FILE_NOT_IMAGE', 'Chỉ nhận ảnh JPG, PNG hoặc WebP.');
    }
    return mime;
  }

  // ghi anh vao DB trong transaction cua nguoi goi; dirPath do server sinh (vd profiles/<MSSV>)
  async store(m: EntityManager, actor: CurrentUser, file: UploadedImage | undefined, dirPath: string): Promise<StoredFile> {
    const mime = this.validate(file);
    const buf = file!.buffer;
    const id = randomUUID();
    const sha256 = createHash('sha256').update(buf).digest('hex');
    await m.getRepository(HonorFile).insert({
      id,
      logicalPath: `${dirPath}/${id}.${mime.split('/')[1]}`,
      mimeType: mime,
      sizeBytes: buf.length,
      sha256,
      data: buf,
      uploadedBy: actor.id,
    });
    return { id, mime, sizeBytes: buf.length, sha256 };
  }

  async read(id: string): Promise<{ mime: string; data: Buffer }> {
    const f = await this.ds.getRepository(HonorFile).createQueryBuilder('f')
      .addSelect('f.data').where('f.id = :id', { id }).getOne();
    if (!f) throw Err.notFound('ảnh');
    return { mime: f.mimeType, data: f.data };
  }

  // [BM] xem tep qua id: chi khi tep thuoc ho so / minh chung trong pham vi don vi; tep mo coi -> 404
  async readInScope(actor: CurrentUser, id: string): Promise<{ mime: string; data: Buffer }> {
    const units: string[] = (
      await this.ds.query(
        `SELECT p.faculty_unit_id AS unitId FROM honor_profiles p WHERE p.portrait_file_id = ?
         UNION
         SELECT a.faculty_unit_id FROM honor_evidences ev
           JOIN honor_criterion_entries e ON e.id = ev.entry_id
           JOIN honor_applications a ON a.id = e.application_id
          WHERE ev.file_id = ?`,
        [id, id],
      )
    ).map((r: any) => r.unitId);
    const [{ n: tpl }] = await this.ds.query('SELECT COUNT(*) AS n FROM honor_templates WHERE bg_file_id = ?', [id]);
    let allowed = Number(tpl) > 0; // phoi nen dung chung toan truong
    for (const u of units) if (!allowed && (await this.scope.canAccessUnit(actor, u))) allowed = true;
    if (!allowed) throw Err.notFound('ảnh');
    return this.read(id);
  }

  // tep khong con ai dung (chan dung, minh chung, phoi nen) thi xoa cho nhe DB
  async deleteIfUnused(m: EntityManager, fileId: string | null): Promise<boolean> {
    if (!fileId) return false;
    const [{ n }] = await m.query(
      `SELECT (SELECT COUNT(*) FROM honor_profiles WHERE portrait_file_id = ?)
            + (SELECT COUNT(*) FROM honor_evidences WHERE file_id = ?)
            + (SELECT COUNT(*) FROM honor_templates WHERE bg_file_id = ?) AS n`,
      [fileId, fileId, fileId],
    );
    if (Number(n) > 0) return false;
    await m.getRepository(HonorFile).delete(fileId);
    return true;
  }
}

// [BM] nhan dang anh theo magic bytes, khong tin Content-Type hay duoi file
export function sniffImage(b: Buffer): HonorImageMime | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (b.length >= 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

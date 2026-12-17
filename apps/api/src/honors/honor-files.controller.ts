// /api/admin/honors/files - tra tep anh cua phan he Vinh danh (chan dung, minh chung, phoi nen) theo id.
// Khong co duong dan tinh nao toi tep: moi lan xem deu kiem pham vi don vi o HonorFilesService.
import { Controller, Get, Header, Param, ParseUUIDPipe, StreamableFile } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { CurrentUser as CurrentUserType } from '../common/current-user';
import { CurrentUser } from '../common/decorators';
import { HONOR_FILE_MAX_BYTES, HonorFilesService } from './honor-files.service';

// interceptor dung chung cho moi route nhan anh: multer giu file trong bo nho, 1 file, <= 500 KB
// (vuot gioi han -> 413 tu multer; HonorFilesService.validate con kiem lai dung luong + magic bytes)
export const HonorImageUpload = () =>
  FileInterceptor('file', { limits: { fileSize: HONOR_FILE_MAX_BYTES, files: 1 } });

// tra anh: Content-Type tu DB (da kiem magic bytes luc nhan), khong cho trinh duyet doan kieu, khong cache
export function imageResponse(f: { mime: string; data: Buffer }): StreamableFile {
  return new StreamableFile(f.data, { type: f.mime, disposition: 'inline', length: f.data.length });
}

@Controller('admin/honors/files')
export class HonorFilesController {
  constructor(private readonly files: HonorFilesService) {}

  @Get(':id')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  async get(@CurrentUser() u: CurrentUserType, @Param('id', ParseUUIDPipe) id: string) {
    return imageResponse(await this.files.readInScope(u, id));
  }
}

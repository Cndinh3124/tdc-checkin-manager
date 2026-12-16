// /api/admin/honors - ho so sinh vien xet danh hieu (Doan truong + quan ly khoa); pham vi don vi kiem tra o service
import {
  Body, Controller, Delete, Get, Header, Param, ParseUUIDPipe, Patch, Post, Put, Query, UploadedFile, UseInterceptors,
} from '@nestjs/common';
import { CurrentUser as CurrentUserType } from '../common/current-user';
import { CurrentUser } from '../common/decorators';
import {
  CheckMssvQuery, CreateHonorProfileDto, HonorProfileListQuery, HonorTitleListQuery, RegisterTitleDto, UpdateHonorProfileDto,
} from './honor-profiles.dto';
import { HonorImageUpload, imageResponse } from './honor-files.controller';
import { HonorProfilesService, UploadedImage } from './honor-profiles.service';

@Controller('admin/honors')
export class HonorProfilesController {
  constructor(private readonly profiles: HonorProfilesService) {}

  @Header('Cache-Control', 'no-store')
  @Get('profiles')
  list(@CurrentUser() u: CurrentUserType, @Query() q: HonorProfileListQuery) {
    return this.profiles.list(u, q);
  }

  @Header('Cache-Control', 'no-store')
  @Get('profiles/check-mssv')
  check(@CurrentUser() u: CurrentUserType, @Query() q: CheckMssvQuery) {
    return this.profiles.checkMssv(u, q.mssv);
  }

  @Post('profiles')
  create(@CurrentUser() u: CurrentUserType, @Body() dto: CreateHonorProfileDto) {
    return this.profiles.create(u, dto);
  }

  @Header('Cache-Control', 'no-store')
  @Get('profiles/:id')
  get(@CurrentUser() u: CurrentUserType, @Param('id', ParseUUIDPipe) id: string) {
    return this.profiles.get(u, id);
  }

  @Patch('profiles/:id')
  update(@CurrentUser() u: CurrentUserType, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateHonorProfileDto) {
    return this.profiles.update(u, id, dto);
  }

  // [NV] du lieu tham chieu chi doc tu diem danh: luot da duyet, DRL, co bat thuong
  @Header('Cache-Control', 'no-store')
  @Get('profiles/:id/reference')
  reference(@CurrentUser() u: CurrentUserType, @Param('id', ParseUUIDPipe) id: string) {
    return this.profiles.reference(u, id);
  }

  // multer giu file trong bo nho; vuot gioi han -> 413 tu multer, HonorFilesService con kiem lai
  @Put('profiles/:id/portrait')
  @UseInterceptors(HonorImageUpload())
  setPortrait(@CurrentUser() u: CurrentUserType, @Param('id', ParseUUIDPipe) id: string, @UploadedFile() file?: UploadedImage) {
    return this.profiles.setPortrait(u, id, file);
  }

  @Get('profiles/:id/portrait')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  async portrait(@CurrentUser() u: CurrentUserType, @Param('id', ParseUUIDPipe) id: string) {
    return imageResponse(await this.profiles.getPortrait(u, id));
  }

  @Post('profiles/:id/applications')
  register(@CurrentUser() u: CurrentUserType, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RegisterTitleDto) {
    return this.profiles.register(u, id, dto.titleId);
  }

  @Delete('profiles/:id/applications/:appId')
  unregister(
    @CurrentUser() u: CurrentUserType,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('appId', ParseUUIDPipe) appId: string,
  ) {
    return this.profiles.unregister(u, id, appId);
  }

  @Header('Cache-Control', 'no-store')
  @Get('titles')
  titles(@Query() q: HonorTitleListQuery) {
    return this.profiles.titles(q);
  }
}

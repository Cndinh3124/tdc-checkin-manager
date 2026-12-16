// Phan he Vinh danh - Tuyen duong: ho so sinh vien xet danh hieu (CN 1)
import { Module } from '@nestjs/common';
import { PublicModule } from '../public/public.module';
import { HonorFilesController } from './honor-files.controller';
import { HonorFilesService } from './honor-files.service';
import { HonorProfilesController } from './honor-profiles.controller';
import { HonorProfilesService } from './honor-profiles.service';

@Module({
  imports: [PublicModule],
  controllers: [HonorProfilesController, HonorFilesController],
  providers: [HonorProfilesService, HonorFilesService],
  exports: [HonorFilesService],
})
export class HonorsModule {}

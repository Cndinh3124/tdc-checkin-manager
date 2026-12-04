// @author    Cndinh3124 (Dinh Cong Nguyen)
// @project   TDC-QR-Events
// @copyright (c) 2026 Cndinh3124. All rights reserved.

import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureApp } from './app.factory';
import { loadEnv } from './config/env';

async function bootstrap() {
  const env = loadEnv(); // thieu / yeu bi mat thi throw -> khong khoi dong
  const app = await NestFactory.create(AppModule, { bodyParser: true });
  configureApp(app, env);
  app.enableShutdownHooks();
  await app.listen(env.port, env.host);
}

bootstrap().catch((e) => {
  console.error('Khong khoi dong duoc:', e.message);
  process.exit(1);
});

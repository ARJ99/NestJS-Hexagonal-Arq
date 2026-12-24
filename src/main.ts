import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks(); // lets PrismaService close its connection pool
  const port = app.get(ConfigService).get<number>('PORT') ?? 3000;
  await app.listen(port);
}
void bootstrap();

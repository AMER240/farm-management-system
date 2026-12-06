import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureApp, setupSwagger } from './app.setup';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  const config = app.get(ConfigService);
  configureApp(app, config.get<string>('CORS_ORIGIN'));
  setupSwagger(app);
  await app.listen(config.get<number>('PORT') ?? 3000);
}

void bootstrap();

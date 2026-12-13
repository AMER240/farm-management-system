import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { configureApp, setupSwagger } from './app.setup';
import { EnvironmentVariables } from './config/env.validation';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const config = app.get<ConfigService<EnvironmentVariables, true>>(ConfigService);
  configureApp(
    app,
    config.get('CORS_ORIGIN', { infer: true }),
    config.get('TRUST_PROXY', { infer: true }),
  );
  setupSwagger(app);
  await app.listen(config.get('PORT', { infer: true }));
}

void bootstrap();

import { INestApplication, ValidationPipe } from '@nestjs/common';
import helmet from 'helmet';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { TrustProxy } from './config/env.validation';

export const API_PREFIX = 'api/v1';

/** Shared HTTP setup used by main.ts and the integration tests. */
export function configureApp(
  app: INestApplication,
  corsOrigins: string[] = [],
  trustProxy: TrustProxy = false,
): void {
  // Client IP for the login rate limit. Off by default so a client cannot spoof X-Forwarded-For;
  // enable only for the reverse proxies in front of the API (TRUST_PROXY).
  (app as NestExpressApplication).set('trust proxy', trustProxy);
  // Security headers (nosniff, frame-ancestors, HSTS, ...) and no X-Powered-By banner.
  // Swagger UI needs inline styles and data: images, so the CSP allows exactly those.
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          'img-src': ["'self'", 'data:', 'https://validator.swagger.io'],
          'style-src': ["'self'", "'unsafe-inline'"],
          // Local development runs on plain HTTP; TLS is terminated by the hosting proxy.
          'upgrade-insecure-requests': null,
        },
      },
    }),
  );
  app.setGlobalPrefix(API_PREFIX, { exclude: ['health'] });
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
  );
  app.enableCors({ origin: corsOrigins.length > 0 ? corsOrigins : false, credentials: true });
  app.enableShutdownHooks();
}

export function setupSwagger(app: INestApplication): void {
  const config = new DocumentBuilder()
    .setTitle('Farm Management System API')
    .setDescription('REST API for livestock, crops, inventory, tasks and reports')
    .setVersion('0.1.0')
    .addBearerAuth()
    .build();
  SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, config));
}

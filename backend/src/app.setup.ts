import { INestApplication, ValidationPipe } from '@nestjs/common';
import helmet from 'helmet';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

export const API_PREFIX = 'api/v1';

/** Shared HTTP setup used by main.ts and the integration tests. */
export function configureApp(app: INestApplication, corsOrigins: string[] = []): void {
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

import { StandardSchemaValidationPipe, type INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

/** Shared by main.ts and the e2e tests so both run the exact same pipeline. */
export function configureApp(app: INestApplication) {
  app.setGlobalPrefix('api');
  // Payment screenshots arrive as base64 JSON (compressed in the browser to ~200 KB; capped at 1.5 MB decoded).
  (app as NestExpressApplication).useBodyParser?.('json', { limit: '2.5mb' });
  app.useGlobalPipes(new StandardSchemaValidationPipe());
  const origins = (process.env.CORS_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  app.enableCors({ origin: origins.length ? origins : false, allowedHeaders: ['Authorization', 'Content-Type', 'X-Gym-Id'] });
  // Behind a proxy the client IP arrives via X-Forwarded-For. Locally (Vite proxy / tunnel) that's loopback;
  // on Render set TRUST_PROXY=true, otherwise every visitor shares one rate-limit bucket.
  const trust = process.env.TRUST_PROXY;
  (app as NestExpressApplication).set?.('trust proxy', trust === 'true' ? true : /^\d+$/.test(trust ?? '') ? Number(trust) : (trust ?? 'loopback'));
  app.enableShutdownHooks();
}

/** API docs are public only outside production, unless SWAGGER_ENABLED=true. */
export const swaggerEnabled = (env: NodeJS.ProcessEnv = process.env) => env.NODE_ENV !== 'production' || env.SWAGGER_ENABLED === 'true';

export function setupSwagger(app: INestApplication) {
  if (!swaggerEnabled()) return;
  const config = new DocumentBuilder()
    .setTitle('Alpha Fitness Club API')
    .setDescription('Gym management API — auth, gym workspace, plans, members, memberships, manual payments. Send a Firebase ID token as Bearer.')
    .setVersion('0.1.0')
    .addBearerAuth()
    .build();
  SwaggerModule.setup('api/docs', app, () => SwaggerModule.createDocument(app, config));
}

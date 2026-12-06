import './config/load-env';

import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { json, urlencoded } from 'express';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { nestLogLevels, validateEnvOnStartup } from './config/env';

async function bootstrap() {
  const env = validateEnvOnStartup();
  const logger = new Logger('Bootstrap');

  const app = await NestFactory.create(AppModule, {
    bufferLogs: true,
    logger: nestLogLevels(env.logLevel),
  });

  app.useWebSocketAdapter(new IoAdapter(app));
  app.use(
    helmet({
      // API serves JSON / data-URLs; CSP is enforced by the Next.js frontend.
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
    }),
  );
  app.use(json({ limit: env.bodySizeLimit }));
  app.use(urlencoded({ extended: true, limit: env.bodySizeLimit }));
  app.setGlobalPrefix('api');
  app.enableCors({
    origin: env.corsOrigins,
    methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS'],
    credentials: true,
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  await app.listen(env.port);
  logger.log(`API listening on port ${env.port}`);
}

bootstrap().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  // eslint-disable-next-line no-console -- startup failure before Nest logger
  console.error(`Fatal startup error: ${message}`);
  process.exit(1);
});

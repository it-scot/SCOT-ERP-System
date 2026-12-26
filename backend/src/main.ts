import './config/load-env';

import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { IoAdapter } from '@nestjs/platform-socket.io';
import {
  json,
  urlencoded,
  type NextFunction,
  type Request,
  type Response,
} from 'express';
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

  // Trust Caddy reverse proxy so req.ip reflects the real client IP (not Caddy's Docker bridge IP).
  const httpApp = app.getHttpAdapter().getInstance() as {
    set?: (name: string, value: unknown) => void;
  };
  httpApp.set?.('trust proxy', 1);

  app.useWebSocketAdapter(new IoAdapter(app));
  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: {
          defaultSrc: ["'none'"],
          baseUri: ["'none'"],
          formAction: ["'none'"],
          frameAncestors: ["'none'"],
          objectSrc: ["'none'"],
        },
      },
      crossOriginEmbedderPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      frameguard: { action: 'deny' },
      referrerPolicy: { policy: 'no-referrer' },
    }),
  );
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-XSS-Protection', '0');
    res.setHeader(
      'Permissions-Policy',
      'camera=(), microphone=(), geolocation=()',
    );
    next();
  });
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

  app.enableShutdownHooks();
  const server = (await app.listen(env.port, '0.0.0.0')) as {
    keepAliveTimeout?: number;
    headersTimeout?: number;
    requestTimeout?: number;
  };
  // Keep Node keep-alive timeout above Caddy's 60s upstream idle timeout to prevent 502 races under burst load.
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;
  // Cap hung HTTP requests at 35s (above Caddy's 30s upstream timeout).
  server.requestTimeout = 35_000;
  logger.log(`API listening on port ${env.port}`);
}

bootstrap().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);

  console.error(`Fatal startup error: ${message}`);
  process.exit(1);
});

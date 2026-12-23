import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { HealthController } from './health.controller';
import { PrismaService } from '../prisma/prisma.service';

async function createApp(queryRaw: jest.Mock) {
  const moduleRef = await Test.createTestingModule({
    controllers: [HealthController],
    providers: [
      {
        provide: PrismaService,
        useValue: { $queryRaw: queryRaw },
      },
    ],
  }).compile();
  const app = moduleRef.createNestApplication();
  app.setGlobalPrefix('api');
  await app.init();
  return app;
}

describe('Health API', () => {
  let app: INestApplication;

  afterEach(async () => {
    await app?.close();
  });

  it('reports the database up', async () => {
    app = await createApp(jest.fn().mockResolvedValue([{ ok: 1 }]));
    const response = await request(app.getHttpServer())
      .get('/api/health')
      .expect(200);
    expect(response.body.status).toBe('ok');
    expect(response.body.database).toBe('up');
  });

  it('reports the database down', async () => {
    app = await createApp(jest.fn().mockRejectedValue(new Error('offline')));
    const response = await request(app.getHttpServer())
      .get('/api/health')
      .expect(503);
    expect(response.body.status).toBe('error');
    expect(response.body.database).toBe('down');
  });
});

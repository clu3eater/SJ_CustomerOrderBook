import { afterAll, describe, expect, it } from 'vitest';
import { buildApp } from './app';

describe('server', () => {
  const app = buildApp({ version: '1.2.3', now: () => new Date('2026-12-10T19:00:00Z') });
  afterAll(async () => {
    await app.close();
  });

  it('reports health with the shop business date', async () => {
    const response = await app.inject({ method: 'GET', url: '/api/v1/health' });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      status: 'ok',
      version: '1.2.3',
      serverTime: '2026-12-10T19:00:00.000Z',
      businessDate: '2026-12-11',
    });
  });

  it('answers unknown routes with 404', async () => {
    const response = await app.inject({ method: 'GET', url: '/api/v1/nothing-here' });
    expect(response.statusCode).toBe(404);
  });
});

import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';

describe('HTTP foundation', () => {
  it('provides liveness without depending on MongoDB', async () => {
    const response = await request(app).get('/health/live');
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ success: true, data: { status: 'ok' } });
    expect(response.headers['x-request-id']).toBeTruthy();
  });

  it('uses the standard error envelope for unknown routes', async () => {
    const response = await request(app).get('/not-a-route');
    expect(response.status).toBe(404);
    expect(response.body).toMatchObject({ success: false, error: { code: 'NOT_FOUND' } });
  });

  it('requires authentication for protected user routes', async () => {
    const response = await request(app).get('/api/v1/users');
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('documents financial records without payment routes', async () => {
    const response = await request(app).get('/api/openapi.json');
    expect(response.status).toBe(200);
    expect(Object.keys(response.body.paths).some(path => path.includes('/payments'))).toBe(false);
    expect(response.body.paths['/financial-records']).toBeTruthy();
  });

  it('keeps public admission submission unauthenticated but validates its schema', async () => {
    const response = await request(app).post('/api/v1/admission-requests').send({});
    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });
});

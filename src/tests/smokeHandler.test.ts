/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import assert from 'assert';
import { app } from '../backend/app';
import request from 'supertest';

console.log('Running STALO RECORDS Serverless Handler Smoke Test...');

async function smokeTest() {
  // Test health endpoint structure
  const res = await request(app).get('/api/health');
  assert.strictEqual(res.status, 200, 'Health endpoint should return status 200');
  assert.ok(res.body.service, 'Health response should include service name');
  console.log('✓ Smoke test for /api/health passed.');

  // Test admin verify endpoint
  const adminRes = await request(app)
    .post('/api/admin/verify')
    .send({ email: 'elyssandro.castro@gmail.com' });
  assert.strictEqual(adminRes.status, 200);
  assert.strictEqual(adminRes.body.isAdmin, true);
  console.log('✓ Smoke test for /api/admin/verify passed.');
}

smokeTest().catch((err) => {
  console.error('Smoke test failed:', err);
  process.exit(1);
});

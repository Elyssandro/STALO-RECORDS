/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { checkNeonHealth, pool } from '../src/db/neonDb.js';
import { runIdempotentMigrations } from '../src/db/neonMigrator.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', ['GET']);
    return res.status(405).json({ error: `Method ${req.method} Not Allowed` });
  }

  try {
    const neonHealth = await checkNeonHealth();
    let migrationVersion = 0;

    if (neonHealth.connected) {
      migrationVersion = await runIdempotentMigrations();
    }

    const isHealthy = neonHealth.connected && migrationVersion >= 1;
    const statusCode = isHealthy ? 200 : 503;

    return res.status(statusCode).json({
      status: isHealthy ? 'healthy' : 'degraded-schema-or-connection',
      service: 'STALO RECORDS Vercel Serverless Function (Neon PostgreSQL)',
      timestamp: new Date().toISOString(),
      database: {
        provider: 'Neon PostgreSQL',
        connected: neonHealth.connected,
        schemaVersion: migrationVersion,
        error: !isHealthy ? 'Database connection or schema migration pending/degraded' : null,
      },
    });
  } catch (err) {
    return res.status(503).json({
      status: 'error',
      service: 'STALO RECORDS Vercel Serverless Function',
      timestamp: new Date().toISOString(),
      database: {
        provider: 'Neon PostgreSQL',
        connected: false,
        error: 'Internal health check failure',
      },
    });
  }
}

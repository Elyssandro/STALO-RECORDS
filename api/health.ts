/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { checkNeonHealth, pool, unpooledPool } from '../src/db/neonDb';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', ['GET']);
    return res.status(405).json({ error: `Method ${req.method} Not Allowed` });
  }

  try {
    const neonHealth = await checkNeonHealth();
    let migrationVersion = null;

    if (neonHealth.connected && pool) {
      try {
        const client = await pool.connect();
        const mRes = await client.query('SELECT MAX(version) as version FROM schema_migrations;');
        client.release();
        migrationVersion = mRes.rows[0]?.version || 0;
      } catch {
        migrationVersion = 0;
      }
    }

    const isHealthy = neonHealth.connected;
    const statusCode = isHealthy ? 200 : 503;

    return res.status(statusCode).json({
      status: isHealthy ? 'healthy' : 'degraded-demo-mode',
      service: 'STALO RECORDS Vercel Serverless Function (Neon PostgreSQL)',
      timestamp: new Date().toISOString(),
      database: {
        provider: 'Neon PostgreSQL',
        connected: isHealthy,
        schemaVersion: migrationVersion,
        error: neonHealth.error ? 'Database connection degraded' : null,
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

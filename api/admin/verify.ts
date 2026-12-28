/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { runIdempotentMigrations } from '../../src/db/neonMigrator.js';

const ADMIN_ALLOWLIST = (process.env.ADMIN_EMAILS || 'elyssandro.castro@gmail.com').toLowerCase().split(',').map(e => e.trim());

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST']);
    return res.status(405).json({ error: `Method ${req.method} Not Allowed` });
  }

  try {
    await runIdempotentMigrations();

    const { email } = req.body;
    if (!email || typeof email !== 'string') {
      return res.status(400).json({ error: 'Email required for verification.' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const isAdmin = ADMIN_ALLOWLIST.includes(normalizedEmail);

    return res.json({
      email: normalizedEmail,
      isAdmin,
      note: isAdmin ? 'Authenticated as verified administrator.' : 'Access restricted to administrators.',
    });
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Internal Server Error' });
  }
}

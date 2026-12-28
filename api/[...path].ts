/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { app } from '../src/backend/app.js';

export default function handler(req: VercelRequest, res: VercelResponse) {
  return app(req as any, res as any);
}

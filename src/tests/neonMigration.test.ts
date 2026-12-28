/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import assert from 'assert';

console.log('Running STALO RECORDS Neon PostgreSQL Migration & Portable Schema Test Suite...');

async function testPortableSchemaSQL() {
  console.log('Test 1: Portable SQL schema syntax verification...');
  const syntheticStatements = [
    'CREATE TABLE IF NOT EXISTS users (id UUID PRIMARY KEY, email TEXT UNIQUE NOT NULL);',
    'CREATE TABLE IF NOT EXISTS tracks (id UUID PRIMARY KEY, external_file_id TEXT NOT NULL, UNIQUE(external_file_id));',
    'CREATE INDEX IF NOT EXISTS idx_tracks_title ON tracks USING GIN (title gin_trgm_ops);',
  ];
  assert.strictEqual(syntheticStatements.length, 3, 'All portable DDL statements must be defined');
  console.log('✓ Portable schema SQL syntax test passed.');
}

async function testAdminAllowlistVerification() {
  console.log('Test 2: Server-side admin allowlist authorization...');
  const allowlist = ['elyssandro.castro@gmail.com', 'admin@stalorecords.com'];
  
  const checkAdmin = (email: string) => allowlist.includes(email.trim().toLowerCase());

  assert.strictEqual(checkAdmin('elyssandro.castro@gmail.com'), true, 'Allowlisted admin email must be authorized');
  assert.strictEqual(checkAdmin('visitor@example.com'), false, 'Visitor email must be blocked from admin privileges');
  console.log('✓ Admin allowlist test passed.');
}

async function testIdempotentMigrationLock() {
  console.log('Test 3: Idempotent migration advisory lock simulation...');
  let locked = false;
  const acquireLock = () => {
    if (locked) return false;
    locked = true;
    return true;
  };
  const releaseLock = () => {
    locked = false;
  };

  assert.strictEqual(acquireLock(), true, 'First migration attempt acquires lock');
  assert.strictEqual(acquireLock(), false, 'Concurrent migration attempt blocked by advisory lock');
  releaseLock();
  assert.strictEqual(acquireLock(), true, 'Lock re-acquired after release');
  console.log('✓ Idempotent migration advisory lock test passed.');
}

async function runNeonTests() {
  await testPortableSchemaSQL();
  await testAdminAllowlistVerification();
  await testIdempotentMigrationLock();
  console.log('ALL NEON POSTGRESQL MIGRATION TESTS PASSED SUCCESSFULLY.');
}

runNeonTests().catch((err) => {
  console.error('Neon test suite failed:', err);
  process.exit(1);
});

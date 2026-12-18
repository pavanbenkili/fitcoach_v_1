/**
 * Ensures one admin user exists and prints login details.
 * Usage: node scripts/ensure-admin.cjs
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const { hash } = require('bcryptjs');
const initSqlJs = require('sql.js');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const EMAIL = 'admin@fitcoach.local';
const PASSWORD = 'Admin@12345';
const NAME = 'Admin';

function uuid() {
  return crypto.randomUUID();
}

async function main() {
  const raw = process.env.DATABASE_URL || 'fitcoach.db';
  // Only support local sql.js file paths here (default setup).
  if (/^mysql:\/\//i.test(raw) || /^postgres/i.test(raw)) {
    console.error('This script expects the sql.js SQLite file (DATABASE_URL=fitcoach.db).');
    console.error('Current DATABASE_URL looks like a remote SQL server. Update database.module or run against fitcoach.db.');
    process.exit(1);
  }

  const file = path.resolve(__dirname, '..', raw.replace(/^file:/, ''));
  const SQL = await initSqlJs();
  let db;
  if (fs.existsSync(file)) {
    db = new SQL.Database(fs.readFileSync(file));
  } else {
    db = new SQL.Database();
  }

  // Ensure columns exist (best-effort for older DBs).
  const cols = db.exec('PRAGMA table_info(users)');
  const names = cols.length ? cols[0].values.map((r) => r[1]) : [];
  if (!names.length) {
    console.error('users table not found. Start the backend once so tables are created, then re-run this script.');
    process.exit(1);
  }
  if (!names.includes('isAdmin')) {
    db.run('ALTER TABLE users ADD COLUMN isAdmin boolean DEFAULT 0');
  }
  if (!names.includes('isActive')) {
    db.run('ALTER TABLE users ADD COLUMN isActive boolean DEFAULT 0');
  }

  const passwordHash = await hash(PASSWORD, 10);
  const existing = db.exec(`SELECT id, email FROM users WHERE email = '${EMAIL.replace(/'/g, "''")}'`);

  if (existing.length && existing[0].values.length) {
    const id = existing[0].values[0][0];
    db.run(
      `UPDATE users SET passwordHash = ?, name = ?, isAdmin = 1, isActive = 1 WHERE id = ?`,
      [passwordHash, NAME, id],
    );
    console.log('Updated existing admin user.');
  } else {
    // Demote others? Keep other admins; just ensure this one exists as admin.
    const id = uuid();
    db.run(
      `INSERT INTO users (id, email, passwordHash, name, theme, isAdmin, isActive, createdAt) VALUES (?, ?, ?, ?, 'light', 1, 1, datetime('now'))`,
      [id, EMAIL, passwordHash, NAME],
    );
    console.log('Created admin user.');
  }

  // If this is meant to be THE one admin, leave other users as-is but ensure at least this admin is active.
  const data = db.export();
  fs.writeFileSync(file, Buffer.from(data));
  db.close();

  console.log('');
  console.log('Admin login');
  console.log('-----------');
  console.log(`Email:    ${EMAIL}`);
  console.log(`Password: ${PASSWORD}`);
  console.log('');
  console.log('Sign in at the app login page, then open Admin in the nav.');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

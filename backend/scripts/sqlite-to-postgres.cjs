/**
 * One-time copy of your SQLite file (fitcoach.db) into PostgreSQL.
 *
 * Usage (backend must be STOPPED, and started once against Postgres first so tables exist):
 *   node scripts/sqlite-to-postgres.cjs <path-to-sqlite-file> <postgres-url>
 * e.g.
 *   node scripts/sqlite-to-postgres.cjs fitcoach.db postgres://fitcoach:PASSWORD@localhost:5432/fitcoach
 *
 * It empties the Postgres tables first, then copies every row, converting
 * booleans (0/1 -> false/true) and dates (UTC text -> timestamptz).
 * Your .db file is only read, never modified.
 */
const fs = require('fs');
const path = require('path');
const initSqlJs = require('sql.js');
const { Client } = require('pg');

// Parents first, children after (foreign keys).
const TABLES = [
  'users', 'equipment', 'exercises', 'profiles', 'activity_logs', 'user_equipment',
  'exercise_user_defaults', 'plans', 'plan_days', 'plan_exercises',
  'workout_sessions', 'set_logs', 'agent_messages', 'proposals',
];

async function main() {
  const [, , sqliteFile, pgUrl] = process.argv;
  if (!sqliteFile || !pgUrl) {
    console.error('Usage: node scripts/sqlite-to-postgres.cjs <sqlite-file> <postgres-url>');
    process.exit(1);
  }
  const file = path.resolve(sqliteFile);
  if (!fs.existsSync(file)) throw new Error('SQLite file not found: ' + file);

  const SQL = await initSqlJs();
  const lite = new SQL.Database(fs.readFileSync(file));
  const pg = new Client({
    connectionString: pgUrl,
    ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
  });
  await pg.connect();

  const liteTables = new Set(
    lite.exec("SELECT name FROM sqlite_master WHERE type='table'")[0]?.values.flat() ?? [],
  );

  await pg.query('BEGIN');
  try {
    const present = TABLES.filter((t) => liteTables.has(t));
    await pg.query(`TRUNCATE ${TABLES.map((t) => `"${t}"`).join(', ')} CASCADE`);

    for (const table of present) {
      const res = lite.exec(`SELECT * FROM "${table}"`)[0];
      if (!res) { console.log(`${table}: 0 rows`); continue; }

      const typeRows = await pg.query(
        'SELECT column_name, data_type FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1',
        [table],
      );
      const types = Object.fromEntries(typeRows.rows.map((r) => [r.column_name, r.data_type]));
      const cols = res.columns.filter((c) => types[c]); // skip columns that no longer exist
      const colList = cols.map((c) => `"${c}"`).join(', ');

      let n = 0;
      for (const row of res.values) {
        const vals = cols.map((c) => {
          const v = row[res.columns.indexOf(c)];
          if (v === null || v === undefined) return null;
          const t = types[c];
          if (t === 'boolean') return v === 1 || v === true || v === '1' || v === 'true';
          if (t.startsWith('timestamp')) {
            if (typeof v === 'number') return new Date(v).toISOString();
            const s = String(v);
            return /[zZ]|[+-]\d\d:?\d\d$/.test(s) ? s : s.replace(' ', 'T') + 'Z';
          }
          return v;
        });
        const ph = cols.map((_, i) => `$${i + 1}`).join(', ');
        await pg.query(`INSERT INTO "${table}" (${colList}) VALUES (${ph})`, vals);
        n++;
      }
      console.log(`${table}: ${n} rows copied`);
    }
    await pg.query('COMMIT');
    console.log('Done. You can now start the backend.');
  } catch (e) {
    await pg.query('ROLLBACK');
    console.error('FAILED, nothing was changed in Postgres:', e.message);
    process.exitCode = 1;
  } finally {
    await pg.end();
  }
}
main();

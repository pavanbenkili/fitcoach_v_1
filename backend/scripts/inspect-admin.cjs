const initSqlJs = require('sql.js');
const fs = require('fs');
const { compare } = require('bcryptjs');

(async () => {
  const SQL = await initSqlJs();
  const db = new SQL.Database(fs.readFileSync('fitcoach.db'));
  const tables = db.exec("SELECT name FROM sqlite_master WHERE type='table'");
  console.log('tables:', tables[0]?.values?.map((r) => r[0]));

  const cols = db.exec('PRAGMA table_info(users)');
  console.log(
    'user cols:',
    cols[0]?.values?.map((r) => `${r[1]}:${r[2]}`),
  );

  const users = db.exec('SELECT id, email, name, isAdmin, isActive, passwordHash FROM users');
  if (!users.length) {
    console.log('NO USERS');
    return;
  }
  for (const row of users[0].values) {
    const [id, email, name, isAdmin, isActive, passwordHash] = row;
    const ok = await compare('Admin@12345', passwordHash || '');
    console.log({
      id,
      email,
      name,
      isAdmin,
      isActive,
      hashPrefix: String(passwordHash || '').slice(0, 25),
      passwordMatchesAdmin12345: ok,
    });
  }
})();

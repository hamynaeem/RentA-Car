const fs = require('fs');
const path = require('path');
const { getDb } = require('../database/connection');

function runMigrations() {
  const db = getDb();
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      filename TEXT NOT NULL UNIQUE,
      applied_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  const migrationsDir = path.join(__dirname, '..', 'migrations');
  if (!fs.existsSync(migrationsDir)) {
    fs.mkdirSync(migrationsDir, { recursive: true });
  }

  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  const appliedStmt = db.prepare('SELECT filename FROM schema_migrations');
  const applied = new Set(appliedStmt.all().map((r) => r.filename));
  const insertMigration = db.prepare('INSERT INTO schema_migrations (filename) VALUES (?)');

  const applyAll = db.transaction(() => {
    for (const file of files) {
      if (applied.has(file)) continue;
      const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
      db.exec(sql);
      insertMigration.run(file);
      console.log(`Applied migration: ${file}`);
    }
  });

  applyAll();
}

if (require.main === module) {
  runMigrations();
  console.log('Migrations complete.');
}

module.exports = { runMigrations };

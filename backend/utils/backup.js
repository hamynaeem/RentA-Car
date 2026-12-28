const fs = require('fs');
const path = require('path');
const config = require('../config/env');
const { getDb, closeDb } = require('../database/connection');

async function createBackup(destinationPath) {
  const db = getDb();
  const backupsDir = path.join(__dirname, '..', 'backups');
  if (!fs.existsSync(backupsDir)) {
    fs.mkdirSync(backupsDir, { recursive: true });
  }
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const target = destinationPath || path.join(backupsDir, `rentacar-backup-${timestamp}.db`);
  await db.backup(target);
  return target;
}

function restoreBackup(sourceFilePath) {
  if (!fs.existsSync(sourceFilePath)) {
    throw new Error('Backup file not found');
  }
  closeDb();
  const dbDir = path.dirname(config.dbPath);
  if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
  }
  for (const suffix of ['-wal', '-shm']) {
    const f = `${config.dbPath}${suffix}`;
    if (fs.existsSync(f)) {
      fs.unlinkSync(f);
    }
  }
  fs.copyFileSync(sourceFilePath, config.dbPath);
  getDb();
  return true;
}

if (require.main === module) {
  createBackup()
    .then((file) => console.log(`Backup created: ${file}`))
    .catch((err) => {
      console.error('Backup failed:', err);
      process.exit(1);
    });
}

module.exports = { createBackup, restoreBackup };

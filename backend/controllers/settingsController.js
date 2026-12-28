const fs = require('fs');
const { getDb } = require('../database/connection');
const { createBackup, restoreBackup } = require('../utils/backup');
const { logActivity, getPagination } = require('../utils/helpers');

function getCompanySettings(req, res, next) {
  try {
    const db = getDb();
    const settings = db.prepare('SELECT * FROM company_settings WHERE id = 1').get();
    return res.json({ data: settings });
  } catch (err) {
    return next(err);
  }
}

function updateCompanySettings(req, res, next) {
  try {
    const db = getDb();
    const existing = db.prepare('SELECT * FROM company_settings WHERE id = 1').get();
    const body = req.body || {};

    db.prepare(`
      UPDATE company_settings
      SET company_name = ?, address = ?, phone = ?, email = ?, website = ?,
          currency = ?, date_format = ?, invoice_prefix = ?, booking_prefix = ?,
          receipt_prefix = ?, invoice_footer = ?, tax_percentage = ?,
          late_fee_per_hour = ?, default_security_deposit = ?, updated_at = datetime('now')
      WHERE id = 1
    `).run(
      body.company_name !== undefined ? body.company_name : existing.company_name,
      body.address !== undefined ? body.address : existing.address,
      body.phone !== undefined ? body.phone : existing.phone,
      body.email !== undefined ? body.email : existing.email,
      body.website !== undefined ? body.website : existing.website,
      body.currency !== undefined ? body.currency : existing.currency,
      body.date_format !== undefined ? body.date_format : existing.date_format,
      body.invoice_prefix !== undefined ? body.invoice_prefix : existing.invoice_prefix,
      body.booking_prefix !== undefined ? body.booking_prefix : existing.booking_prefix,
      body.receipt_prefix !== undefined ? body.receipt_prefix : existing.receipt_prefix,
      body.invoice_footer !== undefined ? body.invoice_footer : existing.invoice_footer,
      body.tax_percentage !== undefined ? Number(body.tax_percentage) : existing.tax_percentage,
      body.late_fee_per_hour !== undefined ? Number(body.late_fee_per_hour) : existing.late_fee_per_hour,
      body.default_security_deposit !== undefined ? Number(body.default_security_deposit) : existing.default_security_deposit
    );

    const updated = db.prepare('SELECT * FROM company_settings WHERE id = 1').get();
    logActivity(req, 'UPDATE_SETTINGS', 'settings', 1, 'Updated company settings');
    return res.json({ data: updated });
  } catch (err) {
    return next(err);
  }
}

function uploadCompanyLogo(req, res, next) {
  try {
    if (!req.file) return res.status(400).json({ message: 'Logo image is required' });
    const db = getDb();
    const logoUrl = `/uploads/company/${req.file.filename}`;
    db.prepare("UPDATE company_settings SET logo_url = ?, updated_at = datetime('now') WHERE id = 1").run(logoUrl);
    logActivity(req, 'UPLOAD_LOGO', 'settings', 1, 'Updated company logo');
    return res.json({ data: db.prepare('SELECT * FROM company_settings WHERE id = 1').get() });
  } catch (err) {
    return next(err);
  }
}

function getActivityLogs(req, res, next) {
  try {
    const db = getDb();
    const { page, limit, offset } = getPagination(req.query);
    const total = db.prepare('SELECT COUNT(*) AS count FROM activity_logs').get().count;
    const rows = db
      .prepare('SELECT * FROM activity_logs ORDER BY id DESC LIMIT ? OFFSET ?')
      .all(limit, offset);
    return res.json({
      data: rows,
      meta: { total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (err) {
    return next(err);
  }
}

async function downloadBackup(req, res, next) {
  try {
    const backupFile = await createBackup();
    logActivity(req, 'DATABASE_BACKUP', 'database', null, 'Created and downloaded database backup');
    return res.download(backupFile, 'rentacar-backup.db', (err) => {
      if (err) {
        console.error('Backup download error:', err);
      }
      if (fs.existsSync(backupFile)) {
        fs.unlink(backupFile, () => {});
      }
    });
  } catch (err) {
    return next(err);
  }
}

function uploadRestoreBackup(req, res, next) {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'SQLite backup (.db) file is required' });
    }
    restoreBackup(req.file.path);
    fs.unlink(req.file.path, () => {});
    logActivity(req, 'DATABASE_RESTORE', 'database', null, 'Restored database from backup');
    return res.json({ message: 'Database restored successfully' });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getCompanySettings,
  updateCompanySettings,
  uploadCompanyLogo,
  getActivityLogs,
  downloadBackup,
  uploadRestoreBackup,
};

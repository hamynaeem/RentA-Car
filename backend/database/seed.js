const bcrypt = require('bcryptjs');
const config = require('../config/env');
const { getDb } = require('./connection');
const { runMigrations } = require('./migrate');

function seedDatabase() {
  runMigrations();
  const db = getDb();

  const seedTx = db.transaction(() => {
    // Roles
    const upsertRole = db.prepare(`
      INSERT INTO roles (name, description, permissions)
      VALUES (?, ?, ?)
      ON CONFLICT(name) DO UPDATE SET
        description = excluded.description,
        permissions = excluded.permissions
    `);

    const adminPerms = JSON.stringify(['*']);
    const staffPerms = JSON.stringify([
      'dashboard:read',
      'vehicles:read',
      'vehicles:write',
      'customers:read',
      'customers:write',
      'bookings:read',
      'bookings:write',
      'rentals:read',
      'rentals:write',
      'invoices:read',
      'invoices:write',
      'payments:read',
      'payments:write',
      'expenses:read',
      'expenses:write',
      'reports:read',
    ]);

    upsertRole.run('admin', 'Full administrative access', adminPerms);
    upsertRole.run('staff', 'Operational staff access', staffPerms);

    const adminRole = db.prepare('SELECT id FROM roles WHERE name = ?').get('admin');

    // Default admin user
    const existingAdmin = db.prepare('SELECT id FROM users WHERE email = ?').get(config.admin.email);
    if (!existingAdmin) {
      const hash = bcrypt.hashSync(config.admin.password, 10);
      db.prepare(`
        INSERT INTO users (role_id, full_name, email, phone, password_hash, is_active)
        VALUES (?, ?, ?, ?, ?, 1)
      `).run(adminRole.id, config.admin.name, config.admin.email, '+92-300-0000000', hash);
      console.log(`Created default admin user: ${config.admin.email}`);
    }

    // Company settings singleton row
    const existingSettings = db.prepare('SELECT id FROM company_settings WHERE id = 1').get();
    if (!existingSettings) {
      db.prepare(`
        INSERT INTO company_settings (id, company_name, address, phone, email, currency, date_format, invoice_prefix, booking_prefix, receipt_prefix)
        VALUES (1, 'Apex Rent a Car', 'Main Boulevard, Gulberg III, Lahore, Pakistan', '+92-300-1234567', 'info@rentacar.pk', 'PKR', 'YYYY-MM-DD', 'INV', 'BK', 'RCP')
      `).run();
    }

    // Default expense categories
    const insertCategory = db.prepare(`
      INSERT OR IGNORE INTO expense_categories (name, description) VALUES (?, ?)
    `);
    const categories = [
      ['Vehicle Maintenance', 'Scheduled oil changes, servicing, tires, and tuning'],
      ['Fuel', 'Fuel refills and mileage expenses'],
      ['Insurance', 'Comprehensive and third-party vehicle insurance'],
      ['Registration', 'Annual tokens, registration, and excise taxes'],
      ['Repairs', 'Accidental and mechanical repair costs'],
      ['Staff Salaries', 'Driver and office staff monthly salaries'],
      ['Office Expenses', 'Rent, utilities, internet, and stationery'],
      ['Other Expenses', 'Miscellaneous business expenses'],
    ];
    for (const [name, description] of categories) {
      insertCategory.run(name, description);
    }
  });

  seedTx();
}

if (require.main === module) {
  seedDatabase();
  console.log('Database seeded successfully.');
}

module.exports = { seedDatabase };

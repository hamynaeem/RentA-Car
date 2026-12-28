const { getDb } = require('../database/connection');
const { getPagination, logActivity } = require('../utils/helpers');

function list(req, res, next) {
  try {
    const db = getDb();
    const { search = '', city = '' } = req.query;
    const { page, limit, offset } = getPagination(req.query);

    const clauses = [];
    const params = [];
    if (search.trim()) {
      const q = `%${search.trim()}%`;
      clauses.push('(full_name LIKE ? OR cnic LIKE ? OR phone LIKE ? OR email LIKE ? OR driving_license_number LIKE ? OR customer_code LIKE ?)');
      params.push(q, q, q, q, q, q);
    }
    if (city.trim()) {
      clauses.push('lower(city) = lower(?)');
      params.push(city.trim());
    }
    const whereSql = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const total = db.prepare(`SELECT COUNT(*) AS count FROM customers ${whereSql}`).get(...params).count;
    const rows = db
      .prepare(`
        SELECT c.*,
               (SELECT COUNT(*) FROM bookings b WHERE b.customer_id = c.id) AS total_bookings,
               (SELECT COALESCE(SUM(b.remaining_balance), 0) FROM bookings b WHERE b.customer_id = c.id AND b.status != 'Cancelled') AS outstanding_balance
        FROM customers c
        ${whereSql}
        ORDER BY c.id DESC
        LIMIT ? OFFSET ?
      `)
      .all(...params, limit, offset);

    return res.json({
      data: rows,
      meta: { total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (err) {
    return next(err);
  }
}

function getById(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    const db = getDb();
    const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(id);
    if (!customer) {
      return res.status(404).json({ message: 'Customer not found' });
    }
    const bookings = db
      .prepare(`
        SELECT b.*, v.brand || ' ' || v.model AS vehicle_name, v.registration_number
        FROM bookings b
        JOIN vehicles v ON v.id = b.vehicle_id
        WHERE b.customer_id = ?
        ORDER BY b.booking_date DESC
      `)
      .all(id);
    const payments = db
      .prepare(`
        SELECT p.*, b.booking_number
        FROM payments p
        JOIN bookings b ON b.id = p.booking_id
        WHERE p.customer_id = ?
        ORDER BY p.payment_date DESC
      `)
      .all(id);

    return res.json({ data: { ...customer, bookings, payments } });
  } catch (err) {
    return next(err);
  }
}

function create(req, res, next) {
  try {
    const body = req.body || {};
    const required = ['full_name', 'cnic', 'phone', 'driving_license_number'];
    for (const field of required) {
      if (!body[field]) {
        return res.status(400).json({ message: `${field.replace(/_/g, ' ')} is required` });
      }
    }

    const db = getDb();
    const tx = db.transaction(() => {
      const result = db
        .prepare(`
          INSERT INTO customers (full_name, cnic, phone, email, address, city, driving_license_number, license_expiry, registration_date, notes)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          String(body.full_name).trim(),
          String(body.cnic).trim(),
          String(body.phone).trim(),
          body.email ? String(body.email).trim().toLowerCase() : null,
          body.address || null,
          body.city || null,
          String(body.driving_license_number).trim().toUpperCase(),
          body.license_expiry || null,
          body.registration_date || new Date().toISOString().slice(0, 10),
          body.notes || null
        );

      const id = result.lastInsertRowid;
      const code = `CUST-${String(id).padStart(4, '0')}`;
      db.prepare('UPDATE customers SET customer_code = ? WHERE id = ?').run(code, id);
      return db.prepare('SELECT * FROM customers WHERE id = ?').get(id);
    });

    const created = tx();
    logActivity(req, 'CREATE_CUSTOMER', 'customer', created.id, `Added customer ${created.full_name}`);
    return res.status(201).json({ data: created });
  } catch (err) {
    return next(err);
  }
}

function update(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    const db = getDb();
    const existing = db.prepare('SELECT * FROM customers WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ message: 'Customer not found' });
    }
    const body = req.body || {};
    db.prepare(`
      UPDATE customers
      SET full_name = ?, cnic = ?, phone = ?, email = ?, address = ?, city = ?,
          driving_license_number = ?, license_expiry = ?, notes = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(
      body.full_name !== undefined ? String(body.full_name).trim() : existing.full_name,
      body.cnic !== undefined ? String(body.cnic).trim() : existing.cnic,
      body.phone !== undefined ? String(body.phone).trim() : existing.phone,
      body.email !== undefined ? (body.email ? String(body.email).trim().toLowerCase() : null) : existing.email,
      body.address !== undefined ? body.address : existing.address,
      body.city !== undefined ? body.city : existing.city,
      body.driving_license_number !== undefined ? String(body.driving_license_number).trim().toUpperCase() : existing.driving_license_number,
      body.license_expiry !== undefined ? body.license_expiry || null : existing.license_expiry,
      body.notes !== undefined ? body.notes : existing.notes,
      id
    );

    const updated = db.prepare('SELECT * FROM customers WHERE id = ?').get(id);
    logActivity(req, 'UPDATE_CUSTOMER', 'customer', id, `Updated customer ${updated.full_name}`);
    return res.json({ data: updated });
  } catch (err) {
    return next(err);
  }
}

function remove(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    const db = getDb();
    const count = db.prepare('SELECT COUNT(*) AS count FROM bookings WHERE customer_id = ?').get(id).count;
    if (count > 0) {
      return res.status(400).json({ message: 'Cannot delete a customer with existing booking records' });
    }
    const info = db.prepare('DELETE FROM customers WHERE id = ?').run(id);
    if (info.changes === 0) {
      return res.status(404).json({ message: 'Customer not found' });
    }
    logActivity(req, 'DELETE_CUSTOMER', 'customer', id, `Deleted customer ID ${id}`);
    return res.json({ message: 'Customer deleted successfully' });
  } catch (err) {
    return next(err);
  }
}

module.exports = { list, getById, create, update, remove };

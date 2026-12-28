const { getDb } = require('../database/connection');
const { getPagination, logActivity } = require('../utils/helpers');

function listCategories(req, res, next) {
  try {
    const db = getDb();
    const rows = db.prepare('SELECT * FROM expense_categories ORDER BY name ASC').all();
    return res.json({ data: rows });
  } catch (err) {
    return next(err);
  }
}

function createCategory(req, res, next) {
  try {
    const { name, description } = req.body || {};
    if (!name || !name.trim()) {
      return res.status(400).json({ message: 'Category name is required' });
    }
    const db = getDb();
    const result = db.prepare('INSERT INTO expense_categories (name, description) VALUES (?, ?)').run(name.trim(), description || null);
    return res.status(201).json({ data: db.prepare('SELECT * FROM expense_categories WHERE id = ?').get(result.lastInsertRowid) });
  } catch (err) {
    return next(err);
  }
}

function list(req, res, next) {
  try {
    const db = getDb();
    const { search = '', category_id = '', vehicle_id = '', from = '', to = '' } = req.query;
    const { page, limit, offset } = getPagination(req.query);

    const clauses = [];
    const params = [];
    if (search.trim()) {
      const q = `%${search.trim()}%`;
      clauses.push('(e.description LIKE ? OR e.vendor LIKE ? OR e.reference_number LIKE ? OR c.name LIKE ?)');
      params.push(q, q, q, q);
    }
    if (category_id) {
      clauses.push('e.category_id = ?');
      params.push(parseInt(category_id, 10));
    }
    if (vehicle_id) {
      clauses.push('e.vehicle_id = ?');
      params.push(parseInt(vehicle_id, 10));
    }
    if (from.trim()) {
      clauses.push('date(e.expense_date) >= date(?)');
      params.push(from.trim());
    }
    if (to.trim()) {
      clauses.push('date(e.expense_date) <= date(?)');
      params.push(to.trim());
    }

    const whereSql = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const total = db
      .prepare(`
        SELECT COUNT(*) AS count
        FROM expenses e
        JOIN expense_categories c ON c.id = e.category_id
        ${whereSql}
      `)
      .get(...params).count;

    const totalAmount = db
      .prepare(`
        SELECT COALESCE(SUM(e.amount), 0) AS total
        FROM expenses e
        JOIN expense_categories c ON c.id = e.category_id
        ${whereSql}
      `)
      .get(...params).total;

    const rows = db
      .prepare(`
        SELECT e.*, c.name AS category_name,
               v.brand || ' ' || v.model AS vehicle_name, v.registration_number,
               u.full_name AS recorded_by_name
        FROM expenses e
        JOIN expense_categories c ON c.id = e.category_id
        LEFT JOIN vehicles v ON v.id = e.vehicle_id
        LEFT JOIN users u ON u.id = e.recorded_by
        ${whereSql}
        ORDER BY e.expense_date DESC, e.id DESC
        LIMIT ? OFFSET ?
      `)
      .all(...params, limit, offset);

    return res.json({
      data: rows,
      total_amount: Number(totalAmount) || 0,
      meta: { total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (err) {
    return next(err);
  }
}

function create(req, res, next) {
  try {
    const { category_id, vehicle_id, expense_date, amount, vendor, reference_number, description } = req.body || {};
    if (!category_id || Number.isNaN(Number(amount)) || Number(amount) <= 0) {
      return res.status(400).json({ message: 'Category and positive amount are required' });
    }
    const db = getDb();
    const result = db
      .prepare(`
        INSERT INTO expenses (category_id, vehicle_id, recorded_by, expense_date, amount, vendor, reference_number, description)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        parseInt(category_id, 10),
        vehicle_id ? parseInt(vehicle_id, 10) : null,
        req.user.id,
        expense_date || new Date().toISOString().slice(0, 10),
        Number(amount),
        vendor || null,
        reference_number || null,
        description || null
      );

    const created = db
      .prepare(`
        SELECT e.*, c.name AS category_name
        FROM expenses e JOIN expense_categories c ON c.id = e.category_id
        WHERE e.id = ?
      `)
      .get(result.lastInsertRowid);

    logActivity(req, 'CREATE_EXPENSE', 'expense', created.id, `Added expense ${created.category_name}: ${created.amount}`);
    return res.status(201).json({ data: created });
  } catch (err) {
    return next(err);
  }
}

function update(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    const db = getDb();
    const existing = db.prepare('SELECT * FROM expenses WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ message: 'Expense not found' });

    const body = req.body || {};
    db.prepare(`
      UPDATE expenses
      SET category_id = ?, vehicle_id = ?, expense_date = ?, amount = ?,
          vendor = ?, reference_number = ?, description = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(
      body.category_id !== undefined ? parseInt(body.category_id, 10) : existing.category_id,
      body.vehicle_id !== undefined ? (body.vehicle_id ? parseInt(body.vehicle_id, 10) : null) : existing.vehicle_id,
      body.expense_date !== undefined ? body.expense_date : existing.expense_date,
      body.amount !== undefined ? Number(body.amount) : existing.amount,
      body.vendor !== undefined ? body.vendor : existing.vendor,
      body.reference_number !== undefined ? body.reference_number : existing.reference_number,
      body.description !== undefined ? body.description : existing.description,
      id
    );

    const updated = db.prepare('SELECT * FROM expenses WHERE id = ?').get(id);
    logActivity(req, 'UPDATE_EXPENSE', 'expense', id, `Updated expense ID ${id}`);
    return res.json({ data: updated });
  } catch (err) {
    return next(err);
  }
}

function remove(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    const db = getDb();
    const info = db.prepare('DELETE FROM expenses WHERE id = ?').run(id);
    if (info.changes === 0) return res.status(404).json({ message: 'Expense not found' });
    logActivity(req, 'DELETE_EXPENSE', 'expense', id, `Deleted expense ID ${id}`);
    return res.json({ message: 'Expense deleted successfully' });
  } catch (err) {
    return next(err);
  }
}

module.exports = { listCategories, createCategory, list, create, update, remove };

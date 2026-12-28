const { getDb } = require('../database/connection');
const { getSettings, generateSequence, logActivity, syncInvoiceAndBookingTotals, getPagination } = require('../utils/helpers');

function list(req, res, next) {
  try {
    const db = getDb();
    const { search = '', method = '', type = '', from = '', to = '' } = req.query;
    const { page, limit, offset } = getPagination(req.query);

    const clauses = [];
    const params = [];
    if (search.trim()) {
      const q = `%${search.trim()}%`;
      clauses.push('(p.receipt_number LIKE ? OR b.booking_number LIKE ? OR c.full_name LIKE ? OR p.reference_number LIKE ?)');
      params.push(q, q, q, q);
    }
    if (method.trim()) {
      clauses.push('p.payment_method = ?');
      params.push(method.trim());
    }
    if (type.trim()) {
      clauses.push('p.payment_type = ?');
      params.push(type.trim());
    }
    if (from.trim()) {
      clauses.push('date(p.payment_date) >= date(?)');
      params.push(from.trim());
    }
    if (to.trim()) {
      clauses.push('date(p.payment_date) <= date(?)');
      params.push(to.trim());
    }

    const whereSql = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const total = db
      .prepare(`
        SELECT COUNT(*) AS count
        FROM payments p
        JOIN bookings b ON b.id = p.booking_id
        JOIN customers c ON c.id = p.customer_id
        ${whereSql}
      `)
      .get(...params).count;

    const rows = db
      .prepare(`
        SELECT p.*, b.booking_number, c.full_name AS customer_name, c.phone AS customer_phone,
               i.invoice_number, u.full_name AS recorded_by_name
        FROM payments p
        JOIN bookings b ON b.id = p.booking_id
        JOIN customers c ON c.id = p.customer_id
        LEFT JOIN invoices i ON i.id = p.invoice_id
        LEFT JOIN users u ON u.id = p.recorded_by
        ${whereSql}
        ORDER BY p.payment_date DESC, p.id DESC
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

function create(req, res, next) {
  try {
    const body = req.body || {};
    const { booking_id, amount, payment_type = 'Payment', payment_method = 'Cash', payment_date, reference_number, notes } = body;
    const numAmount = Number(amount);

    if (!booking_id || Number.isNaN(numAmount) || numAmount <= 0) {
      return res.status(400).json({ message: 'Valid booking and positive amount are required' });
    }

    const db = getDb();
    const tx = db.transaction(() => {
      const booking = db.prepare('SELECT * FROM bookings WHERE id = ?').get(booking_id);
      if (!booking) throw Object.assign(new Error('Booking not found'), { status: 404 });

      if (payment_type === 'Refund' && numAmount > Number(booking.paid_amount)) {
        throw Object.assign(new Error(`Refund cannot exceed paid amount (${booking.paid_amount})`), { status: 400 });
      }

      const invoice = db.prepare('SELECT id FROM invoices WHERE booking_id = ?').get(booking_id);
      const settings = getSettings();
      const receiptNumber = generateSequence(settings.receipt_prefix || 'RCP', 'payments', 'receipt_number');

      const result = db
        .prepare(`
          INSERT INTO payments (
            receipt_number, booking_id, invoice_id, customer_id, recorded_by,
            payment_date, amount, payment_type, payment_method, reference_number, notes
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          receiptNumber,
          booking_id,
          invoice ? invoice.id : null,
          booking.customer_id,
          req.user.id,
          payment_date || new Date().toISOString(),
          numAmount,
          payment_type,
          payment_method,
          reference_number || null,
          notes || null
        );

      syncInvoiceAndBookingTotals(booking_id);
      return db.prepare('SELECT * FROM payments WHERE id = ?').get(result.lastInsertRowid);
    });

    const created = tx();
    logActivity(req, 'RECORD_PAYMENT', 'payment', created.id, `Recorded ${created.payment_type} ${created.receipt_number}: ${created.amount}`);
    return res.status(201).json({ data: created });
  } catch (err) {
    return next(err);
  }
}

function dailyCollection(req, res, next) {
  try {
    const db = getDb();
    const date = req.query.date || new Date().toISOString().slice(0, 10);
    const rows = db
      .prepare(`
        SELECT p.*, b.booking_number, c.full_name AS customer_name
        FROM payments p
        JOIN bookings b ON b.id = p.booking_id
        JOIN customers c ON c.id = p.customer_id
        WHERE date(p.payment_date) = date(?)
        ORDER BY p.payment_date DESC
      `)
      .all(date);

    const summary = db
      .prepare(`
        SELECT
          payment_method,
          COUNT(*) AS transactions,
          COALESCE(SUM(CASE WHEN payment_type = 'Refund' THEN -amount ELSE amount END), 0) AS total
        FROM payments
        WHERE date(payment_date) = date(?)
        GROUP BY payment_method
      `)
      .all(date);

    const netTotal = summary.reduce((acc, s) => acc + Number(s.total || 0), 0);
    return res.json({ date, net_total: netTotal, by_method: summary, transactions: rows });
  } catch (err) {
    return next(err);
  }
}

module.exports = { list, create, dailyCollection };

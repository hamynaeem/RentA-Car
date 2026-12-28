const { getDb } = require('../database/connection');

function getSettings() {
  const db = getDb();
  return db.prepare('SELECT * FROM company_settings WHERE id = 1').get() || {
    invoice_prefix: 'INV',
    booking_prefix: 'BK',
    receipt_prefix: 'RCP',
    currency: 'PKR',
    tax_percentage: 0,
    late_fee_per_hour: 500,
    default_security_deposit: 25000,
  };
}

function generateSequence(prefix, table, column) {
  const db = getDb();
  const year = new Date().getFullYear();
  const likePattern = `${prefix}-${year}-%`;
  const row = db
    .prepare(`SELECT ${column} AS code FROM ${table} WHERE ${column} LIKE ? ORDER BY id DESC LIMIT 1`)
    .get(likePattern);

  let nextNum = 1;
  if (row && row.code) {
    const parts = row.code.split('-');
    const last = parseInt(parts[parts.length - 1], 10);
    if (!Number.isNaN(last)) {
      nextNum = last + 1;
    }
  }
  return `${prefix}-${year}-${String(nextNum).padStart(4, '0')}`;
}

function calculateRentalDays(pickupDatetime, returnDatetime) {
  const start = new Date(pickupDatetime);
  const end = new Date(returnDatetime);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    throw new Error('Invalid pickup or return date/time');
  }
  if (end <= start) {
    throw new Error('Return date/time must be after pickup date/time');
  }
  const diffMs = end.getTime() - start.getTime();
  return Math.max(1, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
}

function hasOverlappingBooking(vehicleId, pickupDatetime, returnDatetime, excludeBookingId = null) {
  const db = getDb();
  const params = [vehicleId, returnDatetime, pickupDatetime];
  let sql = `
    SELECT id, booking_number, pickup_datetime, return_datetime, status
    FROM bookings
    WHERE vehicle_id = ?
      AND status IN ('Pending', 'Confirmed', 'Active')
      AND pickup_datetime < ?
      AND return_datetime > ?
  `;
  if (excludeBookingId) {
    sql += ' AND id != ?';
    params.push(excludeBookingId);
  }
  sql += ' LIMIT 1';
  return db.prepare(sql).get(...params) || null;
}

function logActivity(req, action, entityType, entityId = null, details = '') {
  try {
    const db = getDb();
    const userId = req && req.user ? req.user.id : null;
    const userName = req && req.user ? req.user.full_name : 'System';
    const ip = req ? req.ip || (req.connection && req.connection.remoteAddress) || '' : '';
    db.prepare(`
      INSERT INTO activity_logs (user_id, user_name, action, entity_type, entity_id, details, ip_address)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(userId, userName, action, entityType, entityId, typeof details === 'string' ? details : JSON.stringify(details), ip);
  } catch (err) {
    console.error('Activity log failed:', err.message);
  }
}

function syncInvoiceAndBookingTotals(bookingId) {
  const db = getDb();
  const booking = db.prepare('SELECT * FROM bookings WHERE id = ?').get(bookingId);
  if (!booking) return null;

  const paymentRow = db
    .prepare(`
      SELECT
        COALESCE(SUM(CASE WHEN payment_type = 'Refund' THEN -amount ELSE amount END), 0) AS net_paid
      FROM payments
      WHERE booking_id = ?
    `)
    .get(bookingId);

  const paidAmount = Math.max(0, Number(paymentRow.net_paid) || 0);
  const totalAmount = Number(booking.total_amount) || 0;
  const remainingBalance = Math.max(0, Number((totalAmount - paidAmount).toFixed(2)));

  db.prepare(`
    UPDATE bookings
    SET paid_amount = ?, remaining_balance = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(paidAmount, remainingBalance, bookingId);

  const invoice = db.prepare('SELECT * FROM invoices WHERE booking_id = ?').get(bookingId);
  if (invoice) {
    let invoiceStatus = 'Unpaid';
    if (booking.status === 'Cancelled') {
      invoiceStatus = paidAmount === 0 ? 'Refunded' : 'Cancelled';
    } else if (paidAmount >= totalAmount && totalAmount > 0) {
      invoiceStatus = 'Paid';
    } else if (paidAmount > 0) {
      invoiceStatus = 'Partial';
    }

    db.prepare(`
      UPDATE invoices
      SET rental_charges = ?,
          security_deposit = ?,
          discount = ?,
          additional_charges = ?,
          late_return_charges = ?,
          total_amount = ?,
          paid_amount = ?,
          outstanding_balance = ?,
          status = ?,
          updated_at = datetime('now')
      WHERE id = ?
    `).run(
      booking.rental_charges,
      booking.security_deposit,
      booking.discount,
      booking.additional_charges,
      booking.late_return_charges,
      totalAmount,
      paidAmount,
      remainingBalance,
      invoiceStatus,
      invoice.id
    );
  }

  return db.prepare('SELECT * FROM bookings WHERE id = ?').get(bookingId);
}

function getPagination(query) {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(200, Math.max(1, parseInt(query.limit, 10) || 20));
  const offset = (page - 1) * limit;
  return { page, limit, offset };
}

module.exports = {
  getSettings,
  generateSequence,
  calculateRentalDays,
  hasOverlappingBooking,
  logActivity,
  syncInvoiceAndBookingTotals,
  getPagination,
};

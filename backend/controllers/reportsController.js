const XLSX = require('xlsx');
const PDFDocument = require('pdfkit');
const { getDb } = require('../database/connection');
const { getSettings } = require('../utils/helpers');

function getDateFilter(column, from, to) {
  const clauses = [];
  const params = [];
  if (from) {
    clauses.push(`date(${column}) >= date(?)`);
    params.push(from);
  }
  if (to) {
    clauses.push(`date(${column}) <= date(?)`);
    params.push(to);
  }
  return { sql: clauses.length ? ` AND ${clauses.join(' AND ')}` : '', params };
}

function fetchReportData(type, query) {
  const db = getDb();
  const from = query.from || '';
  const to = query.to || '';

  switch (type) {
    case 'daily-revenue': {
      const f = getDateFilter('payment_date', from, to);
      return db
        .prepare(`
          SELECT date(payment_date) AS period,
                 COUNT(*) AS transactions,
                 COALESCE(SUM(CASE WHEN payment_type = 'Refund' THEN -amount ELSE amount END), 0) AS revenue
          FROM payments
          WHERE 1=1 ${f.sql}
          GROUP BY date(payment_date)
          ORDER BY period DESC
        `)
        .all(...f.params);
    }
    case 'monthly-revenue': {
      const f = getDateFilter('payment_date', from, to);
      return db
        .prepare(`
          SELECT strftime('%Y-%m', payment_date) AS period,
                 COUNT(*) AS transactions,
                 COALESCE(SUM(CASE WHEN payment_type = 'Refund' THEN -amount ELSE amount END), 0) AS revenue
          FROM payments
          WHERE 1=1 ${f.sql}
          GROUP BY strftime('%Y-%m', payment_date)
          ORDER BY period DESC
        `)
        .all(...f.params);
    }
    case 'yearly-revenue': {
      return db
        .prepare(`
          SELECT strftime('%Y', payment_date) AS period,
                 COUNT(*) AS transactions,
                 COALESCE(SUM(CASE WHEN payment_type = 'Refund' THEN -amount ELSE amount END), 0) AS revenue
          FROM payments
          GROUP BY strftime('%Y', payment_date)
          ORDER BY period DESC
        `)
        .all();
    }
    case 'vehicle-utilization': {
      return db
        .prepare(`
          SELECT v.id, v.registration_number, v.brand, v.model, v.status, v.daily_rate,
                 COUNT(b.id) AS total_bookings,
                 COALESCE(SUM(CASE WHEN b.status != 'Cancelled' THEN b.rental_days ELSE 0 END), 0) AS total_days_rented,
                 COALESCE(SUM(CASE WHEN b.status != 'Cancelled' THEN b.total_amount ELSE 0 END), 0) AS total_billed,
                 COALESCE((SELECT SUM(e.amount) FROM expenses e WHERE e.vehicle_id = v.id), 0) AS total_expenses
          FROM vehicles v
          LEFT JOIN bookings b ON b.vehicle_id = v.id
          GROUP BY v.id
          ORDER BY total_billed DESC
        `)
        .all();
    }
    case 'booking-history': {
      const f = getDateFilter('b.pickup_datetime', from, to);
      return db
        .prepare(`
          SELECT b.booking_number, c.full_name AS customer_name,
                 v.brand || ' ' || v.model AS vehicle, v.registration_number,
                 b.pickup_datetime, b.return_datetime, b.rental_days,
                 b.total_amount, b.paid_amount, b.remaining_balance, b.status
          FROM bookings b
          JOIN customers c ON c.id = b.customer_id
          JOIN vehicles v ON v.id = b.vehicle_id
          WHERE 1=1 ${f.sql}
          ORDER BY b.booking_date DESC
        `)
        .all(...f.params);
    }
    case 'customer-history': {
      return db
        .prepare(`
          SELECT c.customer_code, c.full_name, c.phone, c.cnic, c.city,
                 COUNT(b.id) AS total_bookings,
                 COALESCE(SUM(CASE WHEN b.status != 'Cancelled' THEN b.total_amount ELSE 0 END), 0) AS total_billed,
                 COALESCE(SUM(CASE WHEN b.status != 'Cancelled' THEN b.paid_amount ELSE 0 END), 0) AS total_paid,
                 COALESCE(SUM(CASE WHEN b.status != 'Cancelled' THEN b.remaining_balance ELSE 0 END), 0) AS outstanding_balance
          FROM customers c
          LEFT JOIN bookings b ON b.customer_id = c.id
          GROUP BY c.id
          ORDER BY total_billed DESC
        `)
        .all();
    }
    case 'outstanding-payments': {
      return db
        .prepare(`
          SELECT b.booking_number, c.full_name AS customer_name, c.phone AS customer_phone,
                 v.brand || ' ' || v.model AS vehicle, v.registration_number,
                 b.total_amount, b.paid_amount, b.remaining_balance, b.status, b.return_datetime
          FROM bookings b
          JOIN customers c ON c.id = b.customer_id
          JOIN vehicles v ON v.id = b.vehicle_id
          WHERE b.status != 'Cancelled' AND b.remaining_balance > 0
          ORDER BY b.remaining_balance DESC
        `)
        .all();
    }
    case 'expenses': {
      const f = getDateFilter('e.expense_date', from, to);
      return db
        .prepare(`
          SELECT e.expense_date, c.name AS category,
                 COALESCE(v.registration_number, 'General') AS vehicle,
                 e.vendor, e.amount, e.description
          FROM expenses e
          JOIN expense_categories c ON c.id = e.category_id
          LEFT JOIN vehicles v ON v.id = e.vehicle_id
          WHERE 1=1 ${f.sql}
          ORDER BY e.expense_date DESC
        `)
        .all(...f.params);
    }
    case 'profit-loss': {
      const pf = getDateFilter('payment_date', from, to);
      const ef = getDateFilter('expense_date', from, to);
      const revenue = db
        .prepare(`
          SELECT COALESCE(SUM(CASE WHEN payment_type = 'Refund' THEN -amount ELSE amount END), 0) AS total
          FROM payments WHERE 1=1 ${pf.sql}
        `)
        .get(...pf.params).total;
      const expenses = db
        .prepare(`SELECT COALESCE(SUM(amount), 0) AS total FROM expenses WHERE 1=1 ${ef.sql}`)
        .get(...ef.params).total;
      const byCategory = db
        .prepare(`
          SELECT c.name AS category, COALESCE(SUM(e.amount), 0) AS total
          FROM expenses e
          JOIN expense_categories c ON c.id = e.category_id
          WHERE 1=1 ${ef.sql}
          GROUP BY c.id
          ORDER BY total DESC
        `)
        .all(...ef.params);

      return [
        { item: 'Total Collected Revenue', amount: Number(revenue) || 0, type: 'Income' },
        ...byCategory.map((c) => ({ item: `Expense: ${c.category}`, amount: Number(c.total) || 0, type: 'Expense' })),
        { item: 'Total Expenses', amount: Number(expenses) || 0, type: 'Summary' },
        { item: 'Net Profit / (Loss)', amount: Number(((Number(revenue) || 0) - (Number(expenses) || 0)).toFixed(2)), type: 'Summary' },
      ];
    }
    default:
      return null;
  }
}

function getReport(req, res, next) {
  try {
    const { type } = req.params;
    const rows = fetchReportData(type, req.query);
    if (rows === null) {
      return res.status(404).json({ message: `Unknown report type: ${type}` });
    }
    return res.json({ type, count: rows.length, data: rows });
  } catch (err) {
    return next(err);
  }
}

function exportReport(req, res, next) {
  try {
    const { type } = req.params;
    const format = (req.query.format || 'xlsx').toLowerCase();
    const rows = fetchReportData(type, req.query);
    if (rows === null) {
      return res.status(404).json({ message: `Unknown report type: ${type}` });
    }

    if (format === 'xlsx' || format === 'excel') {
      const ws = XLSX.utils.json_to_sheet(rows.length ? rows : [{ message: 'No data available' }]);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, type.slice(0, 31));
      const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="${type}-report.xlsx"`);
      return res.send(buffer);
    }

    if (format === 'pdf') {
      const company = getSettings();
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${type}-report.pdf"`);
      const doc = new PDFDocument({ margin: 40, size: 'A4', layout: 'landscape' });
      doc.pipe(res);
      doc.fillColor('#1d4ed8').fontSize(18).text(company.company_name || 'Apex Rent a Car');
      doc.fillColor('#0f172a').fontSize(13).text(`Report: ${type.replace(/-/g, ' ').toUpperCase()}`);
      doc.fontSize(9).fillColor('#64748b').text(`Generated: ${new Date().toISOString().slice(0, 19).replace('T', ' ')}`);
      doc.moveDown(1);

      if (!rows.length) {
        doc.fontSize(11).fillColor('#334155').text('No records found for the selected criteria.');
      } else {
        const keys = Object.keys(rows[0]);
        doc.fontSize(8).fillColor('#1e293b').text(keys.join('  |  '));
        doc.moveTo(40, doc.y).lineTo(800, doc.y).strokeColor('#cbd5e1').stroke();
        doc.moveDown(0.3);
        rows.forEach((row) => {
          const line = keys.map((k) => String(row[k] ?? '')).join('  |  ');
          doc.fontSize(8).fillColor('#334155').text(line);
        });
      }
      doc.end();
      return undefined;
    }

    return res.status(400).json({ message: 'Supported formats: xlsx, pdf' });
  } catch (err) {
    return next(err);
  }
}

module.exports = { getReport, exportReport };

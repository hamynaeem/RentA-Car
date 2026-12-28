const PDFDocument = require('pdfkit');
const { getDb } = require('../database/connection');
const { getSettings, generateSequence, logActivity, syncInvoiceAndBookingTotals, getPagination } = require('../utils/helpers');

function list(req, res, next) {
  try {
    const db = getDb();
    const { search = '', status = '' } = req.query;
    const { page, limit, offset } = getPagination(req.query);

    const clauses = [];
    const params = [];
    if (search.trim()) {
      const q = `%${search.trim()}%`;
      clauses.push('(i.invoice_number LIKE ? OR b.booking_number LIKE ? OR c.full_name LIKE ? OR v.registration_number LIKE ?)');
      params.push(q, q, q, q);
    }
    if (status.trim()) {
      clauses.push('i.status = ?');
      params.push(status.trim());
    }
    const whereSql = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const total = db
      .prepare(`
        SELECT COUNT(*) AS count
        FROM invoices i
        JOIN bookings b ON b.id = i.booking_id
        JOIN customers c ON c.id = i.customer_id
        JOIN vehicles v ON v.id = i.vehicle_id
        ${whereSql}
      `)
      .get(...params).count;

    const rows = db
      .prepare(`
        SELECT i.*, b.booking_number, b.pickup_datetime, b.return_datetime, b.rental_days,
               c.full_name AS customer_name, c.phone AS customer_phone,
               v.brand || ' ' || v.model AS vehicle_name, v.registration_number
        FROM invoices i
        JOIN bookings b ON b.id = i.booking_id
        JOIN customers c ON c.id = i.customer_id
        JOIN vehicles v ON v.id = i.vehicle_id
        ${whereSql}
        ORDER BY i.id DESC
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
    const invoice = db
      .prepare(`
        SELECT i.*, b.booking_number, b.pickup_datetime, b.return_datetime, b.rental_days, b.daily_rate, b.status AS booking_status,
               c.full_name AS customer_name, c.cnic AS customer_cnic, c.phone AS customer_phone, c.email AS customer_email, c.address AS customer_address, c.city AS customer_city,
               v.brand, v.model, v.registration_number, v.color, v.manufacturing_year
        FROM invoices i
        JOIN bookings b ON b.id = i.booking_id
        JOIN customers c ON c.id = i.customer_id
        JOIN vehicles v ON v.id = i.vehicle_id
        WHERE i.id = ?
      `)
      .get(id);

    if (!invoice) {
      return res.status(404).json({ message: 'Invoice not found' });
    }
    const payments = db.prepare('SELECT * FROM payments WHERE booking_id = ? ORDER BY payment_date ASC').all(invoice.booking_id);
    const company = getSettings();
    return res.json({ data: { ...invoice, payments, company } });
  } catch (err) {
    return next(err);
  }
}

function generate(req, res, next) {
  try {
    const bookingId = parseInt(req.params.bookingId, 10);
    const db = getDb();

    const tx = db.transaction(() => {
      const booking = db.prepare('SELECT * FROM bookings WHERE id = ?').get(bookingId);
      if (!booking) throw Object.assign(new Error('Booking not found'), { status: 404 });

      const existing = db.prepare('SELECT * FROM invoices WHERE booking_id = ?').get(bookingId);
      if (existing) {
        throw Object.assign(new Error(`Invoice ${existing.invoice_number} already exists for this booking`), { status: 409 });
      }

      const settings = getSettings();
      const invoiceNumber = generateSequence(settings.invoice_prefix || 'INV', 'invoices', 'invoice_number');
      let status = 'Unpaid';
      if (booking.paid_amount >= booking.total_amount && booking.total_amount > 0) status = 'Paid';
      else if (booking.paid_amount > 0) status = 'Partial';

      const result = db
        .prepare(`
          INSERT INTO invoices (
            invoice_number, booking_id, customer_id, vehicle_id, issued_by,
            invoice_date, due_date, rental_charges, security_deposit, discount,
            additional_charges, late_return_charges, total_amount, paid_amount,
            outstanding_balance, status, notes
          ) VALUES (?, ?, ?, ?, ?, date('now'), date(?), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          invoiceNumber,
          bookingId,
          booking.customer_id,
          booking.vehicle_id,
          req.user.id,
          booking.return_datetime,
          booking.rental_charges,
          booking.security_deposit,
          booking.discount,
          booking.additional_charges,
          booking.late_return_charges,
          booking.total_amount,
          booking.paid_amount,
          booking.remaining_balance,
          status,
          req.body && req.body.notes ? req.body.notes : null
        );

      const invoiceId = result.lastInsertRowid;
      // Attach any unlinked payments for this booking
      db.prepare('UPDATE payments SET invoice_id = ? WHERE booking_id = ? AND invoice_id IS NULL').run(invoiceId, bookingId);
      syncInvoiceAndBookingTotals(bookingId);

      return db.prepare('SELECT * FROM invoices WHERE id = ?').get(invoiceId);
    });

    const created = tx();
    logActivity(req, 'GENERATE_INVOICE', 'invoice', created.id, `Generated invoice ${created.invoice_number}`);
    return res.status(201).json({ data: created });
  } catch (err) {
    return next(err);
  }
}

function downloadPdf(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    const db = getDb();
    const invoice = db
      .prepare(`
        SELECT i.*, b.booking_number, b.pickup_datetime, b.return_datetime, b.rental_days, b.daily_rate,
               c.full_name AS customer_name, c.cnic AS customer_cnic, c.phone AS customer_phone, c.email AS customer_email, c.address AS customer_address,
               v.brand, v.model, v.registration_number, v.color, v.manufacturing_year
        FROM invoices i
        JOIN bookings b ON b.id = i.booking_id
        JOIN customers c ON c.id = i.customer_id
        JOIN vehicles v ON v.id = i.vehicle_id
        WHERE i.id = ?
      `)
      .get(id);

    if (!invoice) {
      return res.status(404).json({ message: 'Invoice not found' });
    }
    const company = getSettings();
    const payments = db.prepare('SELECT * FROM payments WHERE booking_id = ? ORDER BY payment_date ASC').all(invoice.booking_id);
    const cur = company.currency || 'PKR';

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${invoice.invoice_number}.pdf"`);

    const doc = new PDFDocument({ margin: 45, size: 'A4' });
    doc.pipe(res);

    // Header
    doc.fillColor('#1d4ed8').fontSize(22).text(company.company_name || 'Apex Rent a Car', { align: 'left' });
    doc.fillColor('#475569').fontSize(10).text(company.address || '');
    doc.text(`${company.phone || ''}  |  ${company.email || ''}`);
    doc.moveUp(2.5);
    doc.fillColor('#0f172a').fontSize(18).text('INVOICE', { align: 'right' });
    doc.fontSize(10).fillColor('#475569').text(`No: ${invoice.invoice_number}`, { align: 'right' });
    doc.text(`Date: ${invoice.invoice_date}`, { align: 'right' });
    doc.text(`Status: ${invoice.status}`, { align: 'right' });

    doc.moveDown(2);
    doc.moveTo(45, doc.y).lineTo(550, doc.y).strokeColor('#cbd5e1').stroke();
    doc.moveDown(1);

    // Customer & Vehicle
    const topY = doc.y;
    doc.fillColor('#0f172a').fontSize(11).text('Bill To:', 45, topY, { underline: true });
    doc.fontSize(10).fillColor('#334155')
      .text(invoice.customer_name)
      .text(`CNIC: ${invoice.customer_cnic}`)
      .text(`Phone: ${invoice.customer_phone}`)
      .text(invoice.customer_address || '');

    doc.fillColor('#0f172a').fontSize(11).text('Vehicle & Rental:', 310, topY, { underline: true });
    doc.fontSize(10).fillColor('#334155')
      .text(`${invoice.brand} ${invoice.model} (${invoice.manufacturing_year})`, 310)
      .text(`Reg: ${invoice.registration_number} | Color: ${invoice.color}`, 310)
      .text(`Booking: ${invoice.booking_number}`, 310)
      .text(`Pickup: ${String(invoice.pickup_datetime).slice(0, 16).replace('T', ' ')}`, 310)
      .text(`Return: ${String(invoice.return_datetime).slice(0, 16).replace('T', ' ')}`, 310)
      .text(`Duration: ${invoice.rental_days} day(s) @ ${cur} ${Number(invoice.daily_rate).toLocaleString()}/day`, 310);

    doc.moveDown(2);
    const items = [
      ['Rental Charges', invoice.rental_charges],
      ['Security Deposit', invoice.security_deposit],
      ['Additional Charges', invoice.additional_charges],
      ['Late Return Charges', invoice.late_return_charges],
      ['Discount', -Number(invoice.discount)],
    ];

    doc.rect(45, doc.y, 505, 24).fill('#1d4ed8');
    const headerY = doc.y + 7;
    doc.fillColor('#ffffff').fontSize(10).text('Description', 55, headerY).text(`Amount (${cur})`, 430, headerY, { width: 110, align: 'right' });
    doc.y += 24;

    items.forEach(([label, amount], idx) => {
      if (idx % 2 === 0) {
        doc.rect(45, doc.y, 505, 22).fill('#f8fafc');
      }
      const rowY = doc.y + 6;
      doc.fillColor('#0f172a').fontSize(10)
        .text(label, 55, rowY)
        .text(Number(amount).toLocaleString(undefined, { minimumFractionDigits: 2 }), 430, rowY, { width: 110, align: 'right' });
      doc.y += 22;
    });

    doc.moveDown(0.5);
    doc.moveTo(320, doc.y).lineTo(550, doc.y).strokeColor('#94a3b8').stroke();
    doc.moveDown(0.5);
    doc.fontSize(11).fillColor('#0f172a').text(`Total Amount: ${cur} ${Number(invoice.total_amount).toLocaleString(undefined, { minimumFractionDigits: 2 })}`, 320, doc.y, { width: 225, align: 'right' });
    doc.fontSize(10).fillColor('#15803d').text(`Paid Amount: ${cur} ${Number(invoice.paid_amount).toLocaleString(undefined, { minimumFractionDigits: 2 })}`, 320, doc.y + 2, { width: 225, align: 'right' });
    doc.fontSize(11).fillColor(invoice.outstanding_balance > 0 ? '#dc2626' : '#0f172a').text(`Balance Due: ${cur} ${Number(invoice.outstanding_balance).toLocaleString(undefined, { minimumFractionDigits: 2 })}`, 320, doc.y + 4, { width: 225, align: 'right' });

    if (payments.length) {
      doc.moveDown(2);
      doc.fillColor('#0f172a').fontSize(11).text('Payment History', 45, doc.y, { underline: true });
      doc.moveDown(0.4);
      payments.forEach((p) => {
        doc.fontSize(9).fillColor('#334155').text(
          `${p.receipt_number} | ${String(p.payment_date).slice(0, 10)} | ${p.payment_type} (${p.payment_method}) — ${cur} ${Number(p.amount).toLocaleString()}`
        );
      });
    }

    doc.moveDown(3);
    doc.fontSize(9).fillColor('#64748b').text(company.invoice_footer || 'Thank you for your business.', { align: 'center' });
    doc.end();
  } catch (err) {
    return next(err);
  }
}

module.exports = { list, getById, generate, downloadPdf };

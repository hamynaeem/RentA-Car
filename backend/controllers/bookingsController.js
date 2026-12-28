const { getDb } = require('../database/connection');
const {
  getSettings,
  generateSequence,
  calculateRentalDays,
  hasOverlappingBooking,
  logActivity,
  syncInvoiceAndBookingTotals,
  getPagination,
} = require('../utils/helpers');

function list(req, res, next) {
  try {
    const db = getDb();
    const { search = '', status = '', from = '', to = '', customer_id = '', vehicle_id = '' } = req.query;
    const { page, limit, offset } = getPagination(req.query);

    const clauses = [];
    const params = [];

    if (search.trim()) {
      const q = `%${search.trim()}%`;
      clauses.push('(b.booking_number LIKE ? OR c.full_name LIKE ? OR c.phone LIKE ? OR v.registration_number LIKE ? OR v.brand LIKE ? OR v.model LIKE ?)');
      params.push(q, q, q, q, q, q);
    }
    if (status.trim()) {
      clauses.push('b.status = ?');
      params.push(status.trim());
    }
    if (from.trim()) {
      clauses.push('date(b.pickup_datetime) >= date(?)');
      params.push(from.trim());
    }
    if (to.trim()) {
      clauses.push('date(b.return_datetime) <= date(?)');
      params.push(to.trim());
    }
    if (customer_id) {
      clauses.push('b.customer_id = ?');
      params.push(parseInt(customer_id, 10));
    }
    if (vehicle_id) {
      clauses.push('b.vehicle_id = ?');
      params.push(parseInt(vehicle_id, 10));
    }

    const whereSql = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const total = db
      .prepare(`
        SELECT COUNT(*) AS count
        FROM bookings b
        JOIN customers c ON c.id = b.customer_id
        JOIN vehicles v ON v.id = b.vehicle_id
        ${whereSql}
      `)
      .get(...params).count;

    const rows = db
      .prepare(`
        SELECT b.*,
               c.full_name AS customer_name, c.phone AS customer_phone, c.cnic AS customer_cnic,
               v.brand, v.model, v.registration_number, v.status AS vehicle_status,
               (SELECT id FROM invoices i WHERE i.booking_id = b.id LIMIT 1) AS invoice_id,
               (SELECT id FROM rental_pickups p WHERE p.booking_id = b.id LIMIT 1) AS pickup_id,
               (SELECT id FROM rental_returns r WHERE r.booking_id = b.id LIMIT 1) AS return_id
        FROM bookings b
        JOIN customers c ON c.id = b.customer_id
        JOIN vehicles v ON v.id = b.vehicle_id
        ${whereSql}
        ORDER BY b.id DESC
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

function calendar(req, res, next) {
  try {
    const db = getDb();
    const { month = '' } = req.query; // YYYY-MM
    let where = "WHERE b.status != 'Cancelled'";
    const params = [];
    if (month) {
      where += " AND (strftime('%Y-%m', b.pickup_datetime) = ? OR strftime('%Y-%m', b.return_datetime) = ?)";
      params.push(month, month);
    }
    const rows = db
      .prepare(`
        SELECT b.id, b.booking_number, b.pickup_datetime, b.return_datetime, b.status,
               c.full_name AS customer_name,
               v.brand || ' ' || v.model AS vehicle_name, v.registration_number
        FROM bookings b
        JOIN customers c ON c.id = b.customer_id
        JOIN vehicles v ON v.id = b.vehicle_id
        ${where}
        ORDER BY b.pickup_datetime ASC
      `)
      .all(...params);
    return res.json({ data: rows });
  } catch (err) {
    return next(err);
  }
}

function getById(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    const db = getDb();
    const booking = db
      .prepare(`
        SELECT b.*,
               c.full_name AS customer_name, c.phone AS customer_phone, c.cnic AS customer_cnic, c.email AS customer_email, c.driving_license_number,
               v.brand, v.model, v.registration_number, v.color, v.manufacturing_year, v.mileage AS vehicle_mileage, v.status AS vehicle_status
        FROM bookings b
        JOIN customers c ON c.id = b.customer_id
        JOIN vehicles v ON v.id = b.vehicle_id
        WHERE b.id = ?
      `)
      .get(id);

    if (!booking) {
      return res.status(404).json({ message: 'Booking not found' });
    }

    const pickup = db.prepare('SELECT * FROM rental_pickups WHERE booking_id = ?').get(id);
    const returnRecord = db.prepare('SELECT * FROM rental_returns WHERE booking_id = ?').get(id);
    const invoice = db.prepare('SELECT * FROM invoices WHERE booking_id = ?').get(id);
    const payments = db.prepare('SELECT * FROM payments WHERE booking_id = ? ORDER BY payment_date DESC').all(id);

    return res.json({
      data: {
        ...booking,
        pickup: pickup ? { ...pickup, photos: JSON.parse(pickup.photos_json || '[]') } : null,
        return_record: returnRecord || null,
        invoice: invoice || null,
        payments,
      },
    });
  } catch (err) {
    return next(err);
  }
}

function create(req, res, next) {
  try {
    const db = getDb();
    const body = req.body || {};
    const {
      customer_id,
      vehicle_id,
      pickup_datetime,
      return_datetime,
      daily_rate,
      security_deposit,
      discount = 0,
      additional_charges = 0,
      advance_payment = 0,
      payment_method = 'Cash',
      status = 'Pending',
      notes = '',
    } = body;

    if (!customer_id || !vehicle_id || !pickup_datetime || !return_datetime) {
      return res.status(400).json({ message: 'Customer, vehicle, pickup date/time, and return date/time are required' });
    }

    let rentalDays;
    try {
      rentalDays = calculateRentalDays(pickup_datetime, return_datetime);
    } catch (e) {
      return res.status(400).json({ message: e.message });
    }

    const tx = db.transaction(() => {
      const customer = db.prepare('SELECT id, full_name FROM customers WHERE id = ?').get(customer_id);
      if (!customer) throw Object.assign(new Error('Customer not found'), { status: 404 });

      const vehicle = db.prepare('SELECT * FROM vehicles WHERE id = ?').get(vehicle_id);
      if (!vehicle) throw Object.assign(new Error('Vehicle not found'), { status: 404 });
      if (['Maintenance', 'Inactive'].includes(vehicle.status)) {
        throw Object.assign(new Error(`Vehicle is currently ${vehicle.status} and cannot be booked`), { status: 400 });
      }

      const conflict = hasOverlappingBooking(vehicle_id, pickup_datetime, return_datetime);
      if (conflict) {
        throw Object.assign(
          new Error(`Vehicle already booked in this period (Booking ${conflict.booking_number})`),
          { status: 409 }
        );
      }

      const settings = getSettings();
      const rate = daily_rate !== undefined && daily_rate !== '' ? Number(daily_rate) : Number(vehicle.daily_rate);
      const deposit = security_deposit !== undefined && security_deposit !== '' ? Number(security_deposit) : Number(vehicle.security_deposit || settings.default_security_deposit || 0);
      const disc = Math.max(0, Number(discount) || 0);
      const extra = Math.max(0, Number(additional_charges) || 0);
      const advance = Math.max(0, Number(advance_payment) || 0);
      const rentalCharges = Number((rentalDays * rate).toFixed(2));
      const totalAmount = Math.max(0, Number((rentalCharges + deposit + extra - disc).toFixed(2)));
      const remainingBalance = Math.max(0, Number((totalAmount - advance).toFixed(2)));
      const bookingNumber = generateSequence(settings.booking_prefix || 'BK', 'bookings', 'booking_number');
      const allowedStatus = ['Pending', 'Confirmed'].includes(status) ? status : 'Pending';

      const result = db
        .prepare(`
          INSERT INTO bookings (
            booking_number, customer_id, vehicle_id, created_by,
            pickup_datetime, return_datetime, rental_days, daily_rate,
            rental_charges, security_deposit, discount, additional_charges,
            late_return_charges, total_amount, advance_payment, paid_amount,
            remaining_balance, status, notes
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          bookingNumber,
          customer_id,
          vehicle_id,
          req.user.id,
          pickup_datetime,
          return_datetime,
          rentalDays,
          rate,
          rentalCharges,
          deposit,
          disc,
          extra,
          totalAmount,
          advance,
          advance,
          remainingBalance,
          allowedStatus,
          notes || null
        );

      const bookingId = result.lastInsertRowid;

      if (allowedStatus === 'Confirmed' && vehicle.status === 'Available') {
        db.prepare("UPDATE vehicles SET status = 'Reserved', updated_at = datetime('now') WHERE id = ?").run(vehicle_id);
      }

      if (advance > 0) {
        const receiptNumber = generateSequence(settings.receipt_prefix || 'RCP', 'payments', 'receipt_number');
        db.prepare(`
          INSERT INTO payments (
            receipt_number, booking_id, invoice_id, customer_id, recorded_by,
            amount, payment_type, payment_method, notes
          ) VALUES (?, ?, NULL, ?, ?, ?, 'Advance', ?, ?)
        `).run(receiptNumber, bookingId, customer_id, req.user.id, advance, payment_method, `Advance payment for ${bookingNumber}`);
      }

      return db.prepare('SELECT * FROM bookings WHERE id = ?').get(bookingId);
    });

    const created = tx();
    logActivity(req, 'CREATE_BOOKING', 'booking', created.id, `Created booking ${created.booking_number}`);
    return res.status(201).json({ data: created });
  } catch (err) {
    return next(err);
  }
}

function update(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    const db = getDb();
    const body = req.body || {};

    const tx = db.transaction(() => {
      const existing = db.prepare('SELECT * FROM bookings WHERE id = ?').get(id);
      if (!existing) throw Object.assign(new Error('Booking not found'), { status: 404 });
      if (['Completed', 'Cancelled'].includes(existing.status)) {
        throw Object.assign(new Error(`Cannot edit a ${existing.status.toLowerCase()} booking`), { status: 400 });
      }

      const pickupDatetime = body.pickup_datetime || existing.pickup_datetime;
      const returnDatetime = body.return_datetime || existing.return_datetime;
      const vehicleId = body.vehicle_id !== undefined ? parseInt(body.vehicle_id, 10) : existing.vehicle_id;
      const customerId = body.customer_id !== undefined ? parseInt(body.customer_id, 10) : existing.customer_id;
      const rentalDays = calculateRentalDays(pickupDatetime, returnDatetime);

      const conflict = hasOverlappingBooking(vehicleId, pickupDatetime, returnDatetime, id);
      if (conflict) {
        throw Object.assign(new Error(`Overlaps with booking ${conflict.booking_number}`), { status: 409 });
      }

      const rate = body.daily_rate !== undefined ? Number(body.daily_rate) : Number(existing.daily_rate);
      const deposit = body.security_deposit !== undefined ? Number(body.security_deposit) : Number(existing.security_deposit);
      const disc = body.discount !== undefined ? Math.max(0, Number(body.discount)) : Number(existing.discount);
      const extra = body.additional_charges !== undefined ? Math.max(0, Number(body.additional_charges)) : Number(existing.additional_charges);
      const rentalCharges = Number((rentalDays * rate).toFixed(2));
      const totalAmount = Math.max(0, Number((rentalCharges + deposit + extra + Number(existing.late_return_charges) - disc).toFixed(2)));
      const nextStatus = body.status || existing.status;

      db.prepare(`
        UPDATE bookings
        SET customer_id = ?, vehicle_id = ?, pickup_datetime = ?, return_datetime = ?,
            rental_days = ?, daily_rate = ?, rental_charges = ?, security_deposit = ?,
            discount = ?, additional_charges = ?, total_amount = ?, status = ?, notes = ?,
            updated_at = datetime('now')
        WHERE id = ?
      `).run(
        customerId,
        vehicleId,
        pickupDatetime,
        returnDatetime,
        rentalDays,
        rate,
        rentalCharges,
        deposit,
        disc,
        extra,
        totalAmount,
        nextStatus,
        body.notes !== undefined ? body.notes : existing.notes,
        id
      );

      if (nextStatus === 'Confirmed' && existing.status === 'Pending') {
        db.prepare("UPDATE vehicles SET status = 'Reserved', updated_at = datetime('now') WHERE id = ? AND status = 'Available'").run(vehicleId);
      }

      return syncInvoiceAndBookingTotals(id);
    });

    const updated = tx();
    logActivity(req, 'UPDATE_BOOKING', 'booking', id, `Updated booking ${updated.booking_number}`);
    return res.json({ data: updated });
  } catch (err) {
    return next(err);
  }
}

function updateStatus(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    const { status } = req.body || {};
    const db = getDb();

    const tx = db.transaction(() => {
      const booking = db.prepare('SELECT * FROM bookings WHERE id = ?').get(id);
      if (!booking) throw Object.assign(new Error('Booking not found'), { status: 404 });

      if (status === 'Confirmed') {
        if (booking.status !== 'Pending') {
          throw Object.assign(new Error('Only pending bookings can be confirmed'), { status: 400 });
        }
        const conflict = hasOverlappingBooking(booking.vehicle_id, booking.pickup_datetime, booking.return_datetime, id);
        if (conflict) {
          throw Object.assign(new Error(`Overlaps with booking ${conflict.booking_number}`), { status: 409 });
        }
        db.prepare("UPDATE bookings SET status = 'Confirmed', updated_at = datetime('now') WHERE id = ?").run(id);
        db.prepare("UPDATE vehicles SET status = 'Reserved', updated_at = datetime('now') WHERE id = ? AND status = 'Available'").run(booking.vehicle_id);
      } else if (status === 'Cancelled') {
        if (['Completed', 'Cancelled'].includes(booking.status)) {
          throw Object.assign(new Error(`Booking is already ${booking.status}`), { status: 400 });
        }
        db.prepare("UPDATE bookings SET status = 'Cancelled', updated_at = datetime('now') WHERE id = ?").run(id);
        // Check if another active/confirmed booking exists for this vehicle
        const other = db
          .prepare("SELECT id FROM bookings WHERE vehicle_id = ? AND id != ? AND status IN ('Confirmed', 'Active') LIMIT 1")
          .get(booking.vehicle_id, id);
        if (!other) {
          db.prepare("UPDATE vehicles SET status = 'Available', updated_at = datetime('now') WHERE id = ? AND status IN ('Reserved', 'Rented')").run(booking.vehicle_id);
        }
        syncInvoiceAndBookingTotals(id);
      } else {
        throw Object.assign(new Error('Use Pickup/Return workflows to mark bookings Active or Completed'), { status: 400 });
      }

      return db.prepare('SELECT * FROM bookings WHERE id = ?').get(id);
    });

    const updated = tx();
    logActivity(req, 'BOOKING_STATUS', 'booking', id, `Booking ${updated.booking_number} set to ${updated.status}`);
    return res.json({ data: updated });
  } catch (err) {
    return next(err);
  }
}

function extendRental(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    const { new_return_datetime, notes } = req.body || {};
    if (!new_return_datetime) {
      return res.status(400).json({ message: 'New return date/time is required' });
    }
    const db = getDb();

    const tx = db.transaction(() => {
      const booking = db.prepare('SELECT * FROM bookings WHERE id = ?').get(id);
      if (!booking) throw Object.assign(new Error('Booking not found'), { status: 404 });
      if (!['Confirmed', 'Active'].includes(booking.status)) {
        throw Object.assign(new Error('Only confirmed or active bookings can be extended'), { status: 400 });
      }
      if (new Date(new_return_datetime) <= new Date(booking.return_datetime)) {
        throw Object.assign(new Error('New return date/time must be after current return date/time'), { status: 400 });
      }
      const conflict = hasOverlappingBooking(booking.vehicle_id, booking.pickup_datetime, new_return_datetime, id);
      if (conflict) {
        throw Object.assign(new Error(`Extension conflicts with booking ${conflict.booking_number}`), { status: 409 });
      }

      const rentalDays = calculateRentalDays(booking.pickup_datetime, new_return_datetime);
      const rentalCharges = Number((rentalDays * Number(booking.daily_rate)).toFixed(2));
      const totalAmount = Math.max(
        0,
        Number((rentalCharges + Number(booking.security_deposit) + Number(booking.additional_charges) + Number(booking.late_return_charges) - Number(booking.discount)).toFixed(2))
      );

      db.prepare(`
        UPDATE bookings
        SET return_datetime = ?, rental_days = ?, rental_charges = ?, total_amount = ?,
            notes = ?, updated_at = datetime('now')
        WHERE id = ?
      `).run(new_return_datetime, rentalDays, rentalCharges, totalAmount, notes || booking.notes, id);

      return syncInvoiceAndBookingTotals(id);
    });

    const updated = tx();
    logActivity(req, 'EXTEND_BOOKING', 'booking', id, `Extended booking ${updated.booking_number} to ${new_return_datetime}`);
    return res.json({ data: updated });
  } catch (err) {
    return next(err);
  }
}

module.exports = { list, calendar, getById, create, update, updateStatus, extendRental };

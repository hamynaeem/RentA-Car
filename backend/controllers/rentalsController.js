const { getDb } = require('../database/connection');
const { getSettings, logActivity, syncInvoiceAndBookingTotals } = require('../utils/helpers');

function listPickups(req, res, next) {
  try {
    const db = getDb();
    const rows = db
      .prepare(`
        SELECT p.*, b.booking_number, b.return_datetime,
               c.full_name AS customer_name,
               v.brand || ' ' || v.model AS vehicle_name, v.registration_number,
               u.full_name AS processed_by_name
        FROM rental_pickups p
        JOIN bookings b ON b.id = p.booking_id
        JOIN customers c ON c.id = b.customer_id
        JOIN vehicles v ON v.id = p.vehicle_id
        LEFT JOIN users u ON u.id = p.processed_by
        ORDER BY p.pickup_datetime DESC
      `)
      .all()
      .map((r) => ({ ...r, photos: JSON.parse(r.photos_json || '[]') }));
    return res.json({ data: rows });
  } catch (err) {
    return next(err);
  }
}

function listReturns(req, res, next) {
  try {
    const db = getDb();
    const rows = db
      .prepare(`
        SELECT r.*, b.booking_number, b.pickup_datetime,
               c.full_name AS customer_name,
               v.brand || ' ' || v.model AS vehicle_name, v.registration_number,
               u.full_name AS processed_by_name
        FROM rental_returns r
        JOIN bookings b ON b.id = r.booking_id
        JOIN customers c ON c.id = b.customer_id
        JOIN vehicles v ON v.id = r.vehicle_id
        LEFT JOIN users u ON u.id = r.processed_by
        ORDER BY r.return_datetime DESC
      `)
      .all();
    return res.json({ data: rows });
  } catch (err) {
    return next(err);
  }
}

function processPickup(req, res, next) {
  try {
    const bookingId = parseInt(req.params.bookingId, 10);
    const body = req.body || {};
    const db = getDb();

    const photos = (req.files || []).map((f) => `/uploads/pickups/${f.filename}`);

    const tx = db.transaction(() => {
      const booking = db.prepare('SELECT * FROM bookings WHERE id = ?').get(bookingId);
      if (!booking) throw Object.assign(new Error('Booking not found'), { status: 404 });

      if (booking.status !== 'Confirmed') {
        throw Object.assign(new Error('Vehicle pickup is only allowed when booking status is Confirmed'), { status: 400 });
      }

      const existingPickup = db.prepare('SELECT id FROM rental_pickups WHERE booking_id = ?').get(bookingId);
      if (existingPickup) {
        throw Object.assign(new Error('Pickup has already been recorded for this booking'), { status: 409 });
      }

      const startingMileage = parseInt(body.starting_mileage, 10);
      if (Number.isNaN(startingMileage) || startingMileage < 0) {
        throw Object.assign(new Error('Valid starting mileage is required'), { status: 400 });
      }

      const pickupDatetime = body.pickup_datetime || new Date().toISOString();
      const result = db
        .prepare(`
          INSERT INTO rental_pickups (
            booking_id, vehicle_id, processed_by, pickup_datetime,
            vehicle_condition, starting_mileage, fuel_level,
            existing_damage_notes, photos_json, customer_confirmed, notes
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          bookingId,
          booking.vehicle_id,
          req.user.id,
          pickupDatetime,
          body.vehicle_condition || 'Good',
          startingMileage,
          body.fuel_level || 'Full',
          body.existing_damage_notes || null,
          JSON.stringify(photos),
          body.customer_confirmed === false || body.customer_confirmed === 'false' ? 0 : 1,
          body.notes || null
        );

      db.prepare("UPDATE bookings SET status = 'Active', actual_pickup_datetime = ?, updated_at = datetime('now') WHERE id = ?").run(
        pickupDatetime,
        bookingId
      );
      db.prepare("UPDATE vehicles SET status = 'Rented', mileage = ?, updated_at = datetime('now') WHERE id = ?").run(
        startingMileage,
        booking.vehicle_id
      );

      return db.prepare('SELECT * FROM rental_pickups WHERE id = ?').get(result.lastInsertRowid);
    });

    const pickup = tx();
    logActivity(req, 'VEHICLE_PICKUP', 'rental', bookingId, `Processed pickup for booking ID ${bookingId}`);
    return res.status(201).json({ data: { ...pickup, photos: JSON.parse(pickup.photos_json || '[]') } });
  } catch (err) {
    return next(err);
  }
}

function processReturn(req, res, next) {
  try {
    const bookingId = parseInt(req.params.bookingId, 10);
    const body = req.body || {};
    const db = getDb();

    const tx = db.transaction(() => {
      const booking = db.prepare('SELECT * FROM bookings WHERE id = ?').get(bookingId);
      if (!booking) throw Object.assign(new Error('Booking not found'), { status: 404 });

      if (booking.status !== 'Active') {
        throw Object.assign(new Error('Vehicle return is only allowed when booking status is Active'), { status: 400 });
      }

      const existingReturn = db.prepare('SELECT id FROM rental_returns WHERE booking_id = ?').get(bookingId);
      if (existingReturn) {
        throw Object.assign(new Error('Return has already been recorded for this booking'), { status: 409 });
      }

      const pickup = db.prepare('SELECT * FROM rental_pickups WHERE booking_id = ?').get(bookingId);
      const endingMileage = parseInt(body.ending_mileage, 10);
      if (Number.isNaN(endingMileage) || endingMileage < 0) {
        throw Object.assign(new Error('Valid ending mileage is required'), { status: 400 });
      }
      if (pickup && endingMileage < pickup.starting_mileage) {
        throw Object.assign(
          new Error(`Ending mileage (${endingMileage}) cannot be less than starting mileage (${pickup.starting_mileage})`),
          { status: 400 }
        );
      }

      const settings = getSettings();
      const returnDatetime = body.return_datetime || new Date().toISOString();

      let lateCharges = body.late_return_charges !== undefined ? Math.max(0, Number(body.late_return_charges)) : null;
      if (lateCharges === null) {
        const expected = new Date(booking.return_datetime).getTime();
        const actual = new Date(returnDatetime).getTime();
        if (actual > expected) {
          const lateHours = Math.ceil((actual - expected) / (1000 * 60 * 60));
          lateCharges = Number((lateHours * Number(settings.late_fee_per_hour || 500)).toFixed(2));
        } else {
          lateCharges = 0;
        }
      }

      const extraCharges = Math.max(0, Number(body.additional_charges) || 0);
      const totalAdditional = Number(booking.additional_charges) + extraCharges;
      const finalTotal = Math.max(
        0,
        Number(
          (
            Number(booking.rental_charges) +
            Number(booking.security_deposit) +
            totalAdditional +
            lateCharges -
            Number(booking.discount)
          ).toFixed(2)
        )
      );

      const nextVehicleStatus = ['Available', 'Maintenance', 'Inactive'].includes(body.next_vehicle_status)
        ? body.next_vehicle_status
        : 'Available';

      const result = db
        .prepare(`
          INSERT INTO rental_returns (
            booking_id, vehicle_id, processed_by, return_datetime,
            ending_mileage, fuel_level, new_damage_notes,
            late_return_charges, additional_charges, final_total_amount,
            next_vehicle_status, notes
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          bookingId,
          booking.vehicle_id,
          req.user.id,
          returnDatetime,
          endingMileage,
          body.fuel_level || 'Full',
          body.new_damage_notes || null,
          lateCharges,
          extraCharges,
          finalTotal,
          nextVehicleStatus,
          body.notes || null
        );

      db.prepare(`
        UPDATE bookings
        SET status = 'Completed',
            actual_return_datetime = ?,
            late_return_charges = ?,
            additional_charges = ?,
            total_amount = ?,
            updated_at = datetime('now')
        WHERE id = ?
      `).run(returnDatetime, lateCharges, totalAdditional, finalTotal, bookingId);

      db.prepare("UPDATE vehicles SET status = ?, mileage = ?, updated_at = datetime('now') WHERE id = ?").run(
        nextVehicleStatus,
        endingMileage,
        booking.vehicle_id
      );

      syncInvoiceAndBookingTotals(bookingId);
      return db.prepare('SELECT * FROM rental_returns WHERE id = ?').get(result.lastInsertRowid);
    });

    const record = tx();
    logActivity(req, 'VEHICLE_RETURN', 'rental', bookingId, `Processed return for booking ID ${bookingId}`);
    return res.status(201).json({ data: record });
  } catch (err) {
    return next(err);
  }
}

module.exports = { listPickups, listReturns, processPickup, processReturn };

const { getDb } = require('../database/connection');
const { getPagination, hasOverlappingBooking, logActivity } = require('../utils/helpers');

function list(req, res, next) {
  try {
    const db = getDb();
    const { search = '', brand = '', vehicle_type = '', status = '' } = req.query;
    const { page, limit, offset } = getPagination(req.query);

    const clauses = [];
    const params = [];

    if (search.trim()) {
      const q = `%${search.trim()}%`;
      clauses.push('(registration_number LIKE ? OR brand LIKE ? OR model LIKE ? OR color LIKE ? OR vehicle_code LIKE ?)');
      params.push(q, q, q, q, q);
    }
    if (brand.trim()) {
      clauses.push('lower(brand) = lower(?)');
      params.push(brand.trim());
    }
    if (vehicle_type.trim()) {
      clauses.push('lower(vehicle_type) = lower(?)');
      params.push(vehicle_type.trim());
    }
    if (status.trim()) {
      clauses.push('status = ?');
      params.push(status.trim());
    }

    const whereSql = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const total = db.prepare(`SELECT COUNT(*) AS count FROM vehicles ${whereSql}`).get(...params).count;
    const rows = db
      .prepare(`SELECT * FROM vehicles ${whereSql} ORDER BY id DESC LIMIT ? OFFSET ?`)
      .all(...params, limit, offset);

    const brands = db.prepare('SELECT DISTINCT brand FROM vehicles ORDER BY brand ASC').all().map((r) => r.brand);
    const types = db.prepare('SELECT DISTINCT vehicle_type FROM vehicles ORDER BY vehicle_type ASC').all().map((r) => r.vehicle_type);

    return res.json({
      data: rows,
      meta: { total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) },
      filters: { brands, types },
    });
  } catch (err) {
    return next(err);
  }
}

function getById(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    const db = getDb();
    const vehicle = db.prepare('SELECT * FROM vehicles WHERE id = ?').get(id);
    if (!vehicle) {
      return res.status(404).json({ message: 'Vehicle not found' });
    }
    const images = db.prepare('SELECT * FROM vehicle_images WHERE vehicle_id = ? ORDER BY is_primary DESC, id DESC').all(id);
    const bookings = db
      .prepare(`
        SELECT b.id, b.booking_number, b.pickup_datetime, b.return_datetime, b.total_amount, b.status,
               c.full_name AS customer_name, c.phone AS customer_phone
        FROM bookings b
        JOIN customers c ON c.id = b.customer_id
        WHERE b.vehicle_id = ?
        ORDER BY b.pickup_datetime DESC
        LIMIT 20
      `)
      .all(id);

    return res.json({ data: { ...vehicle, images, bookings } });
  } catch (err) {
    return next(err);
  }
}

function create(req, res, next) {
  try {
    const db = getDb();
    const body = req.body || {};
    const required = ['registration_number', 'brand', 'model', 'manufacturing_year', 'color', 'vehicle_type', 'fuel_type', 'transmission'];
    for (const field of required) {
      if (!body[field]) {
        return res.status(400).json({ message: `${field.replace(/_/g, ' ')} is required` });
      }
    }

    const dailyRate = Number(body.daily_rate) || 0;
    const weeklyRate = Number(body.weekly_rate) || Number((dailyRate * 6).toFixed(2));
    const monthlyRate = Number(body.monthly_rate) || Number((dailyRate * 25).toFixed(2));
    const primaryImage = req.file ? `/uploads/vehicles/${req.file.filename}` : body.primary_image || null;

    const tx = db.transaction(() => {
      const result = db
        .prepare(`
          INSERT INTO vehicles (
            registration_number, brand, model, manufacturing_year, color,
            vehicle_type, fuel_type, transmission, seating_capacity,
            daily_rate, weekly_rate, monthly_rate, security_deposit,
            mileage, primary_image, insurance_expiry, registration_expiry,
            status, notes
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          String(body.registration_number).trim().toUpperCase(),
          String(body.brand).trim(),
          String(body.model).trim(),
          parseInt(body.manufacturing_year, 10),
          String(body.color).trim(),
          String(body.vehicle_type).trim(),
          String(body.fuel_type).trim(),
          String(body.transmission).trim(),
          parseInt(body.seating_capacity, 10) || 5,
          dailyRate,
          weeklyRate,
          monthlyRate,
          Number(body.security_deposit) || 0,
          parseInt(body.mileage, 10) || 0,
          primaryImage,
          body.insurance_expiry || null,
          body.registration_expiry || null,
          body.status || 'Available',
          body.notes || null
        );

      const vehicleId = result.lastInsertRowid;
      const code = `VEH-${String(vehicleId).padStart(4, '0')}`;
      db.prepare('UPDATE vehicles SET vehicle_code = ? WHERE id = ?').run(code, vehicleId);

      if (primaryImage) {
        db.prepare(`
          INSERT INTO vehicle_images (vehicle_id, image_url, caption, is_primary)
          VALUES (?, ?, ?, 1)
        `).run(vehicleId, primaryImage, `${body.brand} ${body.model}`);
      }

      return db.prepare('SELECT * FROM vehicles WHERE id = ?').get(vehicleId);
    });

    const created = tx();
    logActivity(req, 'CREATE_VEHICLE', 'vehicle', created.id, `Added vehicle ${created.registration_number}`);
    return res.status(201).json({ data: created });
  } catch (err) {
    return next(err);
  }
}

function update(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    const db = getDb();
    const existing = db.prepare('SELECT * FROM vehicles WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ message: 'Vehicle not found' });
    }

    const body = req.body || {};
    const primaryImage = req.file ? `/uploads/vehicles/${req.file.filename}` : (body.primary_image !== undefined ? body.primary_image : existing.primary_image);

    db.prepare(`
      UPDATE vehicles
      SET registration_number = ?, brand = ?, model = ?, manufacturing_year = ?, color = ?,
          vehicle_type = ?, fuel_type = ?, transmission = ?, seating_capacity = ?,
          daily_rate = ?, weekly_rate = ?, monthly_rate = ?, security_deposit = ?,
          mileage = ?, primary_image = ?, insurance_expiry = ?, registration_expiry = ?,
          status = ?, notes = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(
      body.registration_number !== undefined ? String(body.registration_number).trim().toUpperCase() : existing.registration_number,
      body.brand !== undefined ? String(body.brand).trim() : existing.brand,
      body.model !== undefined ? String(body.model).trim() : existing.model,
      body.manufacturing_year !== undefined ? parseInt(body.manufacturing_year, 10) : existing.manufacturing_year,
      body.color !== undefined ? String(body.color).trim() : existing.color,
      body.vehicle_type !== undefined ? String(body.vehicle_type).trim() : existing.vehicle_type,
      body.fuel_type !== undefined ? String(body.fuel_type).trim() : existing.fuel_type,
      body.transmission !== undefined ? String(body.transmission).trim() : existing.transmission,
      body.seating_capacity !== undefined ? parseInt(body.seating_capacity, 10) : existing.seating_capacity,
      body.daily_rate !== undefined ? Number(body.daily_rate) : existing.daily_rate,
      body.weekly_rate !== undefined ? Number(body.weekly_rate) : existing.weekly_rate,
      body.monthly_rate !== undefined ? Number(body.monthly_rate) : existing.monthly_rate,
      body.security_deposit !== undefined ? Number(body.security_deposit) : existing.security_deposit,
      body.mileage !== undefined ? parseInt(body.mileage, 10) : existing.mileage,
      primaryImage,
      body.insurance_expiry !== undefined ? body.insurance_expiry || null : existing.insurance_expiry,
      body.registration_expiry !== undefined ? body.registration_expiry || null : existing.registration_expiry,
      body.status !== undefined ? body.status : existing.status,
      body.notes !== undefined ? body.notes : existing.notes,
      id
    );

    if (req.file) {
      db.prepare('UPDATE vehicle_images SET is_primary = 0 WHERE vehicle_id = ?').run(id);
      db.prepare(`
        INSERT INTO vehicle_images (vehicle_id, image_url, caption, is_primary)
        VALUES (?, ?, ?, 1)
      `).run(id, primaryImage, `${existing.brand} ${existing.model}`);
    }

    const updated = db.prepare('SELECT * FROM vehicles WHERE id = ?').get(id);
    logActivity(req, 'UPDATE_VEHICLE', 'vehicle', id, `Updated vehicle ${updated.registration_number}`);
    return res.json({ data: updated });
  } catch (err) {
    return next(err);
  }
}

function remove(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    const db = getDb();
    const activeCount = db
      .prepare("SELECT COUNT(*) AS count FROM bookings WHERE vehicle_id = ? AND status IN ('Pending', 'Confirmed', 'Active')")
      .get(id).count;
    if (activeCount > 0) {
      return res.status(400).json({ message: 'Cannot delete a vehicle with active, confirmed, or pending bookings' });
    }
    const info = db.prepare('DELETE FROM vehicles WHERE id = ?').run(id);
    if (info.changes === 0) {
      return res.status(404).json({ message: 'Vehicle not found' });
    }
    logActivity(req, 'DELETE_VEHICLE', 'vehicle', id, `Deleted vehicle ID ${id}`);
    return res.json({ message: 'Vehicle deleted successfully' });
  } catch (err) {
    return next(err);
  }
}

function checkAvailability(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    const { pickup_datetime, return_datetime, exclude_booking_id } = req.query;
    const db = getDb();
    const vehicle = db.prepare('SELECT id, registration_number, status FROM vehicles WHERE id = ?').get(id);
    if (!vehicle) {
      return res.status(404).json({ message: 'Vehicle not found' });
    }
    if (['Maintenance', 'Inactive'].includes(vehicle.status)) {
      return res.json({ available: false, reason: `Vehicle is currently ${vehicle.status}` });
    }
    if (!pickup_datetime || !return_datetime) {
      return res.json({ available: vehicle.status === 'Available', status: vehicle.status });
    }
    const conflict = hasOverlappingBooking(id, pickup_datetime, return_datetime, exclude_booking_id ? parseInt(exclude_booking_id, 10) : null);
    if (conflict) {
      return res.json({
        available: false,
        reason: `Conflicts with booking ${conflict.booking_number} (${conflict.pickup_datetime} to ${conflict.return_datetime})`,
        conflict,
      });
    }
    return res.json({ available: true });
  } catch (err) {
    return next(err);
  }
}

function uploadImage(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    if (!req.file) {
      return res.status(400).json({ message: 'Image file is required' });
    }
    const db = getDb();
    const vehicle = db.prepare('SELECT * FROM vehicles WHERE id = ?').get(id);
    if (!vehicle) {
      return res.status(404).json({ message: 'Vehicle not found' });
    }
    const url = `/uploads/vehicles/${req.file.filename}`;
    const isPrimary = req.body.is_primary === 'true' || !vehicle.primary_image;
    if (isPrimary) {
      db.prepare('UPDATE vehicle_images SET is_primary = 0 WHERE vehicle_id = ?').run(id);
      db.prepare("UPDATE vehicles SET primary_image = ?, updated_at = datetime('now') WHERE id = ?").run(url, id);
    }
    const result = db
      .prepare('INSERT INTO vehicle_images (vehicle_id, image_url, caption, is_primary) VALUES (?, ?, ?, ?)')
      .run(id, url, req.body.caption || null, isPrimary ? 1 : 0);

    return res.status(201).json({ data: db.prepare('SELECT * FROM vehicle_images WHERE id = ?').get(result.lastInsertRowid) });
  } catch (err) {
    return next(err);
  }
}

module.exports = { list, getById, create, update, remove, checkAvailability, uploadImage };

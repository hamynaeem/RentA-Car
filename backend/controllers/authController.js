const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const config = require('../config/env');
const { getDb } = require('../database/connection');
const { logActivity } = require('../utils/helpers');

function sanitizeUser(user) {
  return {
    id: user.id,
    role_id: user.role_id,
    role_name: user.role_name,
    full_name: user.full_name,
    email: user.email,
    phone: user.phone,
    is_active: Boolean(user.is_active),
    last_login_at: user.last_login_at,
    permissions: typeof user.permissions === 'string' ? JSON.parse(user.permissions || '[]') : user.permissions || [],
    created_at: user.created_at,
  };
}

function login(req, res, next) {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required' });
    }

    const db = getDb();
    const user = db
      .prepare(`
        SELECT u.*, r.name AS role_name, r.permissions
        FROM users u
        JOIN roles r ON r.id = u.role_id
        WHERE lower(u.email) = lower(?)
      `)
      .get(email.trim());

    if (!user || !user.is_active) {
      return res.status(401).json({ message: 'Invalid credentials or inactive account' });
    }

    const match = bcrypt.compareSync(password, user.password_hash);
    if (!match) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    db.prepare("UPDATE users SET last_login_at = datetime('now'), updated_at = datetime('now') WHERE id = ?").run(user.id);

    const token = jwt.sign(
      { sub: user.id, role: user.role_name, email: user.email },
      config.jwtSecret,
      { expiresIn: config.jwtExpiresIn }
    );

    req.user = { id: user.id, full_name: user.full_name };
    logActivity(req, 'LOGIN', 'auth', user.id, `User logged in: ${user.email}`);

    return res.json({
      token,
      user: sanitizeUser(user),
    });
  } catch (err) {
    return next(err);
  }
}

function me(req, res) {
  return res.json({ user: req.user });
}

function changePassword(req, res, next) {
  try {
    const { currentPassword, newPassword } = req.body || {};
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ message: 'Current password and new password are required' });
    }
    if (String(newPassword).length < 6) {
      return res.status(400).json({ message: 'New password must be at least 6 characters' });
    }

    const db = getDb();
    const user = db.prepare('SELECT id, password_hash FROM users WHERE id = ?').get(req.user.id);
    if (!user || !bcrypt.compareSync(currentPassword, user.password_hash)) {
      return res.status(400).json({ message: 'Current password is incorrect' });
    }

    const newHash = bcrypt.hashSync(newPassword, 10);
    db.prepare("UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?").run(newHash, user.id);
    logActivity(req, 'CHANGE_PASSWORD', 'user', user.id, 'Changed own password');

    return res.json({ message: 'Password updated successfully' });
  } catch (err) {
    return next(err);
  }
}

function listRoles(req, res, next) {
  try {
    const db = getDb();
    const roles = db.prepare('SELECT * FROM roles ORDER BY id ASC').all().map((r) => ({
      ...r,
      permissions: JSON.parse(r.permissions || '[]'),
    }));
    return res.json({ data: roles });
  } catch (err) {
    return next(err);
  }
}

function listUsers(req, res, next) {
  try {
    const db = getDb();
    const users = db
      .prepare(`
        SELECT u.id, u.role_id, u.full_name, u.email, u.phone, u.is_active, u.last_login_at, u.created_at,
               r.name AS role_name, r.permissions
        FROM users u
        JOIN roles r ON r.id = u.role_id
        ORDER BY u.id ASC
      `)
      .all()
      .map(sanitizeUser);
    return res.json({ data: users });
  } catch (err) {
    return next(err);
  }
}

function createUser(req, res, next) {
  try {
    const { full_name, email, phone, password, role_id, is_active = 1 } = req.body || {};
    if (!full_name || !email || !password || !role_id) {
      return res.status(400).json({ message: 'Name, email, password, and role are required' });
    }
    const db = getDb();
    const passwordHash = bcrypt.hashSync(password, 10);
    const result = db
      .prepare(`
        INSERT INTO users (role_id, full_name, email, phone, password_hash, is_active)
        VALUES (?, ?, ?, ?, ?, ?)
      `)
      .run(role_id, full_name.trim(), email.trim().toLowerCase(), phone || null, passwordHash, is_active ? 1 : 0);

    const created = db
      .prepare(`
        SELECT u.id, u.role_id, u.full_name, u.email, u.phone, u.is_active, u.last_login_at, u.created_at,
               r.name AS role_name, r.permissions
        FROM users u JOIN roles r ON r.id = u.role_id WHERE u.id = ?
      `)
      .get(result.lastInsertRowid);

    logActivity(req, 'CREATE_USER', 'user', created.id, `Created user ${created.email}`);
    return res.status(201).json({ data: sanitizeUser(created) });
  } catch (err) {
    return next(err);
  }
}

function updateUser(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    const { full_name, email, phone, role_id, is_active, password } = req.body || {};
    const db = getDb();
    const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ message: 'User not found' });
    }

    const hash = password && String(password).trim() ? bcrypt.hashSync(password, 10) : existing.password_hash;
    db.prepare(`
      UPDATE users
      SET full_name = ?, email = ?, phone = ?, role_id = ?, is_active = ?, password_hash = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(
      full_name !== undefined ? full_name.trim() : existing.full_name,
      email !== undefined ? email.trim().toLowerCase() : existing.email,
      phone !== undefined ? phone : existing.phone,
      role_id !== undefined ? role_id : existing.role_id,
      is_active !== undefined ? (is_active ? 1 : 0) : existing.is_active,
      hash,
      id
    );

    const updated = db
      .prepare(`
        SELECT u.id, u.role_id, u.full_name, u.email, u.phone, u.is_active, u.last_login_at, u.created_at,
               r.name AS role_name, r.permissions
        FROM users u JOIN roles r ON r.id = u.role_id WHERE u.id = ?
      `)
      .get(id);

    logActivity(req, 'UPDATE_USER', 'user', id, `Updated user ${updated.email}`);
    return res.json({ data: sanitizeUser(updated) });
  } catch (err) {
    return next(err);
  }
}

function deleteUser(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    if (id === req.user.id) {
      return res.status(400).json({ message: 'You cannot delete your own account' });
    }
    const db = getDb();
    const info = db.prepare('DELETE FROM users WHERE id = ?').run(id);
    if (info.changes === 0) {
      return res.status(404).json({ message: 'User not found' });
    }
    logActivity(req, 'DELETE_USER', 'user', id, `Deleted user ID ${id}`);
    return res.json({ message: 'User deleted successfully' });
  } catch (err) {
    return next(err);
  }
}

module.exports = { login, me, changePassword, listRoles, listUsers, createUser, updateUser, deleteUser };

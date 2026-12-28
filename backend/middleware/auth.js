const jwt = require('jsonwebtoken');
const config = require('../config/env');
const { getDb } = require('../database/connection');

function authenticate(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;

  if (!token) {
    return res.status(401).json({ message: 'Authentication required' });
  }

  try {
    const payload = jwt.verify(token, config.jwtSecret);
    const db = getDb();
    const user = db
      .prepare(`
        SELECT u.id, u.full_name, u.email, u.phone, u.is_active, u.role_id, r.name AS role_name, r.permissions
        FROM users u
        JOIN roles r ON r.id = u.role_id
        WHERE u.id = ?
      `)
      .get(payload.sub);

    if (!user || !user.is_active) {
      return res.status(401).json({ message: 'Account not found or inactive' });
    }

    req.user = {
      ...user,
      permissions: JSON.parse(user.permissions || '[]'),
    };
    return next();
  } catch (err) {
    return res.status(401).json({ message: 'Invalid or expired token' });
  }
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ message: 'Authentication required' });
    }
    if (!allowedRoles.includes(req.user.role_name)) {
      return res.status(403).json({ message: 'Insufficient permissions for this action' });
    }
    return next();
  };
}

function requirePermission(permission) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ message: 'Authentication required' });
    }
    const perms = req.user.permissions || [];
    if (perms.includes('*') || perms.includes(permission)) {
      return next();
    }
    return res.status(403).json({ message: 'Access denied' });
  };
}

module.exports = { authenticate, requireRole, requirePermission };

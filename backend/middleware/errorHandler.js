function errorHandler(err, req, res, next) {
  console.error('[API Error]', err);

  if (err && err.code === 'SQLITE_CONSTRAINT_UNIQUE') {
    const match = /UNIQUE constraint failed: ([\w.]+)/.exec(err.message || '');
    const field = match ? match[1] : 'field';
    return res.status(409).json({ message: `Duplicate value for ${field}` });
  }

  if (err && err.code === 'SQLITE_CONSTRAINT_FOREIGNKEY') {
    return res.status(400).json({ message: 'Related record does not exist or is referenced by other records' });
  }

  if (err && err.code === 'SQLITE_CONSTRAINT_CHECK') {
    return res.status(400).json({ message: 'Value violates allowed constraints' });
  }

  if (err && err.name === 'MulterError') {
    return res.status(400).json({ message: err.message });
  }

  const status = err.status || 500;
  return res.status(status).json({
    message: err.message || 'Internal server error',
  });
}

function notFound(req, res) {
  return res.status(404).json({ message: `Route not found: ${req.method} ${req.originalUrl}` });
}

module.exports = { errorHandler, notFound };

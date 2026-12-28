const path = require('path');
const fs = require('fs');
const express = require('express');
const cors = require('cors');
const config = require('./config/env');
const { seedDatabase } = require('./database/seed');
const apiRoutes = require('./routes/api');
const { errorHandler, notFound } = require('./middleware/errorHandler');

// Ensure upload directories exist
['vehicles', 'pickups', 'company'].forEach((dir) => {
  const full = path.join(config.uploadDir, dir);
  if (!fs.existsSync(full)) {
    fs.mkdirSync(full, { recursive: true });
  }
});

// Initialize schema and seed base configuration/admin account
seedDatabase();

const app = express();

app.use(
  cors({
    origin: true,
    credentials: true,
  })
);
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Static uploads
app.use('/uploads', express.static(config.uploadDir));

// API routes
app.use('/api', apiRoutes);

// 404 & Error handling
app.use(notFound);
app.use(errorHandler);

app.listen(config.port, () => {
  console.log(`Rent a Car API server running at http://localhost:${config.port}`);
  console.log(`Database path: ${config.dbPath}`);
});

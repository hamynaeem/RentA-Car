const fs = require('fs');
const path = require('path');
const multer = require('multer');
const config = require('../config/env');

function ensureDir(dir) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function createImageUploader(subdir) {
  const targetDir = path.join(config.uploadDir, subdir);
  ensureDir(targetDir);

  const storage = multer.diskStorage({
    destination: (req, file, cb) => {
      ensureDir(targetDir);
      cb(null, targetDir);
    },
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase() || '.jpg';
      const base = `${Date.now()}-${Math.round(Math.random() * 1e6)}`;
      cb(null, `${base}${ext}`);
    },
  });

  const fileFilter = (req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only image files (JPEG, PNG, WEBP, GIF) are allowed'));
    }
  };

  return multer({
    storage,
    fileFilter,
    limits: { fileSize: 5 * 1024 * 1024 },
  });
}

const backupDir = path.join(__dirname, '..', 'backups');
ensureDir(backupDir);

const uploadBackup = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => {
      ensureDir(backupDir);
      cb(null, backupDir);
    },
    filename: (req, file, cb) => {
      cb(null, `restore-${Date.now()}.db`);
    },
  }),
  limits: { fileSize: 100 * 1024 * 1024 },
});

module.exports = {
  uploadVehicleImage: createImageUploader('vehicles'),
  uploadPickupPhotos: createImageUploader('pickups'),
  uploadLogo: createImageUploader('company'),
  uploadBackup,
};

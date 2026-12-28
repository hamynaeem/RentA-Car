const express = require('express');
const { authenticate, requireRole } = require('../middleware/auth');
const { uploadVehicleImage, uploadPickupPhotos, uploadLogo, uploadBackup } = require('../middleware/upload');

const authCtrl = require('../controllers/authController');
const dashboardCtrl = require('../controllers/dashboardController');
const vehiclesCtrl = require('../controllers/vehiclesController');
const customersCtrl = require('../controllers/customersController');
const bookingsCtrl = require('../controllers/bookingsController');
const rentalsCtrl = require('../controllers/rentalsController');
const invoicesCtrl = require('../controllers/invoicesController');
const paymentsCtrl = require('../controllers/paymentsController');
const expensesCtrl = require('../controllers/expensesController');
const reportsCtrl = require('../controllers/reportsController');
const settingsCtrl = require('../controllers/settingsController');

const router = express.Router();

// Health check
router.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'Rent a Car Management System API', timestamp: new Date().toISOString() });
});

// Auth (public login)
router.post('/auth/login', authCtrl.login);

// Protected routes below
router.use(authenticate);

// Auth profile & user management
router.get('/auth/me', authCtrl.me);
router.post('/auth/change-password', authCtrl.changePassword);
router.get('/roles', requireRole('admin'), authCtrl.listRoles);
router.get('/users', requireRole('admin'), authCtrl.listUsers);
router.post('/users', requireRole('admin'), authCtrl.createUser);
router.put('/users/:id', requireRole('admin'), authCtrl.updateUser);
router.delete('/users/:id', requireRole('admin'), authCtrl.deleteUser);

// Dashboard
router.get('/dashboard/summary', dashboardCtrl.getSummary);

// Vehicles
router.get('/vehicles', vehiclesCtrl.list);
router.get('/vehicles/:id', vehiclesCtrl.getById);
router.get('/vehicles/:id/availability', vehiclesCtrl.checkAvailability);
router.post('/vehicles', uploadVehicleImage.single('image'), vehiclesCtrl.create);
router.put('/vehicles/:id', uploadVehicleImage.single('image'), vehiclesCtrl.update);
router.delete('/vehicles/:id', requireRole('admin'), vehiclesCtrl.remove);
router.post('/vehicles/:id/images', uploadVehicleImage.single('image'), vehiclesCtrl.uploadImage);

// Customers
router.get('/customers', customersCtrl.list);
router.get('/customers/:id', customersCtrl.getById);
router.post('/customers', customersCtrl.create);
router.put('/customers/:id', customersCtrl.update);
router.delete('/customers/:id', requireRole('admin'), customersCtrl.remove);

// Bookings
router.get('/bookings', bookingsCtrl.list);
router.get('/bookings/calendar', bookingsCtrl.calendar);
router.get('/bookings/:id', bookingsCtrl.getById);
router.post('/bookings', bookingsCtrl.create);
router.put('/bookings/:id', bookingsCtrl.update);
router.patch('/bookings/:id/status', bookingsCtrl.updateStatus);
router.post('/bookings/:id/extend', bookingsCtrl.extendRental);

// Rentals (Pickup & Return)
router.get('/rentals/pickups', rentalsCtrl.listPickups);
router.get('/rentals/returns', rentalsCtrl.listReturns);
router.post('/rentals/:bookingId/pickup', uploadPickupPhotos.array('photos', 6), rentalsCtrl.processPickup);
router.post('/rentals/:bookingId/return', rentalsCtrl.processReturn);

// Invoices
router.get('/invoices', invoicesCtrl.list);
router.get('/invoices/:id', invoicesCtrl.getById);
router.post('/invoices/generate/:bookingId', invoicesCtrl.generate);
router.get('/invoices/:id/pdf', invoicesCtrl.downloadPdf);

// Payments
router.get('/payments', paymentsCtrl.list);
router.post('/payments', paymentsCtrl.create);
router.get('/payments/daily-collection', paymentsCtrl.dailyCollection);

// Expenses
router.get('/expense-categories', expensesCtrl.listCategories);
router.post('/expense-categories', requireRole('admin'), expensesCtrl.createCategory);
router.get('/expenses', expensesCtrl.list);
router.post('/expenses', expensesCtrl.create);
router.put('/expenses/:id', expensesCtrl.update);
router.delete('/expenses/:id', requireRole('admin'), expensesCtrl.remove);

// Reports
router.get('/reports/:type/export', reportsCtrl.exportReport);
router.get('/reports/:type', reportsCtrl.getReport);

// Settings, Logs, Backup & Restore
router.get('/settings', settingsCtrl.getCompanySettings);
router.put('/settings', requireRole('admin'), settingsCtrl.updateCompanySettings);
router.post('/settings/logo', requireRole('admin'), uploadLogo.single('logo'), settingsCtrl.uploadCompanyLogo);
router.get('/activity-logs', requireRole('admin'), settingsCtrl.getActivityLogs);
router.get('/settings/backup', requireRole('admin'), settingsCtrl.downloadBackup);
router.post('/settings/restore', requireRole('admin'), uploadBackup.single('backup'), settingsCtrl.uploadRestoreBackup);

module.exports = router;

const { getDb } = require('../database/connection');

function getSummary(req, res, next) {
  try {
    const db = getDb();

    const vehicleCounts = db
      .prepare(`
        SELECT
          COUNT(*) AS total,
          SUM(CASE WHEN status = 'Available' THEN 1 ELSE 0 END) AS available,
          SUM(CASE WHEN status = 'Reserved' THEN 1 ELSE 0 END) AS reserved,
          SUM(CASE WHEN status = 'Rented' THEN 1 ELSE 0 END) AS rented,
          SUM(CASE WHEN status = 'Maintenance' THEN 1 ELSE 0 END) AS maintenance,
          SUM(CASE WHEN status = 'Inactive' THEN 1 ELSE 0 END) AS inactive
        FROM vehicles
      `)
      .get();

    const customerCount = db.prepare('SELECT COUNT(*) AS total FROM customers').get().total;

    const bookingCounts = db
      .prepare(`
        SELECT
          COUNT(*) AS total,
          SUM(CASE WHEN status = 'Pending' THEN 1 ELSE 0 END) AS pending,
          SUM(CASE WHEN status = 'Confirmed' THEN 1 ELSE 0 END) AS confirmed,
          SUM(CASE WHEN status = 'Active' THEN 1 ELSE 0 END) AS active,
          SUM(CASE WHEN status = 'Completed' THEN 1 ELSE 0 END) AS completed,
          SUM(CASE WHEN status = 'Cancelled' THEN 1 ELSE 0 END) AS cancelled,
          SUM(CASE WHEN date(booking_date) = date('now') THEN 1 ELSE 0 END) AS today
        FROM bookings
      `)
      .get();

    const revenueRow = db
      .prepare(`
        SELECT
          COALESCE(SUM(CASE WHEN payment_type = 'Refund' THEN -amount ELSE amount END), 0) AS total_revenue
        FROM payments
      `)
      .get();

    const pendingRow = db
      .prepare(`
        SELECT COALESCE(SUM(remaining_balance), 0) AS pending_payments
        FROM bookings
        WHERE status != 'Cancelled'
      `)
      .get();

    const expensesRow = db
      .prepare('SELECT COALESCE(SUM(amount), 0) AS total_expenses FROM expenses')
      .get();

    // Monthly revenue for last 12 months
    const monthlyRevenue = db
      .prepare(`
        SELECT
          strftime('%Y-%m', payment_date) AS month,
          COALESCE(SUM(CASE WHEN payment_type = 'Refund' THEN -amount ELSE amount END), 0) AS revenue
        FROM payments
        WHERE payment_date >= date('now', '-11 months', 'start of month')
        GROUP BY strftime('%Y-%m', payment_date)
        ORDER BY month ASC
      `)
      .all();

    const monthlyExpenses = db
      .prepare(`
        SELECT
          strftime('%Y-%m', expense_date) AS month,
          COALESCE(SUM(amount), 0) AS expenses
        FROM expenses
        WHERE expense_date >= date('now', '-11 months', 'start of month')
        GROUP BY strftime('%Y-%m', expense_date)
        ORDER BY month ASC
      `)
      .all();

    const monthMap = new Map();
    const now = new Date();
    for (let i = 11; i >= 0; i -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      monthMap.set(key, { month: key, revenue: 0, expenses: 0 });
    }
    for (const r of monthlyRevenue) {
      if (monthMap.has(r.month)) monthMap.get(r.month).revenue = Number(r.revenue) || 0;
    }
    for (const e of monthlyExpenses) {
      if (monthMap.has(e.month)) monthMap.get(e.month).expenses = Number(e.expenses) || 0;
    }

    const recentBookings = db
      .prepare(`
        SELECT b.id, b.booking_number, b.pickup_datetime, b.return_datetime,
               b.total_amount, b.remaining_balance, b.status,
               c.full_name AS customer_name, c.phone AS customer_phone,
               v.brand || ' ' || v.model AS vehicle_name, v.registration_number
        FROM bookings b
        JOIN customers c ON c.id = b.customer_id
        JOIN vehicles v ON v.id = b.vehicle_id
        ORDER BY b.created_at DESC
        LIMIT 8
      `)
      .all();

    const recentTransactions = db
      .prepare(`
        SELECT p.id, p.receipt_number, p.payment_date, p.amount, p.payment_type, p.payment_method,
               c.full_name AS customer_name, b.booking_number
        FROM payments p
        JOIN customers c ON c.id = p.customer_id
        JOIN bookings b ON b.id = p.booking_id
        ORDER BY p.payment_date DESC, p.id DESC
        LIMIT 8
      `)
      .all();

    return res.json({
      kpis: {
        total_vehicles: vehicleCounts.total || 0,
        available_vehicles: vehicleCounts.available || 0,
        reserved_vehicles: vehicleCounts.reserved || 0,
        rented_vehicles: vehicleCounts.rented || 0,
        maintenance_vehicles: vehicleCounts.maintenance || 0,
        inactive_vehicles: vehicleCounts.inactive || 0,
        total_customers: customerCount || 0,
        active_bookings: bookingCounts.active || 0,
        today_bookings: bookingCounts.today || 0,
        total_revenue: Number(revenueRow.total_revenue) || 0,
        pending_payments: Number(pendingRow.pending_payments) || 0,
        total_expenses: Number(expensesRow.total_expenses) || 0,
        net_profit: Number((Number(revenueRow.total_revenue) - Number(expensesRow.total_expenses)).toFixed(2)),
      },
      booking_stats: {
        total: bookingCounts.total || 0,
        pending: bookingCounts.pending || 0,
        confirmed: bookingCounts.confirmed || 0,
        active: bookingCounts.active || 0,
        completed: bookingCounts.completed || 0,
        cancelled: bookingCounts.cancelled || 0,
      },
      monthly_series: Array.from(monthMap.values()),
      recent_bookings: recentBookings,
      recent_transactions: recentTransactions,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = { getSummary };

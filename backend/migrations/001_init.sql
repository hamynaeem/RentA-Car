-- Initial schema for Rent a Car Management System
CREATE TABLE IF NOT EXISTS roles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  description TEXT,
  permissions TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  role_id INTEGER NOT NULL,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  phone TEXT,
  password_hash TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  last_login_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS vehicles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  vehicle_code TEXT UNIQUE,
  registration_number TEXT NOT NULL UNIQUE,
  brand TEXT NOT NULL,
  model TEXT NOT NULL,
  manufacturing_year INTEGER NOT NULL,
  color TEXT NOT NULL,
  vehicle_type TEXT NOT NULL,
  fuel_type TEXT NOT NULL,
  transmission TEXT NOT NULL,
  seating_capacity INTEGER NOT NULL DEFAULT 5,
  daily_rate REAL NOT NULL DEFAULT 0,
  weekly_rate REAL NOT NULL DEFAULT 0,
  monthly_rate REAL NOT NULL DEFAULT 0,
  security_deposit REAL NOT NULL DEFAULT 0,
  mileage INTEGER NOT NULL DEFAULT 0,
  primary_image TEXT,
  insurance_expiry TEXT,
  registration_expiry TEXT,
  status TEXT NOT NULL DEFAULT 'Available'
    CHECK (status IN ('Available', 'Reserved', 'Rented', 'Maintenance', 'Inactive')),
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS vehicle_images (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  vehicle_id INTEGER NOT NULL,
  image_url TEXT NOT NULL,
  caption TEXT,
  is_primary INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS customers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_code TEXT UNIQUE,
  full_name TEXT NOT NULL,
  cnic TEXT NOT NULL UNIQUE,
  phone TEXT NOT NULL,
  email TEXT,
  address TEXT,
  city TEXT,
  driving_license_number TEXT NOT NULL UNIQUE,
  license_expiry TEXT,
  registration_date TEXT NOT NULL DEFAULT (date('now')),
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS bookings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  booking_number TEXT NOT NULL UNIQUE,
  customer_id INTEGER NOT NULL,
  vehicle_id INTEGER NOT NULL,
  created_by INTEGER,
  booking_date TEXT NOT NULL DEFAULT (datetime('now')),
  pickup_datetime TEXT NOT NULL,
  return_datetime TEXT NOT NULL,
  actual_pickup_datetime TEXT,
  actual_return_datetime TEXT,
  rental_days INTEGER NOT NULL DEFAULT 1,
  daily_rate REAL NOT NULL DEFAULT 0,
  rental_charges REAL NOT NULL DEFAULT 0,
  security_deposit REAL NOT NULL DEFAULT 0,
  discount REAL NOT NULL DEFAULT 0,
  additional_charges REAL NOT NULL DEFAULT 0,
  late_return_charges REAL NOT NULL DEFAULT 0,
  total_amount REAL NOT NULL DEFAULT 0,
  advance_payment REAL NOT NULL DEFAULT 0,
  paid_amount REAL NOT NULL DEFAULT 0,
  remaining_balance REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'Pending'
    CHECK (status IN ('Pending', 'Confirmed', 'Active', 'Completed', 'Cancelled')),
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE RESTRICT,
  FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE RESTRICT,
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS rental_pickups (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  booking_id INTEGER NOT NULL UNIQUE,
  vehicle_id INTEGER NOT NULL,
  processed_by INTEGER,
  pickup_datetime TEXT NOT NULL DEFAULT (datetime('now')),
  vehicle_condition TEXT NOT NULL,
  starting_mileage INTEGER NOT NULL,
  fuel_level TEXT NOT NULL,
  existing_damage_notes TEXT,
  photos_json TEXT NOT NULL DEFAULT '[]',
  customer_confirmed INTEGER NOT NULL DEFAULT 1,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE RESTRICT,
  FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE RESTRICT,
  FOREIGN KEY (processed_by) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS rental_returns (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  booking_id INTEGER NOT NULL UNIQUE,
  vehicle_id INTEGER NOT NULL,
  processed_by INTEGER,
  return_datetime TEXT NOT NULL DEFAULT (datetime('now')),
  ending_mileage INTEGER NOT NULL,
  fuel_level TEXT NOT NULL,
  new_damage_notes TEXT,
  late_return_charges REAL NOT NULL DEFAULT 0,
  additional_charges REAL NOT NULL DEFAULT 0,
  final_total_amount REAL NOT NULL DEFAULT 0,
  next_vehicle_status TEXT NOT NULL DEFAULT 'Available'
    CHECK (next_vehicle_status IN ('Available', 'Maintenance', 'Inactive')),
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE RESTRICT,
  FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE RESTRICT,
  FOREIGN KEY (processed_by) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS invoices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  invoice_number TEXT NOT NULL UNIQUE,
  booking_id INTEGER NOT NULL UNIQUE,
  customer_id INTEGER NOT NULL,
  vehicle_id INTEGER NOT NULL,
  issued_by INTEGER,
  invoice_date TEXT NOT NULL DEFAULT (date('now')),
  due_date TEXT,
  rental_charges REAL NOT NULL DEFAULT 0,
  security_deposit REAL NOT NULL DEFAULT 0,
  discount REAL NOT NULL DEFAULT 0,
  additional_charges REAL NOT NULL DEFAULT 0,
  late_return_charges REAL NOT NULL DEFAULT 0,
  total_amount REAL NOT NULL DEFAULT 0,
  paid_amount REAL NOT NULL DEFAULT 0,
  outstanding_balance REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'Unpaid'
    CHECK (status IN ('Unpaid', 'Partial', 'Paid', 'Refunded', 'Cancelled')),
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE RESTRICT,
  FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE RESTRICT,
  FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE RESTRICT,
  FOREIGN KEY (issued_by) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  receipt_number TEXT NOT NULL UNIQUE,
  booking_id INTEGER NOT NULL,
  invoice_id INTEGER,
  customer_id INTEGER NOT NULL,
  recorded_by INTEGER,
  payment_date TEXT NOT NULL DEFAULT (datetime('now')),
  amount REAL NOT NULL,
  payment_type TEXT NOT NULL DEFAULT 'Payment'
    CHECK (payment_type IN ('Advance', 'Payment', 'Partial', 'Deposit', 'Refund')),
  payment_method TEXT NOT NULL DEFAULT 'Cash'
    CHECK (payment_method IN ('Cash', 'Bank Transfer', 'Credit/Debit Card', 'Other')),
  reference_number TEXT,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE RESTRICT,
  FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE SET NULL,
  FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE RESTRICT,
  FOREIGN KEY (recorded_by) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS expense_categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  description TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS expenses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  category_id INTEGER NOT NULL,
  vehicle_id INTEGER,
  recorded_by INTEGER,
  expense_date TEXT NOT NULL DEFAULT (date('now')),
  amount REAL NOT NULL,
  vendor TEXT,
  reference_number TEXT,
  description TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (category_id) REFERENCES expense_categories(id) ON DELETE RESTRICT,
  FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE SET NULL,
  FOREIGN KEY (recorded_by) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS company_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  company_name TEXT NOT NULL DEFAULT 'Apex Rent a Car',
  logo_url TEXT,
  address TEXT DEFAULT 'Main Boulevard, Gulberg III, Lahore, Pakistan',
  phone TEXT DEFAULT '+92-300-1234567',
  email TEXT DEFAULT 'info@rentacar.pk',
  website TEXT DEFAULT 'www.rentacar.pk',
  currency TEXT NOT NULL DEFAULT 'PKR',
  date_format TEXT NOT NULL DEFAULT 'YYYY-MM-DD',
  invoice_prefix TEXT NOT NULL DEFAULT 'INV',
  booking_prefix TEXT NOT NULL DEFAULT 'BK',
  receipt_prefix TEXT NOT NULL DEFAULT 'RCP',
  invoice_footer TEXT DEFAULT 'Thank you for choosing Apex Rent a Car.',
  tax_percentage REAL NOT NULL DEFAULT 0,
  late_fee_per_hour REAL NOT NULL DEFAULT 500,
  default_security_deposit REAL NOT NULL DEFAULT 25000,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS activity_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  user_name TEXT,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id INTEGER,
  details TEXT,
  ip_address TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
);

-- Indexes for fast searching, filtering, and overlap checks
CREATE INDEX IF NOT EXISTS idx_vehicles_status ON vehicles(status);
CREATE INDEX IF NOT EXISTS idx_vehicles_brand ON vehicles(brand);
CREATE INDEX IF NOT EXISTS idx_vehicles_type ON vehicles(vehicle_type);
CREATE INDEX IF NOT EXISTS idx_customers_phone ON customers(phone);
CREATE INDEX IF NOT EXISTS idx_customers_name ON customers(full_name);
CREATE INDEX IF NOT EXISTS idx_bookings_vehicle_dates ON bookings(vehicle_id, pickup_datetime, return_datetime);
CREATE INDEX IF NOT EXISTS idx_bookings_customer ON bookings(customer_id);
CREATE INDEX IF NOT EXISTS idx_bookings_status ON bookings(status);
CREATE INDEX IF NOT EXISTS idx_bookings_pickup ON bookings(pickup_datetime);
CREATE INDEX IF NOT EXISTS idx_invoices_customer ON invoices(customer_id);
CREATE INDEX IF NOT EXISTS idx_invoices_status ON invoices(status);
CREATE INDEX IF NOT EXISTS idx_payments_booking ON payments(booking_id);
CREATE INDEX IF NOT EXISTS idx_payments_date ON payments(payment_date);
CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses(expense_date);
CREATE INDEX IF NOT EXISTS idx_expenses_category ON expenses(category_id);
CREATE INDEX IF NOT EXISTS idx_activity_logs_created ON activity_logs(created_at);

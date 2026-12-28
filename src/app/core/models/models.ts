export interface User {
  id: number;
  role_id: number;
  role_name: 'admin' | 'staff' | string;
  full_name: string;
  email: string;
  phone?: string;
  is_active: boolean;
  last_login_at?: string;
  permissions: string[];
  created_at?: string;
}

export interface Role {
  id: number;
  name: string;
  description: string;
  permissions: string[];
}

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface ApiListResponse<T> {
  data: T[];
  meta?: PaginationMeta;
  filters?: { brands: string[]; types: string[] };
  total_amount?: number;
}

export interface Vehicle {
  id: number;
  vehicle_code?: string;
  registration_number: string;
  brand: string;
  model: string;
  manufacturing_year: number;
  color: string;
  vehicle_type: string;
  fuel_type: string;
  transmission: string;
  seating_capacity: number;
  daily_rate: number;
  weekly_rate: number;
  monthly_rate: number;
  security_deposit: number;
  mileage: number;
  primary_image?: string | null;
  insurance_expiry?: string | null;
  registration_expiry?: string | null;
  status: 'Available' | 'Reserved' | 'Rented' | 'Maintenance' | 'Inactive';
  notes?: string | null;
  images?: { id: number; image_url: string; caption?: string; is_primary: number }[];
  bookings?: Booking[];
}

export interface Customer {
  id: number;
  customer_code?: string;
  full_name: string;
  cnic: string;
  phone: string;
  email?: string | null;
  address?: string | null;
  city?: string | null;
  driving_license_number: string;
  license_expiry?: string | null;
  registration_date?: string;
  notes?: string | null;
  total_bookings?: number;
  outstanding_balance?: number;
  bookings?: Booking[];
  payments?: Payment[];
}

export interface Booking {
  id: number;
  booking_number: string;
  customer_id: number;
  vehicle_id: number;
  customer_name?: string;
  customer_phone?: string;
  customer_cnic?: string;
  customer_email?: string;
  driving_license_number?: string;
  brand?: string;
  model?: string;
  vehicle_name?: string;
  registration_number?: string;
  vehicle_status?: string;
  booking_date?: string;
  pickup_datetime: string;
  return_datetime: string;
  actual_pickup_datetime?: string | null;
  actual_return_datetime?: string | null;
  rental_days: number;
  daily_rate: number;
  rental_charges: number;
  security_deposit: number;
  discount: number;
  additional_charges: number;
  late_return_charges: number;
  total_amount: number;
  advance_payment: number;
  paid_amount: number;
  remaining_balance: number;
  status: 'Pending' | 'Confirmed' | 'Active' | 'Completed' | 'Cancelled';
  notes?: string | null;
  invoice_id?: number | null;
  pickup_id?: number | null;
  return_id?: number | null;
  pickup?: any;
  return_record?: any;
  invoice?: Invoice | null;
  payments?: Payment[];
}

export interface Invoice {
  id: number;
  invoice_number: string;
  booking_id: number;
  customer_id: number;
  vehicle_id: number;
  booking_number?: string;
  customer_name?: string;
  customer_cnic?: string;
  customer_phone?: string;
  customer_email?: string;
  customer_address?: string;
  vehicle_name?: string;
  brand?: string;
  model?: string;
  registration_number?: string;
  color?: string;
  manufacturing_year?: number;
  pickup_datetime?: string;
  return_datetime?: string;
  rental_days?: number;
  daily_rate?: number;
  invoice_date: string;
  due_date?: string;
  rental_charges: number;
  security_deposit: number;
  discount: number;
  additional_charges: number;
  late_return_charges: number;
  total_amount: number;
  paid_amount: number;
  outstanding_balance: number;
  status: 'Unpaid' | 'Partial' | 'Paid' | 'Refunded' | 'Cancelled';
  notes?: string | null;
  payments?: Payment[];
  company?: CompanySettings;
}

export interface Payment {
  id: number;
  receipt_number: string;
  booking_id: number;
  invoice_id?: number | null;
  customer_id: number;
  booking_number?: string;
  invoice_number?: string;
  customer_name?: string;
  payment_date: string;
  amount: number;
  payment_type: 'Advance' | 'Payment' | 'Partial' | 'Deposit' | 'Refund';
  payment_method: 'Cash' | 'Bank Transfer' | 'Credit/Debit Card' | 'Other';
  reference_number?: string | null;
  notes?: string | null;
  recorded_by_name?: string;
}

export interface ExpenseCategory {
  id: number;
  name: string;
  description?: string;
}

export interface Expense {
  id: number;
  category_id: number;
  category_name?: string;
  vehicle_id?: number | null;
  vehicle_name?: string;
  registration_number?: string;
  expense_date: string;
  amount: number;
  vendor?: string | null;
  reference_number?: string | null;
  description?: string | null;
  recorded_by_name?: string;
}

export interface CompanySettings {
  id: number;
  company_name: string;
  logo_url?: string | null;
  address: string;
  phone: string;
  email: string;
  website?: string;
  currency: string;
  date_format: string;
  invoice_prefix: string;
  booking_prefix: string;
  receipt_prefix: string;
  invoice_footer?: string;
  tax_percentage: number;
  late_fee_per_hour: number;
  default_security_deposit: number;
}

export interface ActivityLog {
  id: number;
  user_id?: number;
  user_name: string;
  action: string;
  entity_type: string;
  entity_id?: number;
  details: string;
  ip_address?: string;
  created_at: string;
}

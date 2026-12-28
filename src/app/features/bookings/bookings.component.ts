import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { ApiListResponse, Booking, Customer, Vehicle } from '../../core/models/models';
import { CurrencyPkrPipe } from '../../shared/pipes/currency-pkr.pipe';
import { statusBadgeClass } from '../../shared/utils/status-badge';

@Component({
  selector: 'app-bookings',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, CurrencyPkrPipe],
  template: `
    <div class="page-header">
      <div>
        <h1 class="page-title">Bookings & Reservations</h1>
        <p class="page-subtitle">Create bookings with automatic overlap protection and charge calculation</p>
      </div>
      <div class="d-flex gap-2">
        <button class="btn btn-outline-secondary" (click)="viewMode.set(viewMode() === 'list' ? 'calendar' : 'list')">
          <i class="bi" [ngClass]="viewMode() === 'list' ? 'bi-calendar3' : 'bi-list-ul'"></i>
          {{ viewMode() === 'list' ? 'Calendar' : 'List' }}
        </button>
        <button class="btn btn-primary" (click)="openNew()"><i class="bi bi-plus-lg me-1"></i> New Booking</button>
      </div>
    </div>

    <div class="card-surface p-3 mb-3">
      <div class="row g-2 align-items-end">
        <div class="col-md-4">
          <label class="form-label small fw-medium mb-1">Search</label>
          <input class="form-control" [(ngModel)]="search" (keyup.enter)="load()" placeholder="Booking #, customer, vehicle...">
        </div>
        <div class="col-md-3">
          <label class="form-label small fw-medium mb-1">Status</label>
          <select class="form-select" [(ngModel)]="statusFilter" (change)="load()">
            <option value="">All Statuses</option>
            @for (s of statuses; track s) { <option [value]="s">{{ s }}</option> }
          </select>
        </div>
        <div class="col-md-2">
          <button class="btn btn-primary w-100" (click)="load()">Apply</button>
        </div>
      </div>
    </div>

    @if (viewMode() === 'list') {
      <div class="card-surface overflow-hidden">
        <div class="table-responsive">
          <table class="table table-hover mb-0">
            <thead>
              <tr>
                <th>Booking #</th>
                <th>Customer</th>
                <th>Vehicle</th>
                <th>Rental Period</th>
                <th>Total / Balance</th>
                <th>Status</th>
                <th class="text-end">Actions</th>
              </tr>
            </thead>
            <tbody>
              @for (b of bookings(); track b.id) {
                <tr>
                  <td class="fw-semibold">{{ b.booking_number }}<div class="small text-secondary">{{ b.rental_days }} day(s)</div></td>
                  <td>{{ b.customer_name }}<div class="small text-secondary">{{ b.customer_phone }}</div></td>
                  <td>{{ b.brand }} {{ b.model }}<div class="small text-secondary">{{ b.registration_number }}</div></td>
                  <td class="small">
                    <div><i class="bi bi-box-arrow-up-right text-primary me-1"></i>{{ b.pickup_datetime | slice:0:16 }}</div>
                    <div><i class="bi bi-box-arrow-in-down-left text-success me-1"></i>{{ b.return_datetime | slice:0:16 }}</div>
                  </td>
                  <td>
                    <div class="fw-semibold">{{ b.total_amount | pkr }}</div>
                    <small [class.text-danger]="b.remaining_balance > 0" [class.text-success]="b.remaining_balance === 0">
                      Bal: {{ b.remaining_balance | pkr }}
                    </small>
                  </td>
                  <td><span class="badge" [ngClass]="badge(b.status)">{{ b.status }}</span></td>
                  <td class="text-end text-nowrap">
                    @if (b.status === 'Pending') {
                      <button class="btn btn-sm btn-outline-success me-1" (click)="setStatus(b, 'Confirmed')" title="Confirm"><i class="bi bi-check-lg"></i></button>
                    }
                    @if (b.status === 'Confirmed' || b.status === 'Active') {
                      <button class="btn btn-sm btn-outline-primary me-1" (click)="openExtend(b)" title="Extend Rental"><i class="bi bi-calendar-plus"></i></button>
                    }
                    @if (!b.invoice_id && b.status !== 'Cancelled') {
                      <button class="btn btn-sm btn-outline-info me-1" (click)="generateInvoice(b)" title="Generate Invoice"><i class="bi bi-receipt"></i></button>
                    }
                    @if (b.status !== 'Completed' && b.status !== 'Cancelled') {
                      <button class="btn btn-sm btn-outline-danger" (click)="setStatus(b, 'Cancelled')" title="Cancel"><i class="bi bi-x-lg"></i></button>
                    }
                  </td>
                </tr>
              } @empty {
                <tr><td colspan="7" class="text-center text-secondary py-5">No bookings found.</td></tr>
              }
            </tbody>
          </table>
        </div>
      </div>
    } @else {
      <div class="card-surface p-3">
        <div class="d-flex justify-content-between align-items-center mb-3">
          <h6 class="fw-bold mb-0">Booking Schedule</h6>
          <input type="month" class="form-control form-control-sm" style="width: 180px;" [(ngModel)]="calendarMonth" (change)="loadCalendar()">
        </div>
        <div class="row g-2">
          @for (item of calendarItems(); track item.id) {
            <div class="col-md-6 col-xl-4">
              <div class="border rounded p-3 h-100">
                <div class="d-flex justify-content-between align-items-center mb-1">
                  <strong>{{ item.booking_number }}</strong>
                  <span class="badge" [ngClass]="badge(item.status)">{{ item.status }}</span>
                </div>
                <div class="small fw-medium">{{ item.vehicle_name }} ({{ item.registration_number }})</div>
                <div class="small text-secondary">{{ item.customer_name }}</div>
                <div class="small mt-2">
                  <i class="bi bi-calendar-event me-1 text-primary"></i>
                  {{ item.pickup_datetime | slice:0:10 }} → {{ item.return_datetime | slice:0:10 }}
                </div>
              </div>
            </div>
          } @empty {
            <div class="col-12 text-center text-secondary py-4">No scheduled bookings for this month.</div>
          }
        </div>
      </div>
    }

    <!-- New Booking Modal -->
    @if (modalOpen()) {
      <div class="modal-backdrop-custom">
        <div class="modal-panel modal-lg">
          <div class="modal-panel-header">
            <h5 class="m-0 fw-bold">Create New Booking</h5>
            <button class="btn-close" (click)="modalOpen.set(false)"></button>
          </div>
          <form [formGroup]="form" (ngSubmit)="save()">
            <div class="modal-panel-body">
              <div class="row g-3">
                <div class="col-md-6">
                  <label class="form-label small fw-medium">Customer *</label>
                  <select class="form-select" formControlName="customer_id">
                    <option value="">Select customer...</option>
                    @for (c of customers(); track c.id) {
                      <option [value]="c.id">{{ c.full_name }} ({{ c.phone }})</option>
                    }
                  </select>
                </div>
                <div class="col-md-6">
                  <label class="form-label small fw-medium">Vehicle *</label>
                  <select class="form-select" formControlName="vehicle_id" (change)="onVehicleChange()">
                    <option value="">Select vehicle...</option>
                    @for (v of vehicles(); track v.id) {
                      <option [value]="v.id">{{ v.brand }} {{ v.model }} — {{ v.registration_number }} ({{ v.status }})</option>
                    }
                  </select>
                </div>
                <div class="col-md-6">
                  <label class="form-label small fw-medium">Pickup Date & Time *</label>
                  <input type="datetime-local" class="form-control" formControlName="pickup_datetime" (change)="checkAvailability()">
                </div>
                <div class="col-md-6">
                  <label class="form-label small fw-medium">Return Date & Time *</label>
                  <input type="datetime-local" class="form-control" formControlName="return_datetime" (change)="checkAvailability()">
                </div>

                @if (availabilityMessage()) {
                  <div class="col-12">
                    <div class="alert py-2 small mb-0" [ngClass]="isAvailable() ? 'alert-success' : 'alert-danger'">
                      <i class="bi me-1" [ngClass]="isAvailable() ? 'bi-check-circle' : 'bi-exclamation-triangle'"></i>
                      {{ availabilityMessage() }}
                    </div>
                  </div>
                }

                <div class="col-md-3">
                  <label class="form-label small fw-medium">Daily Rate (PKR)</label>
                  <input type="number" class="form-control" formControlName="daily_rate" (input)="recalc()">
                </div>
                <div class="col-md-3">
                  <label class="form-label small fw-medium">Security Deposit</label>
                  <input type="number" class="form-control" formControlName="security_deposit" (input)="recalc()">
                </div>
                <div class="col-md-3">
                  <label class="form-label small fw-medium">Additional Charges</label>
                  <input type="number" class="form-control" formControlName="additional_charges" (input)="recalc()">
                </div>
                <div class="col-md-3">
                  <label class="form-label small fw-medium">Discount</label>
                  <input type="number" class="form-control" formControlName="discount" (input)="recalc()">
                </div>
                <div class="col-md-4">
                  <label class="form-label small fw-medium">Advance Payment</label>
                  <input type="number" class="form-control" formControlName="advance_payment" (input)="recalc()">
                </div>
                <div class="col-md-4">
                  <label class="form-label small fw-medium">Payment Method</label>
                  <select class="form-select" formControlName="payment_method">
                    <option value="Cash">Cash</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Credit/Debit Card">Credit/Debit Card</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div class="col-md-4">
                  <label class="form-label small fw-medium">Initial Status</label>
                  <select class="form-select" formControlName="status">
                    <option value="Confirmed">Confirmed</option>
                    <option value="Pending">Pending</option>
                  </select>
                </div>
                <div class="col-12">
                  <div class="p-3 rounded bg-body-tertiary d-flex flex-wrap gap-4 justify-content-between small">
                    <div>Duration: <strong>{{ calcDays() }} day(s)</strong></div>
                    <div>Rental: <strong>{{ calcRental() | pkr }}</strong></div>
                    <div>Total: <strong class="text-primary">{{ calcTotal() | pkr }}</strong></div>
                    <div>Balance: <strong class="text-danger">{{ calcBalance() | pkr }}</strong></div>
                  </div>
                </div>
                <div class="col-12">
                  <label class="form-label small fw-medium">Notes</label>
                  <textarea class="form-control" rows="2" formControlName="notes"></textarea>
                </div>
              </div>
            </div>
            <div class="modal-panel-footer">
              <button type="button" class="btn btn-light" (click)="modalOpen.set(false)">Cancel</button>
              <button type="submit" class="btn btn-primary" [disabled]="form.invalid || saving() || !isAvailable()">
                {{ saving() ? 'Creating...' : 'Create Booking' }}
              </button>
            </div>
          </form>
        </div>
      </div>
    }

    <!-- Extend Modal -->
    @if (extendBooking(); as eb) {
      <div class="modal-backdrop-custom">
        <div class="modal-panel modal-sm">
          <div class="modal-panel-header">
            <h6 class="m-0 fw-bold">Extend {{ eb.booking_number }}</h6>
            <button class="btn-close" (click)="extendBooking.set(null)"></button>
          </div>
          <div class="modal-panel-body">
            <label class="form-label small fw-medium">New Return Date & Time</label>
            <input type="datetime-local" class="form-control" [(ngModel)]="extendReturnDate">
          </div>
          <div class="modal-panel-footer">
            <button class="btn btn-light" (click)="extendBooking.set(null)">Cancel</button>
            <button class="btn btn-primary" (click)="submitExtend()">Extend</button>
          </div>
        </div>
      </div>
    }
  `,
})
export class BookingsComponent implements OnInit {
  private api = inject(ApiService);
  private fb = inject(FormBuilder);
  private toast = inject(ToastService);
  private router = inject(Router);

  bookings = signal<Booking[]>([]);
  calendarItems = signal<any[]>([]);
  customers = signal<Customer[]>([]);
  vehicles = signal<Vehicle[]>([]);
  viewMode = signal<'list' | 'calendar'>('list');
  modalOpen = signal(false);
  saving = signal(false);
  extendBooking = signal<Booking | null>(null);
  extendReturnDate = '';

  availabilityMessage = signal('');
  isAvailable = signal(true);

  calcDays = signal(1);
  calcRental = signal(0);
  calcTotal = signal(0);
  calcBalance = signal(0);

  search = '';
  statusFilter = '';
  calendarMonth = new Date().toISOString().slice(0, 7);
  statuses = ['Pending', 'Confirmed', 'Active', 'Completed', 'Cancelled'];
  badge = statusBadgeClass;

  form = this.fb.group({
    customer_id: ['', Validators.required],
    vehicle_id: ['', Validators.required],
    pickup_datetime: ['', Validators.required],
    return_datetime: ['', Validators.required],
    daily_rate: [0, Validators.required],
    security_deposit: [0],
    additional_charges: [0],
    discount: [0],
    advance_payment: [0],
    payment_method: ['Cash'],
    status: ['Confirmed'],
    notes: [''],
  });

  ngOnInit(): void {
    this.load();
    this.loadCalendar();
    this.api.get<ApiListResponse<Customer>>('/customers', { limit: 200 }).subscribe((r) => this.customers.set(r.data));
    this.api.get<ApiListResponse<Vehicle>>('/vehicles', { limit: 200 }).subscribe((r) => this.vehicles.set(r.data));
  }

  load(): void {
    this.api.get<ApiListResponse<Booking>>('/bookings', { search: this.search, status: this.statusFilter, limit: 100 }).subscribe({
      next: (res) => this.bookings.set(res.data),
      error: (err) => this.toast.error(err?.error?.message || 'Failed to load bookings'),
    });
  }

  loadCalendar(): void {
    this.api.get<{ data: any[] }>('/bookings/calendar', { month: this.calendarMonth }).subscribe({
      next: (res) => this.calendarItems.set(res.data),
    });
  }

  openNew(): void {
    const now = new Date();
    const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const fmt = (d: Date) => d.toISOString().slice(0, 16);
    this.form.reset({
      customer_id: '', vehicle_id: '', pickup_datetime: fmt(now), return_datetime: fmt(tomorrow),
      daily_rate: 0, security_deposit: 0, additional_charges: 0, discount: 0, advance_payment: 0,
      payment_method: 'Cash', status: 'Confirmed', notes: '',
    });
    this.availabilityMessage.set('');
    this.isAvailable.set(true);
    this.recalc();
    this.modalOpen.set(true);
  }

  onVehicleChange(): void {
    const vId = Number(this.form.value.vehicle_id);
    const v = this.vehicles().find((x) => x.id === vId);
    if (v) {
      this.form.patchValue({ daily_rate: v.daily_rate, security_deposit: v.security_deposit });
      this.recalc();
      this.checkAvailability();
    }
  }

  checkAvailability(): void {
    this.recalc();
    const { vehicle_id, pickup_datetime, return_datetime } = this.form.value;
    if (!vehicle_id || !pickup_datetime || !return_datetime) return;
    if (new Date(return_datetime) <= new Date(pickup_datetime)) {
      this.isAvailable.set(false);
      this.availabilityMessage.set('Return date/time must be after pickup date/time.');
      return;
    }
    this.api
      .get<{ available: boolean; reason?: string }>(`/vehicles/${vehicle_id}/availability`, {
        pickup_datetime,
        return_datetime,
      })
      .subscribe({
        next: (res) => {
          this.isAvailable.set(res.available);
          this.availabilityMessage.set(res.available ? 'Vehicle is available for selected dates.' : res.reason || 'Unavailable');
        },
      });
  }

  recalc(): void {
    const v = this.form.value;
    let days = 1;
    if (v.pickup_datetime && v.return_datetime) {
      const diff = new Date(v.return_datetime).getTime() - new Date(v.pickup_datetime).getTime();
      if (diff > 0) days = Math.max(1, Math.ceil(diff / (1000 * 60 * 60 * 24)));
    }
    const rental = days * (Number(v.daily_rate) || 0);
    const total = Math.max(0, rental + (Number(v.security_deposit) || 0) + (Number(v.additional_charges) || 0) - (Number(v.discount) || 0));
    const bal = Math.max(0, total - (Number(v.advance_payment) || 0));
    this.calcDays.set(days);
    this.calcRental.set(rental);
    this.calcTotal.set(total);
    this.calcBalance.set(bal);
  }

  save(): void {
    if (this.form.invalid || !this.isAvailable()) return;
    this.saving.set(true);
    this.api.post('/bookings', this.form.value).subscribe({
      next: () => {
        this.toast.success('Booking created');
        this.modalOpen.set(false);
        this.saving.set(false);
        this.load();
        this.loadCalendar();
        this.api.get<ApiListResponse<Vehicle>>('/vehicles', { limit: 200 }).subscribe((r) => this.vehicles.set(r.data));
      },
      error: (err) => {
        this.toast.error(err?.error?.message || 'Failed to create booking');
        this.saving.set(false);
      },
    });
  }

  setStatus(b: Booking, status: string): void {
    this.api.patch(`/bookings/${b.id}/status`, { status }).subscribe({
      next: () => {
        this.toast.success(`Booking ${b.booking_number} marked ${status}`);
        this.load();
        this.loadCalendar();
      },
      error: (err) => this.toast.error(err?.error?.message || 'Status update failed'),
    });
  }

  openExtend(b: Booking): void {
    this.extendBooking.set(b);
    this.extendReturnDate = b.return_datetime.slice(0, 16);
  }

  submitExtend(): void {
    const eb = this.extendBooking();
    if (!eb || !this.extendReturnDate) return;
    this.api.post(`/bookings/${eb.id}/extend`, { new_return_datetime: this.extendReturnDate }).subscribe({
      next: () => {
        this.toast.success('Rental extended');
        this.extendBooking.set(null);
        this.load();
      },
      error: (err) => this.toast.error(err?.error?.message || 'Extension failed'),
    });
  }

  generateInvoice(b: Booking): void {
    this.api.post(`/invoices/generate/${b.id}`, {}).subscribe({
      next: () => {
        this.toast.success(`Invoice generated for ${b.booking_number}`);
        this.router.navigate(['/invoices']);
      },
      error: (err) => this.toast.error(err?.error?.message || 'Failed to generate invoice'),
    });
  }
}

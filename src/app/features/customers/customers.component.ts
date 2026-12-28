import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { AuthService } from '../../core/services/auth.service';
import { ApiListResponse, Customer } from '../../core/models/models';
import { CurrencyPkrPipe } from '../../shared/pipes/currency-pkr.pipe';
import { ConfirmDialogComponent } from '../../shared/components/confirm-dialog.component';
import { statusBadgeClass } from '../../shared/utils/status-badge';

@Component({
  selector: 'app-customers',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, CurrencyPkrPipe, ConfirmDialogComponent],
  template: `
    <div class="page-header">
      <div>
        <h1 class="page-title">Customer Management</h1>
        <p class="page-subtitle">Manage customer profiles, CNIC, driving licenses, and history</p>
      </div>
      <button class="btn btn-primary" (click)="openAdd()">
        <i class="bi bi-person-plus me-1"></i> Add Customer
      </button>
    </div>

    <div class="card-surface p-3 mb-3">
      <div class="row g-2">
        <div class="col-md-6">
          <input class="form-control" [(ngModel)]="search" (keyup.enter)="load(1)" placeholder="Search name, CNIC, phone, license #...">
        </div>
        <div class="col-md-2">
          <button class="btn btn-primary w-100" (click)="load(1)">Search</button>
        </div>
      </div>
    </div>

    <div class="card-surface overflow-hidden">
      <div class="table-responsive">
        <table class="table table-hover mb-0">
          <thead>
            <tr>
              <th>Customer</th>
              <th>CNIC</th>
              <th>License #</th>
              <th>City</th>
              <th>Bookings</th>
              <th>Outstanding</th>
              <th class="text-end">Actions</th>
            </tr>
          </thead>
          <tbody>
            @for (c of customers(); track c.id) {
              <tr>
                <td>
                  <div class="fw-semibold">{{ c.full_name }}</div>
                  <small class="text-secondary">{{ c.phone }} {{ c.email ? '· ' + c.email : '' }}</small>
                </td>
                <td>{{ c.cnic }}</td>
                <td>
                  <div>{{ c.driving_license_number }}</div>
                  <small class="text-secondary">Exp: {{ c.license_expiry || '—' }}</small>
                </td>
                <td>{{ c.city || '—' }}</td>
                <td><span class="badge badge-soft-primary">{{ c.total_bookings || 0 }}</span></td>
                <td [class.text-danger]="(c.outstanding_balance || 0) > 0" class="fw-semibold">
                  {{ (c.outstanding_balance || 0) | pkr }}
                </td>
                <td class="text-end text-nowrap">
                  <button class="btn btn-sm btn-outline-info me-1" (click)="viewHistory(c)" title="History"><i class="bi bi-clock-history"></i></button>
                  <button class="btn btn-sm btn-outline-primary me-1" (click)="openEdit(c)" title="Edit"><i class="bi bi-pencil"></i></button>
                  @if (auth.isAdmin()) {
                    <button class="btn btn-sm btn-outline-danger" (click)="confirmDelete = c" title="Delete"><i class="bi bi-trash"></i></button>
                  }
                </td>
              </tr>
            } @empty {
              <tr><td colspan="7" class="text-center text-secondary py-5">No customers found.</td></tr>
            }
          </tbody>
        </table>
      </div>
    </div>

    <!-- Add/Edit Modal -->
    @if (modalOpen()) {
      <div class="modal-backdrop-custom">
        <div class="modal-panel">
          <div class="modal-panel-header">
            <h5 class="m-0 fw-bold">{{ editingId() ? 'Edit Customer' : 'Add Customer' }}</h5>
            <button class="btn-close" (click)="modalOpen.set(false)"></button>
          </div>
          <form [formGroup]="form" (ngSubmit)="save()">
            <div class="modal-panel-body">
              <div class="row g-3">
                <div class="col-md-6">
                  <label class="form-label small fw-medium">Full Name *</label>
                  <input class="form-control" formControlName="full_name">
                </div>
                <div class="col-md-6">
                  <label class="form-label small fw-medium">CNIC *</label>
                  <input class="form-control" formControlName="cnic" placeholder="35202-1234567-1">
                </div>
                <div class="col-md-6">
                  <label class="form-label small fw-medium">Phone Number *</label>
                  <input class="form-control" formControlName="phone" placeholder="+92-300-1234567">
                </div>
                <div class="col-md-6">
                  <label class="form-label small fw-medium">Email</label>
                  <input type="email" class="form-control" formControlName="email">
                </div>
                <div class="col-md-6">
                  <label class="form-label small fw-medium">Driving License # *</label>
                  <input class="form-control" formControlName="driving_license_number">
                </div>
                <div class="col-md-6">
                  <label class="form-label small fw-medium">License Expiry</label>
                  <input type="date" class="form-control" formControlName="license_expiry">
                </div>
                <div class="col-md-6">
                  <label class="form-label small fw-medium">City</label>
                  <input class="form-control" formControlName="city">
                </div>
                <div class="col-md-6">
                  <label class="form-label small fw-medium">Address</label>
                  <input class="form-control" formControlName="address">
                </div>
                <div class="col-12">
                  <label class="form-label small fw-medium">Notes</label>
                  <textarea class="form-control" rows="2" formControlName="notes"></textarea>
                </div>
              </div>
            </div>
            <div class="modal-panel-footer">
              <button type="button" class="btn btn-light" (click)="modalOpen.set(false)">Cancel</button>
              <button type="submit" class="btn btn-primary" [disabled]="form.invalid || saving()">
                {{ saving() ? 'Saving...' : 'Save Customer' }}
              </button>
            </div>
          </form>
        </div>
      </div>
    }

    <!-- History Modal -->
    @if (historyCustomer(); as hc) {
      <div class="modal-backdrop-custom">
        <div class="modal-panel modal-lg">
          <div class="modal-panel-header">
            <h5 class="m-0 fw-bold">{{ hc.full_name }} — Rental & Payment History</h5>
            <button class="btn-close" (click)="historyCustomer.set(null)"></button>
          </div>
          <div class="modal-panel-body">
            <h6 class="fw-bold mb-2">Bookings</h6>
            <div class="table-responsive mb-4">
              <table class="table table-sm">
                <thead><tr><th>Booking #</th><th>Vehicle</th><th>Dates</th><th>Total</th><th>Balance</th><th>Status</th></tr></thead>
                <tbody>
                  @for (b of hc.bookings || []; track b.id) {
                    <tr>
                      <td class="fw-semibold">{{ b.booking_number }}</td>
                      <td>{{ b.vehicle_name }} ({{ b.registration_number }})</td>
                      <td class="small">{{ b.pickup_datetime | slice:0:10 }} → {{ b.return_datetime | slice:0:10 }}</td>
                      <td>{{ b.total_amount | pkr }}</td>
                      <td>{{ b.remaining_balance | pkr }}</td>
                      <td><span class="badge" [ngClass]="badge(b.status)">{{ b.status }}</span></td>
                    </tr>
                  } @empty { <tr><td colspan="6" class="text-secondary text-center py-3">No bookings.</td></tr> }
                </tbody>
              </table>
            </div>
            <h6 class="fw-bold mb-2">Payments</h6>
            <div class="table-responsive">
              <table class="table table-sm">
                <thead><tr><th>Receipt #</th><th>Booking #</th><th>Date</th><th>Type</th><th>Method</th><th class="text-end">Amount</th></tr></thead>
                <tbody>
                  @for (p of hc.payments || []; track p.id) {
                    <tr>
                      <td class="fw-semibold">{{ p.receipt_number }}</td>
                      <td>{{ p.booking_number }}</td>
                      <td class="small">{{ p.payment_date | slice:0:10 }}</td>
                      <td>{{ p.payment_type }}</td>
                      <td>{{ p.payment_method }}</td>
                      <td class="text-end fw-semibold">{{ p.amount | pkr }}</td>
                    </tr>
                  } @empty { <tr><td colspan="6" class="text-secondary text-center py-3">No payments.</td></tr> }
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    }

    <app-confirm-dialog
      [open]="!!confirmDelete"
      title="Delete Customer"
      [message]="'Delete customer ' + (confirmDelete?.full_name || '') + '?'"
      confirmLabel="Delete"
      (confirmed)="doDelete()"
      (cancelled)="confirmDelete = null">
    </app-confirm-dialog>
  `,
})
export class CustomersComponent implements OnInit {
  private api = inject(ApiService);
  private fb = inject(FormBuilder);
  private toast = inject(ToastService);
  auth = inject(AuthService);

  customers = signal<Customer[]>([]);
  modalOpen = signal(false);
  editingId = signal<number | null>(null);
  saving = signal(false);
  historyCustomer = signal<Customer | null>(null);
  confirmDelete: Customer | null = null;
  search = '';
  badge = statusBadgeClass;

  form = this.fb.group({
    full_name: ['', Validators.required],
    cnic: ['', Validators.required],
    phone: ['', Validators.required],
    email: [''],
    driving_license_number: ['', Validators.required],
    license_expiry: [''],
    city: [''],
    address: [''],
    notes: [''],
  });

  ngOnInit(): void {
    this.load(1);
  }

  load(page: number): void {
    this.api.get<ApiListResponse<Customer>>('/customers', { search: this.search, page, limit: 50 }).subscribe({
      next: (res) => this.customers.set(res.data),
      error: (err) => this.toast.error(err?.error?.message || 'Failed to load customers'),
    });
  }

  openAdd(): void {
    this.editingId.set(null);
    this.form.reset();
    this.modalOpen.set(true);
  }

  openEdit(c: Customer): void {
    this.editingId.set(c.id);
    this.form.patchValue({
      full_name: c.full_name, cnic: c.cnic, phone: c.phone, email: c.email || '',
      driving_license_number: c.driving_license_number, license_expiry: c.license_expiry || '',
      city: c.city || '', address: c.address || '', notes: c.notes || '',
    });
    this.modalOpen.set(true);
  }

  save(): void {
    if (this.form.invalid) return;
    this.saving.set(true);
    const req$ = this.editingId()
      ? this.api.put(`/customers/${this.editingId()}`, this.form.value)
      : this.api.post('/customers', this.form.value);

    req$.subscribe({
      next: () => {
        this.toast.success(this.editingId() ? 'Customer updated' : 'Customer added');
        this.modalOpen.set(false);
        this.saving.set(false);
        this.load(1);
      },
      error: (err) => {
        this.toast.error(err?.error?.message || 'Failed to save customer');
        this.saving.set(false);
      },
    });
  }

  viewHistory(c: Customer): void {
    this.api.get<{ data: Customer }>(`/customers/${c.id}`).subscribe({
      next: (res) => this.historyCustomer.set(res.data),
      error: (err) => this.toast.error(err?.error?.message || 'Failed to load history'),
    });
  }

  doDelete(): void {
    if (!this.confirmDelete) return;
    this.api.delete(`/customers/${this.confirmDelete.id}`).subscribe({
      next: () => {
        this.toast.success('Customer deleted');
        this.confirmDelete = null;
        this.load(1);
      },
      error: (err) => {
        this.toast.error(err?.error?.message || 'Cannot delete customer');
        this.confirmDelete = null;
      },
    });
  }
}

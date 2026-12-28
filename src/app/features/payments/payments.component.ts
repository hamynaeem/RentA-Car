import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { ApiListResponse, Booking, Payment } from '../../core/models/models';
import { CurrencyPkrPipe } from '../../shared/pipes/currency-pkr.pipe';

@Component({
  selector: 'app-payments',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, CurrencyPkrPipe],
  template: `
    <div class="page-header">
      <div>
        <h1 class="page-title">Payment Management</h1>
        <p class="page-subtitle">Record payments, advances, refunds, and track daily collections</p>
      </div>
      <button class="btn btn-primary" (click)="openAdd()"><i class="bi bi-plus-lg me-1"></i> Record Payment</button>
    </div>

    <div class="row g-3 mb-3">
      <div class="col-md-4">
        <div class="kpi-card">
          <div class="kpi-label">Daily Collection ({{ collectionDate }})</div>
          <div class="kpi-value text-success">{{ dailyTotal() | pkr }}</div>
          <div class="d-flex gap-2 mt-2">
            <input type="date" class="form-control form-control-sm" [(ngModel)]="collectionDate" (change)="loadDaily()">
          </div>
        </div>
      </div>
      <div class="col-md-8">
        <div class="card-surface p-3 h-100">
          <h6 class="fw-bold mb-2">Collection by Method ({{ collectionDate }})</h6>
          <div class="row g-2">
            @for (m of dailyByMethod(); track m.payment_method) {
              <div class="col-6 col-md-3">
                <div class="p-2 rounded bg-body-tertiary text-center">
                  <div class="small text-secondary">{{ m.payment_method }}</div>
                  <div class="fw-bold">{{ m.total | pkr }}</div>
                  <small class="text-secondary">{{ m.transactions }} tx</small>
                </div>
              </div>
            } @empty {
              <div class="col-12 text-secondary small">No collections recorded for this date.</div>
            }
          </div>
        </div>
      </div>
    </div>

    <div class="card-surface overflow-hidden">
      <div class="table-responsive">
        <table class="table table-hover mb-0">
          <thead>
            <tr>
              <th>Receipt #</th>
              <th>Date</th>
              <th>Booking #</th>
              <th>Customer</th>
              <th>Type</th>
              <th>Method</th>
              <th class="text-end">Amount</th>
            </tr>
          </thead>
          <tbody>
            @for (p of payments(); track p.id) {
              <tr>
                <td class="fw-semibold">{{ p.receipt_number }}</td>
                <td class="small">{{ p.payment_date | slice:0:16 }}</td>
                <td>{{ p.booking_number }}</td>
                <td>{{ p.customer_name }}</td>
                <td><span class="badge" [ngClass]="p.payment_type === 'Refund' ? 'badge-soft-danger' : 'badge-soft-primary'">{{ p.payment_type }}</span></td>
                <td>{{ p.payment_method }}</td>
                <td class="text-end fw-semibold" [class.text-danger]="p.payment_type === 'Refund'" [class.text-success]="p.payment_type !== 'Refund'">
                  {{ p.payment_type === 'Refund' ? '-' : '+' }}{{ p.amount | pkr }}
                </td>
              </tr>
            } @empty {
              <tr><td colspan="7" class="text-center text-secondary py-5">No payments recorded yet.</td></tr>
            }
          </tbody>
        </table>
      </div>
    </div>

    @if (modalOpen()) {
      <div class="modal-backdrop-custom">
        <div class="modal-panel">
          <div class="modal-panel-header">
            <h5 class="m-0 fw-bold">Record Payment / Refund</h5>
            <button class="btn-close" (click)="modalOpen.set(false)"></button>
          </div>
          <form [formGroup]="form" (ngSubmit)="save()">
            <div class="modal-panel-body">
              <div class="row g-3">
                <div class="col-12">
                  <label class="form-label small fw-medium">Booking *</label>
                  <select class="form-select" formControlName="booking_id">
                    <option value="">Select booking...</option>
                    @for (b of bookings(); track b.id) {
                      <option [value]="b.id">{{ b.booking_number }} — {{ b.customer_name }} (Bal: {{ b.remaining_balance | pkr }})</option>
                    }
                  </select>
                </div>
                <div class="col-md-4">
                  <label class="form-label small fw-medium">Amount (PKR) *</label>
                  <input type="number" class="form-control" formControlName="amount">
                </div>
                <div class="col-md-4">
                  <label class="form-label small fw-medium">Payment Type *</label>
                  <select class="form-select" formControlName="payment_type">
                    <option value="Payment">Payment</option>
                    <option value="Advance">Advance</option>
                    <option value="Partial">Partial</option>
                    <option value="Deposit">Deposit</option>
                    <option value="Refund">Refund</option>
                  </select>
                </div>
                <div class="col-md-4">
                  <label class="form-label small fw-medium">Method *</label>
                  <select class="form-select" formControlName="payment_method">
                    <option value="Cash">Cash</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Credit/Debit Card">Credit/Debit Card</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div class="col-md-6">
                  <label class="form-label small fw-medium">Reference #</label>
                  <input class="form-control" formControlName="reference_number" placeholder="Transaction / cheque #">
                </div>
                <div class="col-md-6">
                  <label class="form-label small fw-medium">Notes</label>
                  <input class="form-control" formControlName="notes">
                </div>
              </div>
            </div>
            <div class="modal-panel-footer">
              <button type="button" class="btn btn-light" (click)="modalOpen.set(false)">Cancel</button>
              <button type="submit" class="btn btn-primary" [disabled]="form.invalid">Save Payment</button>
            </div>
          </form>
        </div>
      </div>
    }
  `,
})
export class PaymentsComponent implements OnInit {
  private api = inject(ApiService);
  private fb = inject(FormBuilder);
  private toast = inject(ToastService);

  payments = signal<Payment[]>([]);
  bookings = signal<Booking[]>([]);
  dailyTotal = signal(0);
  dailyByMethod = signal<any[]>([]);
  modalOpen = signal(false);
  collectionDate = new Date().toISOString().slice(0, 10);

  form = this.fb.group({
    booking_id: ['', Validators.required],
    amount: [0, [Validators.required, Validators.min(1)]],
    payment_type: ['Payment', Validators.required],
    payment_method: ['Cash', Validators.required],
    reference_number: [''],
    notes: [''],
  });

  ngOnInit(): void {
    this.load();
    this.loadDaily();
  }

  load(): void {
    this.api.get<ApiListResponse<Payment>>('/payments', { limit: 100 }).subscribe((r) => this.payments.set(r.data));
    this.api.get<ApiListResponse<Booking>>('/bookings', { limit: 100 }).subscribe((r) => this.bookings.set(r.data));
  }

  loadDaily(): void {
    this.api.get<any>('/payments/daily-collection', { date: this.collectionDate }).subscribe((r) => {
      this.dailyTotal.set(r.net_total || 0);
      this.dailyByMethod.set(r.by_method || []);
    });
  }

  openAdd(): void {
    this.form.reset({ booking_id: '', amount: 0, payment_type: 'Payment', payment_method: 'Cash', reference_number: '', notes: '' });
    this.modalOpen.set(true);
  }

  save(): void {
    if (this.form.invalid) return;
    this.api.post('/payments', this.form.value).subscribe({
      next: () => {
        this.toast.success('Payment recorded');
        this.modalOpen.set(false);
        this.load();
        this.loadDaily();
      },
      error: (err) => this.toast.error(err?.error?.message || 'Failed to record payment'),
    });
  }
}

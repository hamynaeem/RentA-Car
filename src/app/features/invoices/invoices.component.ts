import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { ApiListResponse, Booking, Invoice } from '../../core/models/models';
import { CurrencyPkrPipe } from '../../shared/pipes/currency-pkr.pipe';
import { statusBadgeClass, triggerBlobDownload } from '../../shared/utils/status-badge';

@Component({
  selector: 'app-invoices',
  standalone: true,
  imports: [CommonModule, FormsModule, CurrencyPkrPipe],
  template: `
    <div class="page-header no-print">
      <div>
        <h1 class="page-title">Billing & Invoices</h1>
        <p class="page-subtitle">Generate, print, and download PDF invoices for rentals</p>
      </div>
      <div class="d-flex gap-2">
        <select class="form-select form-select-sm" style="width: 240px;" [(ngModel)]="selectedBookingId">
          <option value="">Select booking to invoice...</option>
          @for (b of uninvoicedBookings(); track b.id) {
            <option [value]="b.id">{{ b.booking_number }} — {{ b.customer_name }}</option>
          }
        </select>
        <button class="btn btn-primary btn-sm" [disabled]="!selectedBookingId" (click)="generate()">Generate Invoice</button>
      </div>
    </div>

    <div class="card-surface overflow-hidden no-print">
      <div class="table-responsive">
        <table class="table table-hover mb-0">
          <thead>
            <tr>
              <th>Invoice #</th>
              <th>Booking #</th>
              <th>Customer</th>
              <th>Vehicle</th>
              <th>Total</th>
              <th>Paid</th>
              <th>Balance</th>
              <th>Status</th>
              <th class="text-end">Actions</th>
            </tr>
          </thead>
          <tbody>
            @for (inv of invoices(); track inv.id) {
              <tr>
                <td class="fw-semibold">{{ inv.invoice_number }}<div class="small text-secondary">{{ inv.invoice_date }}</div></td>
                <td>{{ inv.booking_number }}</td>
                <td>{{ inv.customer_name }}<div class="small text-secondary">{{ inv.customer_phone }}</div></td>
                <td>{{ inv.vehicle_name }}<div class="small text-secondary">{{ inv.registration_number }}</div></td>
                <td class="fw-semibold">{{ inv.total_amount | pkr }}</td>
                <td class="text-success">{{ inv.paid_amount | pkr }}</td>
                <td [class.text-danger]="inv.outstanding_balance > 0">{{ inv.outstanding_balance | pkr }}</td>
                <td><span class="badge" [ngClass]="badge(inv.status)">{{ inv.status }}</span></td>
                <td class="text-end text-nowrap">
                  <button class="btn btn-sm btn-outline-primary me-1" (click)="preview(inv)" title="View / Print"><i class="bi bi-printer"></i></button>
                  <button class="btn btn-sm btn-outline-danger" (click)="downloadPdf(inv)" title="Download PDF"><i class="bi bi-file-earmark-pdf"></i></button>
                </td>
              </tr>
            } @empty {
              <tr><td colspan="9" class="text-center text-secondary py-5">No invoices generated yet.</td></tr>
            }
          </tbody>
        </table>
      </div>
    </div>

    <!-- Printable Preview Modal -->
    @if (activeInvoice(); as inv) {
      <div class="modal-backdrop-custom">
        <div class="modal-panel modal-lg">
          <div class="modal-panel-header no-print">
            <h5 class="m-0 fw-bold">Invoice {{ inv.invoice_number }}</h5>
            <div class="d-flex gap-2">
              <button class="btn btn-sm btn-outline-danger" (click)="downloadPdf(inv)"><i class="bi bi-file-earmark-pdf me-1"></i>PDF</button>
              <button class="btn btn-sm btn-primary" (click)="print()"><i class="bi bi-printer me-1"></i>Print</button>
              <button class="btn-close" (click)="activeInvoice.set(null)"></button>
            </div>
          </div>
          <div class="modal-panel-body">
            <div class="d-flex justify-content-between align-items-start pb-3 border-bottom mb-3">
              <div>
                <h3 class="fw-bold text-primary mb-1">{{ inv.company?.company_name || 'Apex Rent a Car' }}</h3>
                <div class="small text-secondary">{{ inv.company?.address }}</div>
                <div class="small text-secondary">{{ inv.company?.phone }} · {{ inv.company?.email }}</div>
              </div>
              <div class="text-end">
                <h4 class="fw-bold mb-1">INVOICE</h4>
                <div class="small"><strong>No:</strong> {{ inv.invoice_number }}</div>
                <div class="small"><strong>Date:</strong> {{ inv.invoice_date }}</div>
                <span class="badge mt-1" [ngClass]="badge(inv.status)">{{ inv.status }}</span>
              </div>
            </div>

            <div class="row g-3 mb-4 small">
              <div class="col-6">
                <div class="fw-bold text-uppercase text-secondary mb-1">Bill To</div>
                <div class="fw-semibold fs-6">{{ inv.customer_name }}</div>
                <div>CNIC: {{ inv.customer_cnic }}</div>
                <div>Phone: {{ inv.customer_phone }}</div>
                <div>{{ inv.customer_address }}</div>
              </div>
              <div class="col-6">
                <div class="fw-bold text-uppercase text-secondary mb-1">Vehicle & Rental</div>
                <div class="fw-semibold fs-6">{{ inv.brand }} {{ inv.model }} ({{ inv.manufacturing_year }})</div>
                <div>Reg #: {{ inv.registration_number }} · {{ inv.color }}</div>
                <div>Booking: {{ inv.booking_number }} ({{ inv.rental_days }} day(s))</div>
                <div>{{ inv.pickup_datetime | slice:0:16 }} → {{ inv.return_datetime | slice:0:16 }}</div>
              </div>
            </div>

            <table class="table table-bordered">
              <thead><tr><th>Description</th><th class="text-end">Amount</th></tr></thead>
              <tbody>
                <tr><td>Rental Charges ({{ inv.rental_days }} days &#64; {{ inv.daily_rate | pkr }})</td><td class="text-end">{{ inv.rental_charges | pkr }}</td></tr>
                <tr><td>Security Deposit</td><td class="text-end">{{ inv.security_deposit | pkr }}</td></tr>
                <tr><td>Additional Charges</td><td class="text-end">{{ inv.additional_charges | pkr }}</td></tr>
                <tr><td>Late Return Charges</td><td class="text-end">{{ inv.late_return_charges | pkr }}</td></tr>
                <tr><td>Discount</td><td class="text-end">-{{ inv.discount | pkr }}</td></tr>
                <tr class="table-light fw-bold"><td>Total Amount</td><td class="text-end">{{ inv.total_amount | pkr }}</td></tr>
                <tr><td class="text-success fw-medium">Paid Amount</td><td class="text-end text-success fw-medium">{{ inv.paid_amount | pkr }}</td></tr>
                <tr><td class="fw-bold">Outstanding Balance</td><td class="text-end fw-bold" [class.text-danger]="inv.outstanding_balance > 0">{{ inv.outstanding_balance | pkr }}</td></tr>
              </tbody>
            </table>

            <div class="text-center small text-secondary mt-4">{{ inv.company?.invoice_footer || 'Thank you for your business.' }}</div>
          </div>
        </div>
      </div>
    }
  `,
})
export class InvoicesComponent implements OnInit {
  private api = inject(ApiService);
  private toast = inject(ToastService);

  invoices = signal<Invoice[]>([]);
  uninvoicedBookings = signal<Booking[]>([]);
  activeInvoice = signal<Invoice | null>(null);
  selectedBookingId = '';
  badge = statusBadgeClass;

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.api.get<ApiListResponse<Invoice>>('/invoices', { limit: 100 }).subscribe((r) => this.invoices.set(r.data));
    this.api.get<ApiListResponse<Booking>>('/bookings', { limit: 100 }).subscribe((r) => {
      this.uninvoicedBookings.set(r.data.filter((b) => !b.invoice_id && b.status !== 'Cancelled'));
    });
  }

  generate(): void {
    if (!this.selectedBookingId) return;
    this.api.post(`/invoices/generate/${this.selectedBookingId}`, {}).subscribe({
      next: () => {
        this.toast.success('Invoice generated');
        this.selectedBookingId = '';
        this.load();
      },
      error: (err) => this.toast.error(err?.error?.message || 'Generation failed'),
    });
  }

  preview(inv: Invoice): void {
    this.api.get<{ data: Invoice }>(`/invoices/${inv.id}`).subscribe({
      next: (r) => this.activeInvoice.set(r.data),
      error: (err) => this.toast.error(err?.error?.message || 'Failed to load invoice'),
    });
  }

  downloadPdf(inv: Invoice): void {
    this.api.download(`/invoices/${inv.id}/pdf`).subscribe({
      next: (blob) => triggerBlobDownload(blob, `${inv.invoice_number}.pdf`),
      error: () => this.toast.error('PDF download failed'),
    });
  }

  print(): void {
    window.print();
  }
}

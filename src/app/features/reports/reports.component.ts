import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { triggerBlobDownload } from '../../shared/utils/status-badge';

@Component({
  selector: 'app-reports',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="page-header">
      <div>
        <h1 class="page-title">Reports & Analytics</h1>
        <p class="page-subtitle">Generate financial, utilization, and operational reports with PDF/Excel export</p>
      </div>
      <div class="d-flex gap-2">
        <button class="btn btn-outline-success btn-sm" (click)="exportReport('xlsx')">
          <i class="bi bi-file-earmark-excel me-1"></i> Export Excel
        </button>
        <button class="btn btn-outline-danger btn-sm" (click)="exportReport('pdf')">
          <i class="bi bi-file-earmark-pdf me-1"></i> Export PDF
        </button>
      </div>
    </div>

    <div class="card-surface p-3 mb-3">
      <div class="row g-2 align-items-end">
        <div class="col-md-4">
          <label class="form-label small fw-medium mb-1">Report Type</label>
          <select class="form-select" [(ngModel)]="reportType" (change)="load()">
            @for (rt of reportTypes; track rt.key) {
              <option [value]="rt.key">{{ rt.label }}</option>
            }
          </select>
        </div>
        <div class="col-md-3">
          <label class="form-label small fw-medium mb-1">From Date</label>
          <input type="date" class="form-control" [(ngModel)]="fromDate">
        </div>
        <div class="col-md-3">
          <label class="form-label small fw-medium mb-1">To Date</label>
          <input type="date" class="form-control" [(ngModel)]="toDate">
        </div>
        <div class="col-md-2">
          <button class="btn btn-primary w-100" (click)="load()">Generate</button>
        </div>
      </div>
    </div>

    <div class="card-surface overflow-hidden">
      <div class="table-responsive">
        <table class="table table-hover mb-0">
          <thead>
            <tr>
              @for (col of columns(); track col) {
                <th>{{ formatCol(col) }}</th>
              }
            </tr>
          </thead>
          <tbody>
            @for (row of rows(); track $index) {
              <tr>
                @for (col of columns(); track col) {
                  <td>{{ row[col] }}</td>
                }
              </tr>
            } @empty {
              <tr><td class="text-center text-secondary py-5" [attr.colspan]="columns().length || 1">No data found for the selected report and filters.</td></tr>
            }
          </tbody>
        </table>
      </div>
    </div>
  `,
})
export class ReportsComponent implements OnInit {
  private api = inject(ApiService);
  private toast = inject(ToastService);

  reportTypes = [
    { key: 'profit-loss', label: 'Profit & Loss' },
    { key: 'daily-revenue', label: 'Daily Revenue' },
    { key: 'monthly-revenue', label: 'Monthly Revenue' },
    { key: 'yearly-revenue', label: 'Yearly Revenue' },
    { key: 'vehicle-utilization', label: 'Vehicle Utilization' },
    { key: 'booking-history', label: 'Booking History' },
    { key: 'customer-history', label: 'Customer Rental History' },
    { key: 'outstanding-payments', label: 'Outstanding Payments' },
    { key: 'expenses', label: 'Expenses Report' },
  ];

  reportType = 'profit-loss';
  fromDate = '';
  toDate = '';
  rows = signal<any[]>([]);
  columns = signal<string[]>([]);

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.api.get<{ data: any[] }>(`/reports/${this.reportType}`, { from: this.fromDate, to: this.toDate }).subscribe({
      next: (r) => {
        this.rows.set(r.data || []);
        this.columns.set(r.data && r.data.length ? Object.keys(r.data[0]) : []);
      },
      error: (err) => this.toast.error(err?.error?.message || 'Failed to generate report'),
    });
  }

  exportReport(format: 'xlsx' | 'pdf'): void {
    this.api.download(`/reports/${this.reportType}/export`, { format, from: this.fromDate, to: this.toDate }).subscribe({
      next: (blob) => triggerBlobDownload(blob, `${this.reportType}-report.${format}`),
      error: () => this.toast.error(`Failed to export ${format.toUpperCase()}`),
    });
  }

  formatCol(col: string): string {
    return col.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  }
}

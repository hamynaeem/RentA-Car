import { AfterViewInit, Component, ElementRef, OnDestroy, OnInit, ViewChild, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import Chart from 'chart.js/auto';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { CurrencyPkrPipe } from '../../shared/pipes/currency-pkr.pipe';
import { statusBadgeClass } from '../../shared/utils/status-badge';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, RouterLink, CurrencyPkrPipe],
  template: `
    <div class="page-header">
      <div>
        <h1 class="page-title">Dashboard Overview</h1>
        <p class="page-subtitle">Real-time fleet, bookings, revenue, and financial performance</p>
      </div>
      <div class="d-flex gap-2">
        <button class="btn btn-outline-secondary btn-sm" (click)="loadData()">
          <i class="bi bi-arrow-clockwise me-1"></i> Refresh
        </button>
        <a routerLink="/bookings" class="btn btn-primary btn-sm">
          <i class="bi bi-plus-lg me-1"></i> Create Booking
        </a>
      </div>
    </div>

    @if (loading()) {
      <div class="text-center py-5">
        <div class="spinner-border text-primary"></div>
        <div class="small text-secondary mt-2">Loading dashboard metrics...</div>
      </div>
    } @else {
      <!-- KPI Cards Row 1 -->
      <div class="row g-3 mb-3">
        <div class="col-6 col-xl-3">
          <div class="kpi-card d-flex align-items-center justify-content-between">
            <div>
              <div class="kpi-label">Total Vehicles</div>
              <div class="kpi-value">{{ kpis().total_vehicles }}</div>
              <small class="text-success fw-medium">{{ kpis().available_vehicles }} available</small>
            </div>
            <div class="kpi-icon bg-primary bg-opacity-10 text-primary"><i class="bi bi-car-front-fill"></i></div>
          </div>
        </div>
        <div class="col-6 col-xl-3">
          <div class="kpi-card d-flex align-items-center justify-content-between">
            <div>
              <div class="kpi-label">Rented Vehicles</div>
              <div class="kpi-value">{{ kpis().rented_vehicles }}</div>
              <small class="text-warning fw-medium">{{ kpis().maintenance_vehicles }} maintenance</small>
            </div>
            <div class="kpi-icon bg-info bg-opacity-10 text-info"><i class="bi bi-key-fill"></i></div>
          </div>
        </div>
        <div class="col-6 col-xl-3">
          <div class="kpi-card d-flex align-items-center justify-content-between">
            <div>
              <div class="kpi-label">Total Customers</div>
              <div class="kpi-value">{{ kpis().total_customers }}</div>
              <small class="text-primary fw-medium">{{ kpis().active_bookings }} active bookings</small>
            </div>
            <div class="kpi-icon bg-success bg-opacity-10 text-success"><i class="bi bi-people-fill"></i></div>
          </div>
        </div>
        <div class="col-6 col-xl-3">
          <div class="kpi-card d-flex align-items-center justify-content-between">
            <div>
              <div class="kpi-label">Today's Bookings</div>
              <div class="kpi-value">{{ kpis().today_bookings }}</div>
              <small class="text-secondary">{{ stats().pending }} pending approval</small>
            </div>
            <div class="kpi-icon bg-warning bg-opacity-10 text-warning"><i class="bi bi-calendar2-check-fill"></i></div>
          </div>
        </div>
      </div>

      <!-- KPI Cards Row 2 (Financials) -->
      <div class="row g-3 mb-4">
        <div class="col-12 col-md-4">
          <div class="kpi-card d-flex align-items-center justify-content-between">
            <div>
              <div class="kpi-label">Total Revenue</div>
              <div class="kpi-value text-success">{{ kpis().total_revenue | pkr }}</div>
              <small class="text-secondary">Collected payments</small>
            </div>
            <div class="kpi-icon bg-success bg-opacity-10 text-success"><i class="bi bi-cash-stack"></i></div>
          </div>
        </div>
        <div class="col-12 col-md-4">
          <div class="kpi-card d-flex align-items-center justify-content-between">
            <div>
              <div class="kpi-label">Pending Payments</div>
              <div class="kpi-value text-danger">{{ kpis().pending_payments | pkr }}</div>
              <small class="text-secondary">Outstanding balance</small>
            </div>
            <div class="kpi-icon bg-danger bg-opacity-10 text-danger"><i class="bi bi-exclamation-circle-fill"></i></div>
          </div>
        </div>
        <div class="col-12 col-md-4">
          <div class="kpi-card d-flex align-items-center justify-content-between">
            <div>
              <div class="kpi-label">Net Profit</div>
              <div class="kpi-value text-primary">{{ kpis().net_profit | pkr }}</div>
              <small class="text-secondary">Expenses: {{ kpis().total_expenses | pkr }}</small>
            </div>
            <div class="kpi-icon bg-primary bg-opacity-10 text-primary"><i class="bi bi-graph-up-arrow"></i></div>
          </div>
        </div>
      </div>

      <!-- Charts -->
      <div class="row g-3 mb-4">
        <div class="col-12 col-xl-8">
          <div class="card-surface p-3 h-100">
            <div class="d-flex justify-content-between align-items-center mb-3">
              <h6 class="fw-bold mb-0">Monthly Revenue vs Expenses</h6>
              <span class="badge badge-soft-primary">Last 12 Months</span>
            </div>
            <div style="height: 290px; position: relative;">
              <canvas #revenueCanvas></canvas>
            </div>
          </div>
        </div>
        <div class="col-12 col-xl-4">
          <div class="card-surface p-3 h-100">
            <h6 class="fw-bold mb-3">Booking Statistics</h6>
            <div style="height: 220px; position: relative;">
              <canvas #statusCanvas></canvas>
            </div>
            <div class="row g-2 mt-2 small text-center">
              <div class="col-4"><div class="p-1 rounded bg-body-tertiary"><strong>{{ stats().pending }}</strong><div class="text-secondary">Pending</div></div></div>
              <div class="col-4"><div class="p-1 rounded bg-body-tertiary"><strong>{{ stats().confirmed }}</strong><div class="text-secondary">Confirmed</div></div></div>
              <div class="col-4"><div class="p-1 rounded bg-body-tertiary"><strong>{{ stats().active }}</strong><div class="text-secondary">Active</div></div></div>
            </div>
          </div>
        </div>
      </div>

      <!-- Tables -->
      <div class="row g-3">
        <div class="col-12 col-xl-7">
          <div class="card-surface p-3 h-100">
            <div class="d-flex justify-content-between align-items-center mb-3">
              <h6 class="fw-bold mb-0">Recent Bookings</h6>
              <a routerLink="/bookings" class="small text-decoration-none">View all</a>
            </div>
            <div class="table-responsive">
              <table class="table table-hover mb-0">
                <thead>
                  <tr>
                    <th>Booking #</th>
                    <th>Customer</th>
                    <th>Vehicle</th>
                    <th>Amount</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  @for (b of recentBookings(); track b.id) {
                    <tr>
                      <td class="fw-semibold">{{ b.booking_number }}</td>
                      <td>
                        <div>{{ b.customer_name }}</div>
                        <small class="text-secondary">{{ b.customer_phone }}</small>
                      </td>
                      <td>
                        <div>{{ b.vehicle_name }}</div>
                        <small class="text-secondary">{{ b.registration_number }}</small>
                      </td>
                      <td class="fw-medium">{{ b.total_amount | pkr }}</td>
                      <td><span class="badge" [ngClass]="badge(b.status)">{{ b.status }}</span></td>
                    </tr>
                  } @empty {
                    <tr><td colspan="5" class="text-center text-secondary py-4">No bookings yet. Create your first booking!</td></tr>
                  }
                </tbody>
              </table>
            </div>
          </div>
        </div>
        <div class="col-12 col-xl-5">
          <div class="card-surface p-3 h-100">
            <div class="d-flex justify-content-between align-items-center mb-3">
              <h6 class="fw-bold mb-0">Recent Transactions</h6>
              <a routerLink="/payments" class="small text-decoration-none">View all</a>
            </div>
            <div class="table-responsive">
              <table class="table table-hover mb-0">
                <thead>
                  <tr>
                    <th>Receipt</th>
                    <th>Customer</th>
                    <th>Method</th>
                    <th class="text-end">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  @for (t of recentTransactions(); track t.id) {
                    <tr>
                      <td>
                        <div class="fw-semibold">{{ t.receipt_number }}</div>
                        <small class="text-secondary">{{ t.payment_type }}</small>
                      </td>
                      <td>{{ t.customer_name }}</td>
                      <td><span class="badge badge-soft-secondary">{{ t.payment_method }}</span></td>
                      <td class="text-end fw-semibold" [class.text-danger]="t.payment_type === 'Refund'" [class.text-success]="t.payment_type !== 'Refund'">
                        {{ t.payment_type === 'Refund' ? '-' : '+' }}{{ t.amount | pkr }}
                      </td>
                    </tr>
                  } @empty {
                    <tr><td colspan="4" class="text-center text-secondary py-4">No transactions recorded yet.</td></tr>
                  }
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    }
  `,
})
export class DashboardComponent implements OnInit, AfterViewInit, OnDestroy {
  private api = inject(ApiService);
  private toast = inject(ToastService);

  @ViewChild('revenueCanvas') revenueCanvas?: ElementRef<HTMLCanvasElement>;
  @ViewChild('statusCanvas') statusCanvas?: ElementRef<HTMLCanvasElement>;

  private revenueChart?: Chart;
  private statusChart?: Chart;

  loading = signal(true);
  kpis = signal<any>({
    total_vehicles: 0, available_vehicles: 0, rented_vehicles: 0, maintenance_vehicles: 0,
    total_customers: 0, active_bookings: 0, today_bookings: 0,
    total_revenue: 0, pending_payments: 0, total_expenses: 0, net_profit: 0,
  });
  stats = signal<any>({ total: 0, pending: 0, confirmed: 0, active: 0, completed: 0, cancelled: 0 });
  monthlySeries = signal<any[]>([]);
  recentBookings = signal<any[]>([]);
  recentTransactions = signal<any[]>([]);

  badge = statusBadgeClass;

  ngOnInit(): void {
    this.loadData();
  }

  ngAfterViewInit(): void {
    // charts rendered after data loads
  }

  ngOnDestroy(): void {
    this.revenueChart?.destroy();
    this.statusChart?.destroy();
  }

  loadData(): void {
    this.loading.set(true);
    this.api.get<any>('/dashboard/summary').subscribe({
      next: (res) => {
        this.kpis.set(res.kpis);
        this.stats.set(res.booking_stats);
        this.monthlySeries.set(res.monthly_series || []);
        this.recentBookings.set(res.recent_bookings || []);
        this.recentTransactions.set(res.recent_transactions || []);
        this.loading.set(false);
        setTimeout(() => this.renderCharts(), 50);
      },
      error: (err) => {
        this.toast.error(err?.error?.message || 'Failed to load dashboard');
        this.loading.set(false);
      },
    });
  }

  private renderCharts(): void {
    this.revenueChart?.destroy();
    this.statusChart?.destroy();

    if (this.revenueCanvas) {
      const series = this.monthlySeries();
      this.revenueChart = new Chart(this.revenueCanvas.nativeElement, {
        type: 'bar',
        data: {
          labels: series.map((m) => m.month),
          datasets: [
            { label: 'Revenue (PKR)', data: series.map((m) => m.revenue), backgroundColor: '#1d4ed8', borderRadius: 6 },
            { label: 'Expenses (PKR)', data: series.map((m) => m.expenses), backgroundColor: '#94a3b8', borderRadius: 6 },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { position: 'top' } },
          scales: { y: { beginAtZero: true } },
        },
      });
    }

    if (this.statusCanvas) {
      const s = this.stats();
      this.statusChart = new Chart(this.statusCanvas.nativeElement, {
        type: 'doughnut',
        data: {
          labels: ['Pending', 'Confirmed', 'Active', 'Completed', 'Cancelled'],
          datasets: [{
            data: [s.pending, s.confirmed, s.active, s.completed, s.cancelled],
            backgroundColor: ['#f59e0b', '#0ea5e9', '#1d4ed8', '#16a34a', '#ef4444'],
            borderWidth: 0,
          }],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { position: 'bottom' } },
        },
      });
    }
  }
}

import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { Vehicle } from '../../core/models/models';
import { CurrencyPkrPipe } from '../../shared/pipes/currency-pkr.pipe';
import { statusBadgeClass } from '../../shared/utils/status-badge';

@Component({
  selector: 'app-vehicle-detail',
  standalone: true,
  imports: [CommonModule, RouterLink, CurrencyPkrPipe],
  template: `
    <div class="page-header">
      <div>
        <a routerLink="/vehicles" class="text-decoration-none small"><i class="bi bi-arrow-left me-1"></i>Back to Fleet</a>
        <h1 class="page-title mt-1">{{ vehicle()?.brand }} {{ vehicle()?.model }}</h1>
        <p class="page-subtitle">{{ vehicle()?.registration_number }} · {{ vehicle()?.vehicle_code }}</p>
      </div>
      @if (vehicle()) {
        <span class="badge fs-6 px-3 py-2" [ngClass]="badge(vehicle()!.status)">{{ vehicle()!.status }}</span>
      }
    </div>

    @if (vehicle(); as v) {
      <div class="row g-3">
        <div class="col-lg-5">
          <div class="card-surface p-3 mb-3">
            @if (v.primary_image) {
              <img [src]="v.primary_image" class="w-100 rounded mb-3" style="max-height: 280px; object-fit: cover;" alt="">
            } @else {
              <div class="rounded bg-body-tertiary d-flex align-items-center justify-content-center mb-3" style="height: 220px;">
                <i class="bi bi-car-front fs-1 text-secondary"></i>
              </div>
            }
            <div class="row g-2 small">
              <div class="col-6"><strong>Year:</strong> {{ v.manufacturing_year }}</div>
              <div class="col-6"><strong>Color:</strong> {{ v.color }}</div>
              <div class="col-6"><strong>Type:</strong> {{ v.vehicle_type }}</div>
              <div class="col-6"><strong>Fuel:</strong> {{ v.fuel_type }}</div>
              <div class="col-6"><strong>Transmission:</strong> {{ v.transmission }}</div>
              <div class="col-6"><strong>Seats:</strong> {{ v.seating_capacity }}</div>
              <div class="col-6"><strong>Mileage:</strong> {{ v.mileage | number }} km</div>
              <div class="col-6"><strong>Insurance Exp:</strong> {{ v.insurance_expiry || '—' }}</div>
              <div class="col-6"><strong>Reg Exp:</strong> {{ v.registration_expiry || '—' }}</div>
            </div>
          </div>
          <div class="card-surface p-3">
            <h6 class="fw-bold mb-2">Pricing Tiers</h6>
            <div class="d-flex justify-content-between py-1 border-bottom"><span>Daily Rate</span><strong>{{ v.daily_rate | pkr }}</strong></div>
            <div class="d-flex justify-content-between py-1 border-bottom"><span>Weekly Rate</span><strong>{{ v.weekly_rate | pkr }}</strong></div>
            <div class="d-flex justify-content-between py-1 border-bottom"><span>Monthly Rate</span><strong>{{ v.monthly_rate | pkr }}</strong></div>
            <div class="d-flex justify-content-between py-1"><span>Security Deposit</span><strong>{{ v.security_deposit | pkr }}</strong></div>
          </div>
        </div>

        <div class="col-lg-7">
          <div class="card-surface p-3">
            <h6 class="fw-bold mb-3">Booking History</h6>
            <div class="table-responsive">
              <table class="table table-hover mb-0">
                <thead>
                  <tr><th>Booking #</th><th>Customer</th><th>Period</th><th>Amount</th><th>Status</th></tr>
                </thead>
                <tbody>
                  @for (b of v.bookings || []; track b.id) {
                    <tr>
                      <td class="fw-semibold">{{ b.booking_number }}</td>
                      <td>{{ b.customer_name }}<div class="small text-secondary">{{ b.customer_phone }}</div></td>
                      <td class="small">{{ b.pickup_datetime | slice:0:10 }} → {{ b.return_datetime | slice:0:10 }}</td>
                      <td>{{ b.total_amount | pkr }}</td>
                      <td><span class="badge" [ngClass]="badge(b.status)">{{ b.status }}</span></td>
                    </tr>
                  } @empty {
                    <tr><td colspan="5" class="text-center text-secondary py-4">No bookings for this vehicle yet.</td></tr>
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
export class VehicleDetailComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private api = inject(ApiService);
  private toast = inject(ToastService);

  vehicle = signal<Vehicle | null>(null);
  badge = statusBadgeClass;

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      this.api.get<{ data: Vehicle }>(`/vehicles/${id}`).subscribe({
        next: (res) => this.vehicle.set(res.data),
        error: (err) => this.toast.error(err?.error?.message || 'Vehicle not found'),
      });
    }
  }
}

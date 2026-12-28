import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { ApiListResponse, Booking } from '../../core/models/models';
import { CurrencyPkrPipe } from '../../shared/pipes/currency-pkr.pipe';

@Component({
  selector: 'app-rentals',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, CurrencyPkrPipe],
  template: `
    <div class="page-header">
      <div>
        <h1 class="page-title">Vehicle Pickup & Return</h1>
        <p class="page-subtitle">Process handover checklists, mileage, fuel levels, damage notes, and final calculations</p>
      </div>
    </div>

    <div class="row g-3 mb-4">
      <div class="col-lg-6">
        <div class="card-surface p-3 h-100">
          <h6 class="fw-bold mb-3"><i class="bi bi-box-arrow-up-right text-primary me-1"></i>Ready for Pickup (Confirmed)</h6>
          <div class="table-responsive">
            <table class="table table-sm table-hover mb-0">
              <thead><tr><th>Booking</th><th>Customer</th><th>Vehicle</th><th class="text-end">Action</th></tr></thead>
              <tbody>
                @for (b of confirmedBookings(); track b.id) {
                  <tr>
                    <td class="fw-semibold">{{ b.booking_number }}</td>
                    <td>{{ b.customer_name }}</td>
                    <td>{{ b.brand }} {{ b.model }}<div class="small text-secondary">{{ b.registration_number }}</div></td>
                    <td class="text-end"><button class="btn btn-sm btn-primary" (click)="openPickup(b)">Pickup</button></td>
                  </tr>
                } @empty {
                  <tr><td colspan="4" class="text-center text-secondary py-3">No confirmed bookings awaiting pickup.</td></tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div class="col-lg-6">
        <div class="card-surface p-3 h-100">
          <h6 class="fw-bold mb-3"><i class="bi bi-box-arrow-in-down-left text-success me-1"></i>Currently Rented (Active)</h6>
          <div class="table-responsive">
            <table class="table table-sm table-hover mb-0">
              <thead><tr><th>Booking</th><th>Customer</th><th>Vehicle</th><th class="text-end">Action</th></tr></thead>
              <tbody>
                @for (b of activeBookings(); track b.id) {
                  <tr>
                    <td class="fw-semibold">{{ b.booking_number }}</td>
                    <td>{{ b.customer_name }}</td>
                    <td>{{ b.brand }} {{ b.model }}<div class="small text-secondary">{{ b.registration_number }}</div></td>
                    <td class="text-end"><button class="btn btn-sm btn-success" (click)="openReturn(b)">Return</button></td>
                  </tr>
                } @empty {
                  <tr><td colspan="4" class="text-center text-secondary py-3">No active rentals awaiting return.</td></tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>

    <div class="row g-3">
      <div class="col-lg-6">
        <div class="card-surface p-3">
          <h6 class="fw-bold mb-3">Recent Pickups</h6>
          <div class="table-responsive">
            <table class="table table-sm mb-0">
              <thead><tr><th>Booking</th><th>Vehicle</th><th>Mileage</th><th>Fuel</th><th>Condition</th></tr></thead>
              <tbody>
                @for (p of pickups(); track p.id) {
                  <tr>
                    <td class="fw-semibold">{{ p.booking_number }}</td>
                    <td>{{ p.vehicle_name }}</td>
                    <td>{{ p.starting_mileage | number }} km</td>
                    <td>{{ p.fuel_level }}</td>
                    <td>{{ p.vehicle_condition }}</td>
                  </tr>
                } @empty { <tr><td colspan="5" class="text-center text-secondary py-3">No pickups recorded.</td></tr> }
              </tbody>
            </table>
          </div>
        </div>
      </div>
      <div class="col-lg-6">
        <div class="card-surface p-3">
          <h6 class="fw-bold mb-3">Recent Returns</h6>
          <div class="table-responsive">
            <table class="table table-sm mb-0">
              <thead><tr><th>Booking</th><th>Vehicle</th><th>End Mileage</th><th>Late Fee</th><th>Final Total</th></tr></thead>
              <tbody>
                @for (r of returns(); track r.id) {
                  <tr>
                    <td class="fw-semibold">{{ r.booking_number }}</td>
                    <td>{{ r.vehicle_name }}</td>
                    <td>{{ r.ending_mileage | number }} km</td>
                    <td>{{ r.late_return_charges | pkr }}</td>
                    <td class="fw-semibold">{{ r.final_total_amount | pkr }}</td>
                  </tr>
                } @empty { <tr><td colspan="5" class="text-center text-secondary py-3">No returns recorded.</td></tr> }
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>

    <!-- Pickup Modal -->
    @if (pickupBooking(); as pb) {
      <div class="modal-backdrop-custom">
        <div class="modal-panel">
          <div class="modal-panel-header">
            <h5 class="m-0 fw-bold">Pickup Checklist — {{ pb.booking_number }}</h5>
            <button class="btn-close" (click)="pickupBooking.set(null)"></button>
          </div>
          <form [formGroup]="pickupForm" (ngSubmit)="submitPickup()">
            <div class="modal-panel-body">
              <div class="row g-3">
                <div class="col-md-6">
                  <label class="form-label small fw-medium">Vehicle Condition *</label>
                  <select class="form-select" formControlName="vehicle_condition">
                    <option value="Excellent">Excellent</option>
                    <option value="Good">Good</option>
                    <option value="Fair">Fair</option>
                  </select>
                </div>
                <div class="col-md-6">
                  <label class="form-label small fw-medium">Fuel Level *</label>
                  <select class="form-select" formControlName="fuel_level">
                    <option value="Full">Full</option>
                    <option value="3/4">3/4</option>
                    <option value="1/2">1/2</option>
                    <option value="1/4">1/4</option>
                    <option value="Empty">Empty</option>
                  </select>
                </div>
                <div class="col-md-6">
                  <label class="form-label small fw-medium">Starting Mileage (km) *</label>
                  <input type="number" class="form-control" formControlName="starting_mileage">
                </div>
                <div class="col-md-6">
                  <label class="form-label small fw-medium">Vehicle Photos</label>
                  <input type="file" class="form-control" accept="image/*" multiple (change)="onPickupFiles($event)">
                </div>
                <div class="col-12">
                  <label class="form-label small fw-medium">Existing Damage Notes</label>
                  <textarea class="form-control" rows="2" formControlName="existing_damage_notes"></textarea>
                </div>
                <div class="col-12">
                  <div class="form-check">
                    <input type="checkbox" class="form-check-input" id="custConf" formControlName="customer_confirmed">
                    <label class="form-check-label small" for="custConf">Customer confirmed vehicle condition & checklist</label>
                  </div>
                </div>
              </div>
            </div>
            <div class="modal-panel-footer">
              <button type="button" class="btn btn-light" (click)="pickupBooking.set(null)">Cancel</button>
              <button type="submit" class="btn btn-primary" [disabled]="pickupForm.invalid">Confirm Pickup</button>
            </div>
          </form>
        </div>
      </div>
    }

    <!-- Return Modal -->
    @if (returnBooking(); as rb) {
      <div class="modal-backdrop-custom">
        <div class="modal-panel">
          <div class="modal-panel-header">
            <h5 class="m-0 fw-bold">Return Checklist — {{ rb.booking_number }}</h5>
            <button class="btn-close" (click)="returnBooking.set(null)"></button>
          </div>
          <form [formGroup]="returnForm" (ngSubmit)="submitReturn()">
            <div class="modal-panel-body">
              <div class="row g-3">
                <div class="col-md-6">
                  <label class="form-label small fw-medium">Ending Mileage (km) *</label>
                  <input type="number" class="form-control" formControlName="ending_mileage">
                </div>
                <div class="col-md-6">
                  <label class="form-label small fw-medium">Fuel Level *</label>
                  <select class="form-select" formControlName="fuel_level">
                    <option value="Full">Full</option>
                    <option value="3/4">3/4</option>
                    <option value="1/2">1/2</option>
                    <option value="1/4">1/4</option>
                    <option value="Empty">Empty</option>
                  </select>
                </div>
                <div class="col-md-4">
                  <label class="form-label small fw-medium">Late Return Charges</label>
                  <input type="number" class="form-control" formControlName="late_return_charges" placeholder="Auto">
                </div>
                <div class="col-md-4">
                  <label class="form-label small fw-medium">Additional Charges</label>
                  <input type="number" class="form-control" formControlName="additional_charges">
                </div>
                <div class="col-md-4">
                  <label class="form-label small fw-medium">Next Vehicle Status</label>
                  <select class="form-select" formControlName="next_vehicle_status">
                    <option value="Available">Available</option>
                    <option value="Maintenance">Maintenance</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </div>
                <div class="col-12">
                  <label class="form-label small fw-medium">New Damage Notes</label>
                  <textarea class="form-control" rows="2" formControlName="new_damage_notes"></textarea>
                </div>
                <div class="col-12">
                  <label class="form-label small fw-medium">Return Notes</label>
                  <textarea class="form-control" rows="2" formControlName="notes"></textarea>
                </div>
              </div>
            </div>
            <div class="modal-panel-footer">
              <button type="button" class="btn btn-light" (click)="returnBooking.set(null)">Cancel</button>
              <button type="submit" class="btn btn-success" [disabled]="returnForm.invalid">Complete Return</button>
            </div>
          </form>
        </div>
      </div>
    }
  `,
})
export class RentalsComponent implements OnInit {
  private api = inject(ApiService);
  private fb = inject(FormBuilder);
  private toast = inject(ToastService);

  confirmedBookings = signal<Booking[]>([]);
  activeBookings = signal<Booking[]>([]);
  pickups = signal<any[]>([]);
  returns = signal<any[]>([]);

  pickupBooking = signal<Booking | null>(null);
  returnBooking = signal<Booking | null>(null);
  pickupFiles: File[] = [];

  pickupForm = this.fb.group({
    vehicle_condition: ['Good', Validators.required],
    fuel_level: ['Full', Validators.required],
    starting_mileage: [0, [Validators.required, Validators.min(0)]],
    existing_damage_notes: [''],
    customer_confirmed: [true],
  });

  returnForm = this.fb.group({
    ending_mileage: [0, [Validators.required, Validators.min(0)]],
    fuel_level: ['Full', Validators.required],
    late_return_charges: [0],
    additional_charges: [0],
    next_vehicle_status: ['Available', Validators.required],
    new_damage_notes: [''],
    notes: [''],
  });

  ngOnInit(): void {
    this.loadAll();
  }

  loadAll(): void {
    this.api.get<ApiListResponse<Booking>>('/bookings', { status: 'Confirmed', limit: 50 }).subscribe((r) => this.confirmedBookings.set(r.data));
    this.api.get<ApiListResponse<Booking>>('/bookings', { status: 'Active', limit: 50 }).subscribe((r) => this.activeBookings.set(r.data));
    this.api.get<{ data: any[] }>('/rentals/pickups').subscribe((r) => this.pickups.set(r.data));
    this.api.get<{ data: any[] }>('/rentals/returns').subscribe((r) => this.returns.set(r.data));
  }

  openPickup(b: Booking): void {
    this.pickupBooking.set(b);
    this.pickupFiles = [];
    this.pickupForm.reset({ vehicle_condition: 'Good', fuel_level: 'Full', starting_mileage: 0, existing_damage_notes: '', customer_confirmed: true });
  }

  onPickupFiles(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.pickupFiles = input.files ? Array.from(input.files) : [];
  }

  submitPickup(): void {
    const pb = this.pickupBooking();
    if (!pb) return;
    const fd = new FormData();
    Object.entries(this.pickupForm.value).forEach(([k, v]) => fd.append(k, String(v ?? '')));
    this.pickupFiles.forEach((f) => fd.append('photos', f));
    this.api.post(`/rentals/${pb.id}/pickup`, fd).subscribe({
      next: () => {
        this.toast.success('Vehicle pickup completed');
        this.pickupBooking.set(null);
        this.loadAll();
      },
      error: (err) => this.toast.error(err?.error?.message || 'Pickup failed'),
    });
  }

  openReturn(b: Booking): void {
    this.returnBooking.set(b);
    this.returnForm.reset({
      ending_mileage: 0, fuel_level: 'Full', late_return_charges: 0,
      additional_charges: 0, next_vehicle_status: 'Available', new_damage_notes: '', notes: '',
    });
  }

  submitReturn(): void {
    const rb = this.returnBooking();
    if (!rb) return;
    this.api.post(`/rentals/${rb.id}/return`, this.returnForm.value).subscribe({
      next: () => {
        this.toast.success('Vehicle return completed and status updated');
        this.returnBooking.set(null);
        this.loadAll();
      },
      error: (err) => this.toast.error(err?.error?.message || 'Return failed'),
    });
  }
}

import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { AuthService } from '../../core/services/auth.service';
import { ApiListResponse, Vehicle } from '../../core/models/models';
import { CurrencyPkrPipe } from '../../shared/pipes/currency-pkr.pipe';
import { ConfirmDialogComponent } from '../../shared/components/confirm-dialog.component';
import { statusBadgeClass } from '../../shared/utils/status-badge';

@Component({
  selector: 'app-vehicles',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, RouterLink, CurrencyPkrPipe, ConfirmDialogComponent],
  template: `
    <div class="page-header">
      <div>
        <h1 class="page-title">Vehicle Management</h1>
        <p class="page-subtitle">Manage your fleet, pricing tiers, documents, and availability</p>
      </div>
      <button class="btn btn-primary" (click)="openAdd()">
        <i class="bi bi-plus-lg me-1"></i> Add Vehicle
      </button>
    </div>

    <!-- Filters -->
    <div class="card-surface p-3 mb-3">
      <div class="row g-2 align-items-end">
        <div class="col-12 col-md-4">
          <label class="form-label small fw-medium mb-1">Search</label>
          <input type="text" class="form-control" [(ngModel)]="search" (keyup.enter)="load(1)" placeholder="Reg #, brand, model, color...">
        </div>
        <div class="col-6 col-md-2">
          <label class="form-label small fw-medium mb-1">Brand</label>
          <select class="form-select" [(ngModel)]="brandFilter" (change)="load(1)">
            <option value="">All Brands</option>
            @for (b of brands(); track b) { <option [value]="b">{{ b }}</option> }
          </select>
        </div>
        <div class="col-6 col-md-2">
          <label class="form-label small fw-medium mb-1">Category</label>
          <select class="form-select" [(ngModel)]="typeFilter" (change)="load(1)">
            <option value="">All Types</option>
            @for (t of types(); track t) { <option [value]="t">{{ t }}</option> }
          </select>
        </div>
        <div class="col-6 col-md-2">
          <label class="form-label small fw-medium mb-1">Status</label>
          <select class="form-select" [(ngModel)]="statusFilter" (change)="load(1)">
            <option value="">All Statuses</option>
            @for (s of statuses; track s) { <option [value]="s">{{ s }}</option> }
          </select>
        </div>
        <div class="col-6 col-md-2 d-flex gap-2">
          <button class="btn btn-primary flex-fill" (click)="load(1)">Filter</button>
          <button class="btn btn-outline-secondary" (click)="resetFilters()"><i class="bi bi-x-lg"></i></button>
        </div>
      </div>
    </div>

    <!-- Table -->
    <div class="card-surface overflow-hidden">
      <div class="table-responsive">
        <table class="table table-hover mb-0">
          <thead>
            <tr>
              <th>Vehicle</th>
              <th>Reg #</th>
              <th>Specs</th>
              <th>Daily Rate</th>
              <th>Mileage</th>
              <th>Status</th>
              <th class="text-end">Actions</th>
            </tr>
          </thead>
          <tbody>
            @if (loading()) {
              <tr><td colspan="7" class="text-center py-5"><div class="spinner-border spinner-border-sm text-primary"></div> Loading...</td></tr>
            } @else {
              @for (v of vehicles(); track v.id) {
                <tr>
                  <td>
                    <div class="d-flex align-items-center gap-2">
                      @if (v.primary_image) {
                        <img [src]="v.primary_image" class="thumb-img" alt="">
                      } @else {
                        <div class="thumb-img d-flex align-items-center justify-content-center bg-body-tertiary text-secondary">
                          <i class="bi bi-car-front"></i>
                        </div>
                      }
                      <div>
                        <a [routerLink]="['/vehicles', v.id]" class="fw-semibold text-decoration-none">{{ v.brand }} {{ v.model }}</a>
                        <div class="small text-secondary">{{ v.manufacturing_year }} · {{ v.color }}</div>
                      </div>
                    </div>
                  </td>
                  <td><span class="fw-semibold">{{ v.registration_number }}</span><div class="small text-secondary">{{ v.vehicle_code }}</div></td>
                  <td class="small">{{ v.vehicle_type }} · {{ v.fuel_type }} · {{ v.transmission }} · {{ v.seating_capacity }} seats</td>
                  <td>
                    <div class="fw-semibold">{{ v.daily_rate | pkr }}</div>
                    <small class="text-secondary">Deposit: {{ v.security_deposit | pkr }}</small>
                  </td>
                  <td>{{ v.mileage | number }} km</td>
                  <td><span class="badge" [ngClass]="badge(v.status)">{{ v.status }}</span></td>
                  <td class="text-end text-nowrap">
                    <a [routerLink]="['/vehicles', v.id]" class="btn btn-sm btn-outline-info me-1" title="Details"><i class="bi bi-eye"></i></a>
                    <button class="btn btn-sm btn-outline-primary me-1" (click)="openEdit(v)" title="Edit"><i class="bi bi-pencil"></i></button>
                    @if (auth.isAdmin()) {
                      <button class="btn btn-sm btn-outline-danger" (click)="confirmDelete = v" title="Delete"><i class="bi bi-trash"></i></button>
                    }
                  </td>
                </tr>
              } @empty {
                <tr><td colspan="7" class="text-center py-5 text-secondary">No vehicles found. Click "Add Vehicle" to build your fleet.</td></tr>
              }
            }
          </tbody>
        </table>
      </div>
      @if (totalPages() > 1) {
        <div class="d-flex justify-content-between align-items-center p-3 border-top">
          <small class="text-secondary">Page {{ page() }} of {{ totalPages() }}</small>
          <div class="btn-group btn-group-sm">
            <button class="btn btn-outline-secondary" [disabled]="page() <= 1" (click)="load(page() - 1)">Previous</button>
            <button class="btn btn-outline-secondary" [disabled]="page() >= totalPages()" (click)="load(page() + 1)">Next</button>
          </div>
        </div>
      }
    </div>

    <!-- Modal Form -->
    @if (modalOpen()) {
      <div class="modal-backdrop-custom">
        <div class="modal-panel modal-lg">
          <div class="modal-panel-header">
            <h5 class="m-0 fw-bold">{{ editingId() ? 'Edit Vehicle' : 'Add Vehicle' }}</h5>
            <button class="btn-close" (click)="modalOpen.set(false)"></button>
          </div>
          <form [formGroup]="form" (ngSubmit)="save()">
            <div class="modal-panel-body">
              <div class="row g-3">
                <div class="col-md-4">
                  <label class="form-label small fw-medium">Registration Number *</label>
                  <input class="form-control" formControlName="registration_number" placeholder="LEA-2024-123">
                </div>
                <div class="col-md-4">
                  <label class="form-label small fw-medium">Brand *</label>
                  <input class="form-control" formControlName="brand" placeholder="Toyota">
                </div>
                <div class="col-md-4">
                  <label class="form-label small fw-medium">Model *</label>
                  <input class="form-control" formControlName="model" placeholder="Corolla Altis">
                </div>
                <div class="col-md-3">
                  <label class="form-label small fw-medium">Year *</label>
                  <input type="number" class="form-control" formControlName="manufacturing_year">
                </div>
                <div class="col-md-3">
                  <label class="form-label small fw-medium">Color *</label>
                  <input class="form-control" formControlName="color" placeholder="White">
                </div>
                <div class="col-md-3">
                  <label class="form-label small fw-medium">Vehicle Type *</label>
                  <select class="form-select" formControlName="vehicle_type">
                    <option value="Sedan">Sedan</option>
                    <option value="SUV">SUV</option>
                    <option value="Hatchback">Hatchback</option>
                    <option value="Van">Van</option>
                    <option value="Pickup">Pickup</option>
                    <option value="Luxury">Luxury</option>
                  </select>
                </div>
                <div class="col-md-3">
                  <label class="form-label small fw-medium">Status *</label>
                  <select class="form-select" formControlName="status">
                    @for (s of statuses; track s) { <option [value]="s">{{ s }}</option> }
                  </select>
                </div>
                <div class="col-md-4">
                  <label class="form-label small fw-medium">Fuel Type *</label>
                  <select class="form-select" formControlName="fuel_type">
                    <option value="Petrol">Petrol</option>
                    <option value="Diesel">Diesel</option>
                    <option value="Hybrid">Hybrid</option>
                    <option value="Electric">Electric</option>
                  </select>
                </div>
                <div class="col-md-4">
                  <label class="form-label small fw-medium">Transmission *</label>
                  <select class="form-select" formControlName="transmission">
                    <option value="Automatic">Automatic</option>
                    <option value="Manual">Manual</option>
                  </select>
                </div>
                <div class="col-md-4">
                  <label class="form-label small fw-medium">Seating Capacity</label>
                  <input type="number" class="form-control" formControlName="seating_capacity">
                </div>
                <div class="col-md-3">
                  <label class="form-label small fw-medium">Daily Rate (PKR) *</label>
                  <input type="number" class="form-control" formControlName="daily_rate">
                </div>
                <div class="col-md-3">
                  <label class="form-label small fw-medium">Weekly Rate (PKR)</label>
                  <input type="number" class="form-control" formControlName="weekly_rate">
                </div>
                <div class="col-md-3">
                  <label class="form-label small fw-medium">Monthly Rate (PKR)</label>
                  <input type="number" class="form-control" formControlName="monthly_rate">
                </div>
                <div class="col-md-3">
                  <label class="form-label small fw-medium">Security Deposit (PKR)</label>
                  <input type="number" class="form-control" formControlName="security_deposit">
                </div>
                <div class="col-md-4">
                  <label class="form-label small fw-medium">Mileage (km)</label>
                  <input type="number" class="form-control" formControlName="mileage">
                </div>
                <div class="col-md-4">
                  <label class="form-label small fw-medium">Insurance Expiry</label>
                  <input type="date" class="form-control" formControlName="insurance_expiry">
                </div>
                <div class="col-md-4">
                  <label class="form-label small fw-medium">Registration Expiry</label>
                  <input type="date" class="form-control" formControlName="registration_expiry">
                </div>
                <div class="col-md-6">
                  <label class="form-label small fw-medium">Vehicle Image</label>
                  <input type="file" class="form-control" accept="image/*" (change)="onFileSelected($event)">
                </div>
                <div class="col-md-6">
                  <label class="form-label small fw-medium">Notes</label>
                  <input class="form-control" formControlName="notes" placeholder="Optional notes">
                </div>
              </div>
            </div>
            <div class="modal-panel-footer">
              <button type="button" class="btn btn-light" (click)="modalOpen.set(false)">Cancel</button>
              <button type="submit" class="btn btn-primary" [disabled]="form.invalid || saving()">
                {{ saving() ? 'Saving...' : 'Save Vehicle' }}
              </button>
            </div>
          </form>
        </div>
      </div>
    }

    <app-confirm-dialog
      [open]="!!confirmDelete"
      title="Delete Vehicle"
      [message]="'Delete ' + (confirmDelete?.brand || '') + ' ' + (confirmDelete?.model || '') + ' (' + (confirmDelete?.registration_number || '') + ')?'"
      confirmLabel="Delete"
      (confirmed)="doDelete()"
      (cancelled)="confirmDelete = null">
    </app-confirm-dialog>
  `,
})
export class VehiclesComponent implements OnInit {
  private api = inject(ApiService);
  private fb = inject(FormBuilder);
  private toast = inject(ToastService);
  auth = inject(AuthService);

  vehicles = signal<Vehicle[]>([]);
  brands = signal<string[]>([]);
  types = signal<string[]>([]);
  loading = signal(false);
  saving = signal(false);
  modalOpen = signal(false);
  editingId = signal<number | null>(null);
  page = signal(1);
  totalPages = signal(1);
  confirmDelete: Vehicle | null = null;
  selectedFile: File | null = null;

  search = '';
  brandFilter = '';
  typeFilter = '';
  statusFilter = '';
  statuses = ['Available', 'Reserved', 'Rented', 'Maintenance', 'Inactive'];
  badge = statusBadgeClass;

  form = this.fb.group({
    registration_number: ['', Validators.required],
    brand: ['', Validators.required],
    model: ['', Validators.required],
    manufacturing_year: [new Date().getFullYear(), Validators.required],
    color: ['White', Validators.required],
    vehicle_type: ['Sedan', Validators.required],
    fuel_type: ['Petrol', Validators.required],
    transmission: ['Automatic', Validators.required],
    seating_capacity: [5],
    daily_rate: [5000, [Validators.required, Validators.min(0)]],
    weekly_rate: [30000],
    monthly_rate: [120000],
    security_deposit: [25000],
    mileage: [0],
    insurance_expiry: [''],
    registration_expiry: [''],
    status: ['Available'],
    notes: [''],
  });

  ngOnInit(): void {
    this.load(1);
  }

  load(p: number): void {
    this.loading.set(true);
    this.page.set(p);
    this.api
      .get<ApiListResponse<Vehicle>>('/vehicles', {
        search: this.search,
        brand: this.brandFilter,
        vehicle_type: this.typeFilter,
        status: this.statusFilter,
        page: p,
        limit: 15,
      })
      .subscribe({
        next: (res) => {
          this.vehicles.set(res.data);
          this.totalPages.set(res.meta?.totalPages || 1);
          if (res.filters) {
            this.brands.set(res.filters.brands);
            this.types.set(res.filters.types);
          }
          this.loading.set(false);
        },
        error: (err) => {
          this.toast.error(err?.error?.message || 'Failed to load vehicles');
          this.loading.set(false);
        },
      });
  }

  resetFilters(): void {
    this.search = '';
    this.brandFilter = '';
    this.typeFilter = '';
    this.statusFilter = '';
    this.load(1);
  }

  openAdd(): void {
    this.editingId.set(null);
    this.selectedFile = null;
    this.form.reset({
      registration_number: '', brand: '', model: '', manufacturing_year: new Date().getFullYear(),
      color: 'White', vehicle_type: 'Sedan', fuel_type: 'Petrol', transmission: 'Automatic',
      seating_capacity: 5, daily_rate: 5000, weekly_rate: 30000, monthly_rate: 120000,
      security_deposit: 25000, mileage: 0, insurance_expiry: '', registration_expiry: '',
      status: 'Available', notes: '',
    });
    this.modalOpen.set(true);
  }

  openEdit(v: Vehicle): void {
    this.editingId.set(v.id);
    this.selectedFile = null;
    this.form.patchValue({
      registration_number: v.registration_number, brand: v.brand, model: v.model,
      manufacturing_year: v.manufacturing_year, color: v.color, vehicle_type: v.vehicle_type,
      fuel_type: v.fuel_type, transmission: v.transmission, seating_capacity: v.seating_capacity,
      daily_rate: v.daily_rate, weekly_rate: v.weekly_rate, monthly_rate: v.monthly_rate,
      security_deposit: v.security_deposit, mileage: v.mileage,
      insurance_expiry: v.insurance_expiry || '', registration_expiry: v.registration_expiry || '',
      status: v.status, notes: v.notes || '',
    });
    this.modalOpen.set(true);
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.selectedFile = input.files && input.files.length ? input.files[0] : null;
  }

  save(): void {
    if (this.form.invalid) return;
    this.saving.set(true);
    const fd = new FormData();
    Object.entries(this.form.value).forEach(([k, val]) => {
      if (val !== null && val !== undefined) fd.append(k, String(val));
    });
    if (this.selectedFile) {
      fd.append('image', this.selectedFile);
    }

    const req$ = this.editingId()
      ? this.api.put(`/vehicles/${this.editingId()}`, fd)
      : this.api.post('/vehicles', fd);

    req$.subscribe({
      next: () => {
        this.toast.success(this.editingId() ? 'Vehicle updated' : 'Vehicle added');
        this.modalOpen.set(false);
        this.saving.set(false);
        this.load(this.page());
      },
      error: (err) => {
        this.toast.error(err?.error?.message || 'Failed to save vehicle');
        this.saving.set(false);
      },
    });
  }

  doDelete(): void {
    if (!this.confirmDelete) return;
    const id = this.confirmDelete.id;
    this.api.delete(`/vehicles/${id}`).subscribe({
      next: () => {
        this.toast.success('Vehicle deleted');
        this.confirmDelete = null;
        this.load(this.page());
      },
      error: (err) => {
        this.toast.error(err?.error?.message || 'Cannot delete vehicle');
        this.confirmDelete = null;
      },
    });
  }
}

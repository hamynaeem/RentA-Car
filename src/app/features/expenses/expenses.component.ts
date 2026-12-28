import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { AuthService } from '../../core/services/auth.service';
import { ApiListResponse, Expense, ExpenseCategory, Vehicle } from '../../core/models/models';
import { CurrencyPkrPipe } from '../../shared/pipes/currency-pkr.pipe';
import { ConfirmDialogComponent } from '../../shared/components/confirm-dialog.component';

@Component({
  selector: 'app-expenses',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, CurrencyPkrPipe, ConfirmDialogComponent],
  template: `
    <div class="page-header">
      <div>
        <h1 class="page-title">Expenses Management</h1>
        <p class="page-subtitle">Track maintenance, fuel, insurance, salaries, and office expenses</p>
      </div>
      <button class="btn btn-primary" (click)="openAdd()"><i class="bi bi-plus-lg me-1"></i> Add Expense</button>
    </div>

    <div class="card-surface p-3 mb-3">
      <div class="row g-2 align-items-end">
        <div class="col-md-3">
          <label class="form-label small fw-medium mb-1">Category</label>
          <select class="form-select" [(ngModel)]="categoryFilter" (change)="load()">
            <option value="">All Categories</option>
            @for (c of categories(); track c.id) { <option [value]="c.id">{{ c.name }}</option> }
          </select>
        </div>
        <div class="col-md-2">
          <label class="form-label small fw-medium mb-1">From</label>
          <input type="date" class="form-control" [(ngModel)]="fromDate" (change)="load()">
        </div>
        <div class="col-md-2">
          <label class="form-label small fw-medium mb-1">To</label>
          <input type="date" class="form-control" [(ngModel)]="toDate" (change)="load()">
        </div>
        <div class="col-md-5 text-md-end">
          <div class="small text-secondary">Total Filtered Expenses</div>
          <div class="fs-5 fw-bold text-danger">{{ totalAmount() | pkr }}</div>
        </div>
      </div>
    </div>

    <div class="card-surface overflow-hidden">
      <div class="table-responsive">
        <table class="table table-hover mb-0">
          <thead>
            <tr>
              <th>Date</th>
              <th>Category</th>
              <th>Vehicle</th>
              <th>Vendor</th>
              <th>Description</th>
              <th class="text-end">Amount</th>
              <th class="text-end">Actions</th>
            </tr>
          </thead>
          <tbody>
            @for (e of expenses(); track e.id) {
              <tr>
                <td>{{ e.expense_date }}</td>
                <td><span class="badge badge-soft-warning">{{ e.category_name }}</span></td>
                <td>{{ e.vehicle_name ? e.vehicle_name + ' (' + e.registration_number + ')' : 'General' }}</td>
                <td>{{ e.vendor || '—' }}</td>
                <td class="small">{{ e.description || '—' }}</td>
                <td class="text-end fw-semibold text-danger">{{ e.amount | pkr }}</td>
                <td class="text-end text-nowrap">
                  <button class="btn btn-sm btn-outline-primary me-1" (click)="openEdit(e)"><i class="bi bi-pencil"></i></button>
                  @if (auth.isAdmin()) {
                    <button class="btn btn-sm btn-outline-danger" (click)="confirmDelete = e"><i class="bi bi-trash"></i></button>
                  }
                </td>
              </tr>
            } @empty {
              <tr><td colspan="7" class="text-center text-secondary py-5">No expenses recorded yet.</td></tr>
            }
          </tbody>
        </table>
      </div>
    </div>

    @if (modalOpen()) {
      <div class="modal-backdrop-custom">
        <div class="modal-panel">
          <div class="modal-panel-header">
            <h5 class="m-0 fw-bold">{{ editingId() ? 'Edit Expense' : 'Add Expense' }}</h5>
            <button class="btn-close" (click)="modalOpen.set(false)"></button>
          </div>
          <form [formGroup]="form" (ngSubmit)="save()">
            <div class="modal-panel-body">
              <div class="row g-3">
                <div class="col-md-6">
                  <label class="form-label small fw-medium">Category *</label>
                  <select class="form-select" formControlName="category_id">
                    <option value="">Select category...</option>
                    @for (c of categories(); track c.id) { <option [value]="c.id">{{ c.name }}</option> }
                  </select>
                </div>
                <div class="col-md-6">
                  <label class="form-label small fw-medium">Vehicle (Optional)</label>
                  <select class="form-select" formControlName="vehicle_id">
                    <option value="">General / Office</option>
                    @for (v of vehicles(); track v.id) { <option [value]="v.id">{{ v.brand }} {{ v.model }} ({{ v.registration_number }})</option> }
                  </select>
                </div>
                <div class="col-md-4">
                  <label class="form-label small fw-medium">Date *</label>
                  <input type="date" class="form-control" formControlName="expense_date">
                </div>
                <div class="col-md-4">
                  <label class="form-label small fw-medium">Amount (PKR) *</label>
                  <input type="number" class="form-control" formControlName="amount">
                </div>
                <div class="col-md-4">
                  <label class="form-label small fw-medium">Vendor</label>
                  <input class="form-control" formControlName="vendor">
                </div>
                <div class="col-12">
                  <label class="form-label small fw-medium">Description</label>
                  <textarea class="form-control" rows="2" formControlName="description"></textarea>
                </div>
              </div>
            </div>
            <div class="modal-panel-footer">
              <button type="button" class="btn btn-light" (click)="modalOpen.set(false)">Cancel</button>
              <button type="submit" class="btn btn-primary" [disabled]="form.invalid">Save Expense</button>
            </div>
          </form>
        </div>
      </div>
    }

    <app-confirm-dialog
      [open]="!!confirmDelete"
      title="Delete Expense"
      message="Are you sure you want to delete this expense record?"
      confirmLabel="Delete"
      (confirmed)="doDelete()"
      (cancelled)="confirmDelete = null">
    </app-confirm-dialog>
  `,
})
export class ExpensesComponent implements OnInit {
  private api = inject(ApiService);
  private fb = inject(FormBuilder);
  private toast = inject(ToastService);
  auth = inject(AuthService);

  expenses = signal<Expense[]>([]);
  categories = signal<ExpenseCategory[]>([]);
  vehicles = signal<Vehicle[]>([]);
  totalAmount = signal(0);
  modalOpen = signal(false);
  editingId = signal<number | null>(null);
  confirmDelete: Expense | null = null;

  categoryFilter = '';
  fromDate = '';
  toDate = '';

  form = this.fb.group({
    category_id: ['', Validators.required],
    vehicle_id: [''],
    expense_date: [new Date().toISOString().slice(0, 10), Validators.required],
    amount: [0, [Validators.required, Validators.min(1)]],
    vendor: [''],
    description: [''],
  });

  ngOnInit(): void {
    this.api.get<{ data: ExpenseCategory[] }>('/expense-categories').subscribe((r) => this.categories.set(r.data));
    this.api.get<ApiListResponse<Vehicle>>('/vehicles', { limit: 200 }).subscribe((r) => this.vehicles.set(r.data));
    this.load();
  }

  load(): void {
    this.api
      .get<ApiListResponse<Expense>>('/expenses', {
        category_id: this.categoryFilter,
        from: this.fromDate,
        to: this.toDate,
        limit: 100,
      })
      .subscribe((r) => {
        this.expenses.set(r.data);
        this.totalAmount.set(r.total_amount || 0);
      });
  }

  openAdd(): void {
    this.editingId.set(null);
    this.form.reset({
      category_id: '', vehicle_id: '', expense_date: new Date().toISOString().slice(0, 10),
      amount: 0, vendor: '', description: '',
    });
    this.modalOpen.set(true);
  }

  openEdit(e: Expense): void {
    this.editingId.set(e.id);
    this.form.patchValue({
      category_id: String(e.category_id), vehicle_id: e.vehicle_id ? String(e.vehicle_id) : '',
      expense_date: e.expense_date, amount: e.amount, vendor: e.vendor || '', description: e.description || '',
    });
    this.modalOpen.set(true);
  }

  save(): void {
    if (this.form.invalid) return;
    const req$ = this.editingId()
      ? this.api.put(`/expenses/${this.editingId()}`, this.form.value)
      : this.api.post('/expenses', this.form.value);

    req$.subscribe({
      next: () => {
        this.toast.success('Expense saved');
        this.modalOpen.set(false);
        this.load();
      },
      error: (err) => this.toast.error(err?.error?.message || 'Failed to save expense'),
    });
  }

  doDelete(): void {
    if (!this.confirmDelete) return;
    this.api.delete(`/expenses/${this.confirmDelete.id}`).subscribe({
      next: () => {
        this.toast.success('Expense deleted');
        this.confirmDelete = null;
        this.load();
      },
      error: (err) => this.toast.error(err?.error?.message || 'Delete failed'),
    });
  }
}

import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { ActivityLog, CompanySettings, Role, User } from '../../core/models/models';
import { triggerBlobDownload } from '../../shared/utils/status-badge';

@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule],
  template: `
    <div class="page-header">
      <div>
        <h1 class="page-title">Settings & Administration</h1>
        <p class="page-subtitle">Company profile, invoicing, users, security, activity logs, and SQLite backup/restore</p>
      </div>
    </div>

    <ul class="nav nav-pills mb-3 gap-1">
      <li class="nav-item"><button class="nav-link" [class.active]="tab() === 'company'" (click)="tab.set('company')">Company</button></li>
      <li class="nav-item"><button class="nav-link" [class.active]="tab() === 'password'" (click)="tab.set('password')">Password</button></li>
      @if (auth.isAdmin()) {
        <li class="nav-item"><button class="nav-link" [class.active]="tab() === 'users'" (click)="tab.set('users'); loadAdmin()">Users</button></li>
        <li class="nav-item"><button class="nav-link" [class.active]="tab() === 'backup'" (click)="tab.set('backup')">Backup & Restore</button></li>
        <li class="nav-item"><button class="nav-link" [class.active]="tab() === 'logs'" (click)="tab.set('logs'); loadLogs()">Activity Logs</button></li>
      }
    </ul>

    @if (tab() === 'company') {
      <div class="card-surface p-4">
        <form [formGroup]="companyForm" (ngSubmit)="saveCompany()">
          <div class="row g-3">
            <div class="col-md-6">
              <label class="form-label small fw-medium">Company Name</label>
              <input class="form-control" formControlName="company_name">
            </div>
            <div class="col-md-3">
              <label class="form-label small fw-medium">Currency</label>
              <input class="form-control" formControlName="currency">
            </div>
            <div class="col-md-3">
              <label class="form-label small fw-medium">Date Format</label>
              <input class="form-control" formControlName="date_format">
            </div>
            <div class="col-md-6">
              <label class="form-label small fw-medium">Phone</label>
              <input class="form-control" formControlName="phone">
            </div>
            <div class="col-md-6">
              <label class="form-label small fw-medium">Email</label>
              <input class="form-control" formControlName="email">
            </div>
            <div class="col-12">
              <label class="form-label small fw-medium">Business Address</label>
              <input class="form-control" formControlName="address">
            </div>
            <div class="col-md-3">
              <label class="form-label small fw-medium">Invoice Prefix</label>
              <input class="form-control" formControlName="invoice_prefix">
            </div>
            <div class="col-md-3">
              <label class="form-label small fw-medium">Booking Prefix</label>
              <input class="form-control" formControlName="booking_prefix">
            </div>
            <div class="col-md-3">
              <label class="form-label small fw-medium">Late Fee / Hour (PKR)</label>
              <input type="number" class="form-control" formControlName="late_fee_per_hour">
            </div>
            <div class="col-md-3">
              <label class="form-label small fw-medium">Default Deposit (PKR)</label>
              <input type="number" class="form-control" formControlName="default_security_deposit">
            </div>
            <div class="col-12">
              <label class="form-label small fw-medium">Invoice Footer</label>
              <input class="form-control" formControlName="invoice_footer">
            </div>
            @if (auth.isAdmin()) {
              <div class="col-md-6">
                <label class="form-label small fw-medium">Company Logo</label>
                <input type="file" class="form-control" accept="image/*" (change)="uploadLogo($event)">
              </div>
              <div class="col-12 text-end">
                <button type="submit" class="btn btn-primary">Save Settings</button>
              </div>
            }
          </div>
        </form>
      </div>
    }

    @if (tab() === 'password') {
      <div class="card-surface p-4" style="max-width: 480px;">
        <h6 class="fw-bold mb-3">Change Your Password</h6>
        <form [formGroup]="passwordForm" (ngSubmit)="changePassword()">
          <div class="mb-3">
            <label class="form-label small fw-medium">Current Password</label>
            <input type="password" class="form-control" formControlName="currentPassword">
          </div>
          <div class="mb-3">
            <label class="form-label small fw-medium">New Password</label>
            <input type="password" class="form-control" formControlName="newPassword">
          </div>
          <button type="submit" class="btn btn-primary" [disabled]="passwordForm.invalid">Update Password</button>
        </form>
      </div>
    }

    @if (tab() === 'users' && auth.isAdmin()) {
      <div class="row g-3">
        <div class="col-lg-4">
          <div class="card-surface p-3">
            <h6 class="fw-bold mb-3">Add User</h6>
            <form [formGroup]="userForm" (ngSubmit)="createUser()">
              <div class="mb-2">
                <label class="form-label small fw-medium">Full Name *</label>
                <input class="form-control form-control-sm" formControlName="full_name">
              </div>
              <div class="mb-2">
                <label class="form-label small fw-medium">Email *</label>
                <input type="email" class="form-control form-control-sm" formControlName="email">
              </div>
              <div class="mb-2">
                <label class="form-label small fw-medium">Phone</label>
                <input class="form-control form-control-sm" formControlName="phone">
              </div>
              <div class="mb-2">
                <label class="form-label small fw-medium">Password *</label>
                <input type="password" class="form-control form-control-sm" formControlName="password">
              </div>
              <div class="mb-3">
                <label class="form-label small fw-medium">Role *</label>
                <select class="form-select form-select-sm" formControlName="role_id">
                  @for (r of roles(); track r.id) { <option [value]="r.id">{{ r.name }}</option> }
                </select>
              </div>
              <button type="submit" class="btn btn-primary btn-sm w-100" [disabled]="userForm.invalid">Create User</button>
            </form>
          </div>
        </div>
        <div class="col-lg-8">
          <div class="card-surface overflow-hidden">
            <table class="table table-hover mb-0">
              <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th class="text-end">Action</th></tr></thead>
              <tbody>
                @for (u of users(); track u.id) {
                  <tr>
                    <td class="fw-semibold">{{ u.full_name }}</td>
                    <td>{{ u.email }}</td>
                    <td><span class="badge badge-soft-primary text-capitalize">{{ u.role_name }}</span></td>
                    <td><span class="badge" [ngClass]="u.is_active ? 'badge-soft-success' : 'badge-soft-danger'">{{ u.is_active ? 'Active' : 'Inactive' }}</span></td>
                    <td class="text-end">
                      @if (u.id !== auth.currentUser()?.id) {
                        <button class="btn btn-sm btn-outline-danger" (click)="deleteUser(u)"><i class="bi bi-trash"></i></button>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      </div>
    }

    @if (tab() === 'backup' && auth.isAdmin()) {
      <div class="row g-3">
        <div class="col-md-6">
          <div class="card-surface p-4 h-100">
            <h6 class="fw-bold mb-2">Download SQLite Backup</h6>
            <p class="small text-secondary">Creates a consistent online snapshot of the live SQLite database and downloads it as <code>rentacar-backup.db</code>.</p>
            <button class="btn btn-primary" (click)="downloadBackup()"><i class="bi bi-download me-1"></i> Download Backup</button>
          </div>
        </div>
        <div class="col-md-6">
          <div class="card-surface p-4 h-100">
            <h6 class="fw-bold mb-2">Restore from Backup</h6>
            <p class="small text-secondary">Upload a previously saved <code>.db</code> file to replace the active database.</p>
            <input type="file" class="form-control mb-2" accept=".db,.sqlite" (change)="onBackupFile($event)">
            <button class="btn btn-danger" [disabled]="!backupFile" (click)="restoreBackup()"><i class="bi bi-upload me-1"></i> Restore Database</button>
          </div>
        </div>
      </div>
    }

    @if (tab() === 'logs' && auth.isAdmin()) {
      <div class="card-surface overflow-hidden">
        <div class="table-responsive">
          <table class="table table-sm table-hover mb-0">
            <thead><tr><th>Time</th><th>User</th><th>Action</th><th>Entity</th><th>Details</th></tr></thead>
            <tbody>
              @for (l of logs(); track l.id) {
                <tr>
                  <td class="small text-nowrap">{{ l.created_at }}</td>
                  <td>{{ l.user_name }}</td>
                  <td><span class="badge badge-soft-secondary">{{ l.action }}</span></td>
                  <td>{{ l.entity_type }}</td>
                  <td class="small">{{ l.details }}</td>
                </tr>
              } @empty { <tr><td colspan="5" class="text-center text-secondary py-4">No activity logs yet.</td></tr> }
            </tbody>
          </table>
        </div>
      </div>
    }
  `,
})
export class SettingsComponent implements OnInit {
  private api = inject(ApiService);
  private fb = inject(FormBuilder);
  private toast = inject(ToastService);
  auth = inject(AuthService);

  tab = signal<'company' | 'password' | 'users' | 'backup' | 'logs'>('company');
  users = signal<User[]>([]);
  roles = signal<Role[]>([]);
  logs = signal<ActivityLog[]>([]);
  backupFile: File | null = null;

  companyForm = this.fb.group({
    company_name: [''], currency: ['PKR'], date_format: ['YYYY-MM-DD'],
    phone: [''], email: [''], address: [''], invoice_prefix: ['INV'],
    booking_prefix: ['BK'], late_fee_per_hour: [500], default_security_deposit: [25000],
    invoice_footer: [''],
  });

  passwordForm = this.fb.group({
    currentPassword: ['', Validators.required],
    newPassword: ['', [Validators.required, Validators.minLength(6)]],
  });

  userForm = this.fb.group({
    full_name: ['', Validators.required],
    email: ['', [Validators.required, Validators.email]],
    phone: [''],
    password: ['', [Validators.required, Validators.minLength(6)]],
    role_id: [2, Validators.required],
  });

  ngOnInit(): void {
    this.api.get<{ data: CompanySettings }>('/settings').subscribe((r) => {
      if (r.data) this.companyForm.patchValue(r.data);
    });
  }

  saveCompany(): void {
    this.api.put('/settings', this.companyForm.value).subscribe({
      next: () => this.toast.success('Company settings saved'),
      error: (err) => this.toast.error(err?.error?.message || 'Save failed'),
    });
  }

  uploadLogo(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (!input.files?.length) return;
    const fd = new FormData();
    fd.append('logo', input.files[0]);
    this.api.post('/settings/logo', fd).subscribe({
      next: () => this.toast.success('Logo uploaded'),
      error: (err) => this.toast.error(err?.error?.message || 'Logo upload failed'),
    });
  }

  changePassword(): void {
    if (this.passwordForm.invalid) return;
    this.api.post('/auth/change-password', this.passwordForm.value).subscribe({
      next: () => {
        this.toast.success('Password updated');
        this.passwordForm.reset();
      },
      error: (err) => this.toast.error(err?.error?.message || 'Failed to update password'),
    });
  }

  loadAdmin(): void {
    this.api.get<{ data: Role[] }>('/roles').subscribe((r) => this.roles.set(r.data));
    this.api.get<{ data: User[] }>('/users').subscribe((r) => this.users.set(r.data));
  }

  createUser(): void {
    if (this.userForm.invalid) return;
    this.api.post('/users', this.userForm.value).subscribe({
      next: () => {
        this.toast.success('User created');
        this.userForm.reset({ role_id: 2 });
        this.loadAdmin();
      },
      error: (err) => this.toast.error(err?.error?.message || 'Create failed'),
    });
  }

  deleteUser(u: User): void {
    this.api.delete(`/users/${u.id}`).subscribe({
      next: () => { this.toast.success('User deleted'); this.loadAdmin(); },
      error: (err) => this.toast.error(err?.error?.message || 'Delete failed'),
    });
  }

  downloadBackup(): void {
    this.api.download('/settings/backup').subscribe({
      next: (blob) => triggerBlobDownload(blob, 'rentacar-backup.db'),
      error: () => this.toast.error('Backup download failed'),
    });
  }

  onBackupFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.backupFile = input.files?.length ? input.files[0] : null;
  }

  restoreBackup(): void {
    if (!this.backupFile) return;
    const fd = new FormData();
    fd.append('backup', this.backupFile);
    this.api.post('/settings/restore', fd).subscribe({
      next: () => {
        this.toast.success('Database restored successfully');
        this.backupFile = null;
      },
      error: (err) => this.toast.error(err?.error?.message || 'Restore failed'),
    });
  }

  loadLogs(): void {
    this.api.get<{ data: ActivityLog[] }>('/activity-logs', { limit: 100 }).subscribe((r) => this.logs.set(r.data));
  }
}

import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  template: `
    <div class="login-page">
      <div class="login-card shadow-lg">
        <div class="text-center mb-4">
          <div class="login-logo mx-auto mb-3"><i class="bi bi-car-front-fill"></i></div>
          <h4 class="fw-bold mb-1">Apex Rent a Car</h4>
          <p class="text-secondary small mb-0">Sign in to manage fleet, bookings, billing & analytics</p>
        </div>

        <form [formGroup]="form" (ngSubmit)="submit()">
          <div class="mb-3">
            <label class="form-label fw-medium small">Email Address</label>
            <div class="input-group">
              <span class="input-group-text"><i class="bi bi-envelope"></i></span>
              <input type="email" class="form-control" formControlName="email" placeholder="admin@rentacar.pk">
            </div>
          </div>
          <div class="mb-3">
            <label class="form-label fw-medium small">Password</label>
            <div class="input-group">
              <span class="input-group-text"><i class="bi bi-lock"></i></span>
              <input [type]="showPass() ? 'text' : 'password'" class="form-control" formControlName="password" placeholder="Enter password">
              <button type="button" class="btn btn-outline-secondary" (click)="showPass.set(!showPass())">
                <i class="bi" [ngClass]="showPass() ? 'bi-eye-slash' : 'bi-eye'"></i>
              </button>
            </div>
          </div>

          @if (error()) {
            <div class="alert alert-danger py-2 small">{{ error() }}</div>
          }

          <button type="submit" class="btn btn-primary w-100 py-2 fw-semibold" [disabled]="form.invalid || loading()">
            @if (loading()) {
              <span class="spinner-border spinner-border-sm me-2"></span>Signing in...
            } @else {
              Sign In
            }
          </button>
        </form>

        <div class="mt-4 pt-3 border-top text-center small text-secondary">
          Default Admin: <code>admin&#64;rentacar.pk</code> / <code>Admin&#64;123</code>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .login-page {
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 1.5rem;
      background: linear-gradient(135deg, #0f172a 0%, #1e3a8a 55%, #1d4ed8 100%);
    }
    .login-card {
      width: 100%;
      max-width: 420px;
      background: var(--rc-surface);
      border-radius: 1rem;
      padding: 2.25rem;
      border: 1px solid rgba(255,255,255,0.1);
    }
    .login-logo {
      width: 58px;
      height: 58px;
      border-radius: 14px;
      background: #1d4ed8;
      color: #fff;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 1.7rem;
      box-shadow: 0 10px 25px rgba(29,78,216,0.35);
    }
  `],
})
export class LoginComponent {
  private fb = inject(FormBuilder);
  private auth = inject(AuthService);
  private router = inject(Router);
  private toast = inject(ToastService);

  loading = signal(false);
  showPass = signal(false);
  error = signal('');

  form = this.fb.group({
    email: ['admin@rentacar.pk', [Validators.required, Validators.email]],
    password: ['Admin@123', [Validators.required]],
  });

  submit(): void {
    if (this.form.invalid) return;
    this.loading.set(true);
    this.error.set('');
    const { email, password } = this.form.value;
    this.auth.login(email!, password!).subscribe({
      next: () => {
        this.toast.success('Welcome back!');
        this.router.navigate(['/dashboard']);
      },
      error: (err) => {
        this.error.set(err?.error?.message || 'Unable to sign in');
        this.loading.set(false);
      },
    });
  }
}

import { Component, EventEmitter, Output, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { ThemeService } from '../../core/services/theme.service';

@Component({
  selector: 'app-navbar',
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <header class="rc-navbar no-print">
      <div class="d-flex align-items-center gap-2">
        <button type="button" class="btn btn-icon d-lg-none" (click)="toggleMobile.emit()">
          <i class="bi bi-list fs-4"></i>
        </button>
        <div class="d-none d-sm-flex align-items-center gap-2 text-secondary small">
          <i class="bi bi-shield-check text-primary"></i>
          <span>Rent a Car Operations Console</span>
        </div>
      </div>

      <div class="d-flex align-items-center gap-2">
        <a routerLink="/bookings" class="btn btn-sm btn-primary d-none d-md-inline-flex align-items-center gap-1">
          <i class="bi bi-plus-lg"></i> New Booking
        </a>

        <button type="button" class="btn btn-icon" (click)="theme.toggle()" [title]="theme.theme() === 'light' ? 'Dark Mode' : 'Light Mode'">
          <i class="bi" [ngClass]="theme.theme() === 'light' ? 'bi-moon-stars' : 'bi-sun-fill text-warning'"></i>
        </button>

        <div class="dropdown">
          <button class="btn user-pill dropdown-toggle d-flex align-items-center gap-2" type="button" data-bs-toggle="dropdown">
            <span class="avatar-circle">{{ (auth.currentUser()?.full_name || 'A').charAt(0).toUpperCase() }}</span>
            <span class="d-none d-md-inline text-start lh-sm">
              <span class="d-block fw-semibold small">{{ auth.currentUser()?.full_name }}</span>
              <span class="d-block text-secondary" style="font-size: 0.72rem; text-transform: capitalize;">{{ auth.currentUser()?.role_name }}</span>
            </span>
          </button>
          <ul class="dropdown-menu dropdown-menu-end shadow-sm">
            <li><a class="dropdown-item" routerLink="/settings"><i class="bi bi-gear me-2"></i>Settings</a></li>
            <li><hr class="dropdown-divider"></li>
            <li><button class="dropdown-item text-danger" (click)="auth.logout()"><i class="bi bi-box-arrow-right me-2"></i>Logout</button></li>
          </ul>
        </div>
      </div>
    </header>
  `,
  styles: [`
    .rc-navbar {
      height: 64px;
      background-color: var(--rc-surface);
      border-bottom: 1px solid var(--rc-border);
      padding: 0 1.25rem;
      display: flex;
      align-items: center;
      justify-content: space-between;
      position: sticky;
      top: 0;
      z-index: 1020;
    }
    .btn-icon {
      width: 38px;
      height: 38px;
      padding: 0;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border-radius: 0.5rem;
      color: var(--rc-text);
      border: 1px solid var(--rc-border);
      background: transparent;
    }
    .btn-icon:hover { background: var(--rc-bg); }
    .user-pill {
      border: 1px solid var(--rc-border);
      border-radius: 2rem;
      padding: 0.25rem 0.75rem 0.25rem 0.35rem;
      color: var(--rc-text);
      background: transparent;
    }
    .avatar-circle {
      width: 30px;
      height: 30px;
      border-radius: 50%;
      background: #1d4ed8;
      color: #fff;
      font-weight: 700;
      font-size: 0.85rem;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }
  `],
})
export class NavbarComponent {
  auth = inject(AuthService);
  theme = inject(ThemeService);
  @Output() toggleMobile = new EventEmitter<void>();
}

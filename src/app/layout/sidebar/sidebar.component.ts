import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink, RouterLinkActive } from '@angular/router';

interface NavItem {
  label: string;
  icon: string;
  route: string;
}

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [CommonModule, RouterLink, RouterLinkActive],
  template: `
    <aside class="rc-sidebar no-print" [class.collapsed]="collapsed" [class.mobile-open]="mobileOpen">
      <div class="sidebar-brand">
        <div class="brand-logo"><i class="bi bi-car-front-fill"></i></div>
        @if (!collapsed) {
          <div class="brand-text">
            <div class="fw-bold text-white lh-sm">Apex Rent a Car</div>
            <small class="text-slate-400">Management Suite</small>
          </div>
        }
      </div>

      <nav class="sidebar-nav">
        @for (item of navItems; track item.route) {
          <a [routerLink]="item.route"
             routerLinkActive="active"
             (click)="navigateMobile.emit()"
             class="nav-item-link"
             [title]="collapsed ? item.label : ''">
            <i class="bi" [ngClass]="item.icon"></i>
            @if (!collapsed) {
              <span>{{ item.label }}</span>
            }
          </a>
        }
      </nav>

      <div class="sidebar-footer">
        <button type="button" class="collapse-btn d-none d-lg-flex" (click)="toggleCollapse.emit()">
          <i class="bi" [ngClass]="collapsed ? 'bi-chevron-right' : 'bi-chevron-left'"></i>
          @if (!collapsed) { <span>Collapse</span> }
        </button>
      </div>
    </aside>
  `,
  styles: [`
    .rc-sidebar {
      position: fixed;
      top: 0;
      left: 0;
      bottom: 0;
      width: var(--rc-sidebar-width);
      background: #0f172a;
      color: #cbd5e1;
      display: flex;
      flex-direction: column;
      z-index: 1040;
      transition: width 0.2s ease, transform 0.2s ease;
      border-right: 1px solid rgba(255,255,255,0.06);
    }
    .rc-sidebar.collapsed {
      width: var(--rc-sidebar-collapsed-width);
    }
    .sidebar-brand {
      height: 64px;
      padding: 0 1rem;
      display: flex;
      align-items: center;
      gap: 0.75rem;
      border-bottom: 1px solid rgba(255,255,255,0.08);
    }
    .brand-logo {
      width: 40px;
      height: 40px;
      border-radius: 10px;
      background: #1d4ed8;
      color: #fff;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 1.25rem;
      flex-shrink: 0;
    }
    .text-slate-400 { color: #94a3b8; font-size: 0.72rem; }
    .sidebar-nav {
      flex: 1;
      padding: 0.75rem 0.65rem;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 0.2rem;
    }
    .nav-item-link {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      padding: 0.62rem 0.85rem;
      border-radius: 0.55rem;
      color: #cbd5e1;
      text-decoration: none;
      font-weight: 500;
      font-size: 0.9rem;
      transition: background 0.15s ease, color 0.15s ease;
      white-space: nowrap;
    }
    .rc-sidebar.collapsed .nav-item-link {
      justify-content: center;
      padding: 0.68rem 0;
    }
    .nav-item-link i { font-size: 1.1rem; }
    .nav-item-link:hover {
      background: rgba(255,255,255,0.08);
      color: #fff;
    }
    .nav-item-link.active {
      background: #1d4ed8;
      color: #fff;
      box-shadow: 0 4px 12px rgba(29,78,216,0.35);
    }
    .sidebar-footer {
      padding: 0.75rem;
      border-top: 1px solid rgba(255,255,255,0.08);
    }
    .collapse-btn {
      width: 100%;
      border: 0;
      background: rgba(255,255,255,0.06);
      color: #cbd5e1;
      border-radius: 0.5rem;
      padding: 0.5rem 0.75rem;
      align-items: center;
      justify-content: center;
      gap: 0.5rem;
      font-size: 0.85rem;
    }
    .collapse-btn:hover { background: rgba(255,255,255,0.12); color: #fff; }
    @media (max-width: 991.98px) {
      .rc-sidebar { transform: translateX(-100%); width: var(--rc-sidebar-width) !important; }
      .rc-sidebar.mobile-open { transform: translateX(0); }
    }
  `],
})
export class SidebarComponent {
  @Input() collapsed = false;
  @Input() mobileOpen = false;
  @Output() toggleCollapse = new EventEmitter<void>();
  @Output() navigateMobile = new EventEmitter<void>();

  navItems: NavItem[] = [
    { label: 'Dashboard', icon: 'bi-speedometer2', route: '/dashboard' },
    { label: 'Vehicles', icon: 'bi-car-front', route: '/vehicles' },
    { label: 'Customers', icon: 'bi-people', route: '/customers' },
    { label: 'Bookings', icon: 'bi-calendar2-check', route: '/bookings' },
    { label: 'Pickup & Return', icon: 'bi-arrow-left-right', route: '/rentals' },
    { label: 'Invoices', icon: 'bi-receipt', route: '/invoices' },
    { label: 'Payments', icon: 'bi-credit-card', route: '/payments' },
    { label: 'Expenses', icon: 'bi-wallet2', route: '/expenses' },
    { label: 'Reports', icon: 'bi-bar-chart-line', route: '/reports' },
    { label: 'Settings', icon: 'bi-gear', route: '/settings' },
  ];
}

import { Component, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterOutlet } from '@angular/router';
import { SidebarComponent } from './sidebar/sidebar.component';
import { NavbarComponent } from './navbar/navbar.component';

@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [CommonModule, RouterOutlet, SidebarComponent, NavbarComponent],
  template: `
    <div class="layout-wrapper" [class.sidebar-collapsed]="collapsed()">
      <app-sidebar
        [collapsed]="collapsed()"
        [mobileOpen]="mobileOpen()"
        (toggleCollapse)="collapsed.set(!collapsed())"
        (navigateMobile)="mobileOpen.set(false)">
      </app-sidebar>

      @if (mobileOpen()) {
        <div class="sidebar-overlay d-lg-none" (click)="mobileOpen.set(false)"></div>
      }

      <div class="main-content">
        <app-navbar (toggleMobile)="mobileOpen.set(!mobileOpen())"></app-navbar>
        <main class="content-body">
          <router-outlet></router-outlet>
        </main>
      </div>
    </div>
  `,
  styles: [`
    .main-content {
      margin-left: var(--rc-sidebar-width);
      min-height: 100vh;
      display: flex;
      flex-direction: column;
      transition: margin-left 0.2s ease;
    }
    .layout-wrapper.sidebar-collapsed .main-content {
      margin-left: var(--rc-sidebar-collapsed-width);
    }
    .content-body {
      padding: 1.5rem;
      flex: 1;
    }
    .sidebar-overlay {
      position: fixed;
      inset: 0;
      background: rgba(15, 23, 42, 0.5);
      z-index: 1030;
    }
    @media (max-width: 991.98px) {
      .main-content, .layout-wrapper.sidebar-collapsed .main-content {
        margin-left: 0;
      }
      .content-body { padding: 1rem; }
    }
  `],
})
export class ShellComponent {
  collapsed = signal(false);
  mobileOpen = signal(false);
}

import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ToastService } from '../../core/services/toast.service';

@Component({
  selector: 'app-toast-container',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="toast-container position-fixed top-0 end-0 p-3 no-print" style="z-index: 2000;">
      @for (toast of toastService.toasts(); track toast.id) {
        <div class="toast show align-items-center text-white border-0 shadow mb-2"
             [class.bg-success]="toast.type === 'success'"
             [class.bg-danger]="toast.type === 'danger'"
             [class.bg-warning]="toast.type === 'warning'"
             [class.text-dark]="toast.type === 'warning'"
             [class.bg-primary]="toast.type === 'info'"
             role="alert">
          <div class="d-flex">
            <div class="toast-body fw-medium">{{ toast.message }}</div>
            <button type="button" class="btn-close me-2 m-auto"
                    [class.btn-close-white]="toast.type !== 'warning'"
                    (click)="toastService.dismiss(toast.id)"></button>
          </div>
        </div>
      }
    </div>
  `,
})
export class ToastContainerComponent {
  toastService = inject(ToastService);
}

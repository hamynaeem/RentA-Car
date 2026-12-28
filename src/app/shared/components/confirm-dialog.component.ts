import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-confirm-dialog',
  standalone: true,
  imports: [CommonModule],
  template: `
    @if (open) {
      <div class="modal-backdrop-custom">
        <div class="modal-panel modal-sm">
          <div class="modal-panel-header">
            <h6 class="m-0 fw-bold">{{ title }}</h6>
            <button type="button" class="btn-close" (click)="cancelled.emit()"></button>
          </div>
          <div class="modal-panel-body">
            <p class="mb-0 text-secondary">{{ message }}</p>
          </div>
          <div class="modal-panel-footer">
            <button type="button" class="btn btn-light" (click)="cancelled.emit()">Cancel</button>
            <button type="button" class="btn" [ngClass]="danger ? 'btn-danger' : 'btn-primary'" (click)="confirmed.emit()">
              {{ confirmLabel }}
            </button>
          </div>
        </div>
      </div>
    }
  `,
})
export class ConfirmDialogComponent {
  @Input() open = false;
  @Input() title = 'Confirm Action';
  @Input() message = 'Are you sure you want to proceed?';
  @Input() confirmLabel = 'Confirm';
  @Input() danger = true;
  @Output() confirmed = new EventEmitter<void>();
  @Output() cancelled = new EventEmitter<void>();
}

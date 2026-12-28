import { Injectable, signal } from '@angular/core';

const THEME_KEY = 'rc_theme';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  readonly theme = signal<'light' | 'dark'>((localStorage.getItem(THEME_KEY) as 'light' | 'dark') || 'light');

  constructor() {
    this.apply(this.theme());
  }

  toggle(): void {
    const next = this.theme() === 'light' ? 'dark' : 'light';
    this.apply(next);
  }

  private apply(mode: 'light' | 'dark'): void {
    this.theme.set(mode);
    localStorage.setItem(THEME_KEY, mode);
    document.documentElement.setAttribute('data-bs-theme', mode);
  }
}

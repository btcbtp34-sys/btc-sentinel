import { Component, inject } from '@angular/core';
import { LiveService } from '../data/live.service';
import { IconComponent } from './icon.component';

/** Canlı akışı durdurur ve sürdürür */
@Component({
  selector: 'ui-live-toggle',
  standalone: true,
  imports: [IconComponent],
  template: `<button type="button" [class.on]="live.on()" (click)="live.on.set(!live.on())"><i></i>{{ live.on() ? 'Canlı' : 'Duraklatıldı' }}<span class="a"><ui-icon [name]="live.on() ? 'pause' : 'play'" [size]="13" /> {{ live.on() ? 'Duraklat' : 'Sürdür' }}</span></button>`,
  styles: [`
    button { display: inline-flex; align-items: center; gap: 8px; height: 34px; padding: 0 14px; border: 1px solid var(--line); border-radius: var(--pill); background: var(--surface); font: inherit; font-size: 13px; font-weight: 600; color: var(--text-2); cursor: pointer; white-space: nowrap; }
    button:hover { border-color: var(--acc-2); } i { width: 8px; height: 8px; border-radius: 50%; background: var(--text-3); }
    .on { color: var(--green-text); } .on i { background: var(--green); animation: pl 2s ease-in-out infinite; } .a { display: inline-flex; align-items: center; gap: 4px; padding-left: 8px; border-left: 1px solid var(--line); font-weight: 500; color: var(--text-2); }
    @keyframes pl { 50% { opacity: .3; } }
  `],
})
export class LiveToggleComponent { live = inject(LiveService); }

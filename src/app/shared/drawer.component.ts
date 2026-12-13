import { Component, DestroyRef, ElementRef, effect, inject, input, output } from '@angular/core';
import { IconComponent } from './icon.component';

/**
 * Sağdan açılan detay paneli. Liste sayfaları ayrı detay sayfası yerine bunu kullanır.
 * İçerik sayfadan verilir (ng-content); Esc, arka plan ya da × ile kapanır.
 */
@Component({
  selector: 'ui-drawer',
  standalone: true,
  imports: [IconComponent],
  host: { '(document:keydown.escape)': 'open() && closed.emit()' },
  template: `
    @if (open()) {
      <div class="scrim" (click)="closed.emit()"></div>
      <aside class="dw" role="dialog" aria-modal="true" [attr.aria-label]="label()">
        <button class="x" type="button" (click)="closed.emit()" aria-label="Kapat"><ui-icon name="x" [size]="18" /></button>
        <ng-content />
      </aside>
    }
  `,
  styles: [`
    .scrim { position: fixed; inset: 0; z-index: 150; background: rgba(11, 31, 75, .26); backdrop-filter: blur(2px); animation: fade .2s ease both; }
    .dw { position: fixed; z-index: 151; top: 12px; right: 12px; bottom: 12px; width: min(640px, calc(100vw - 24px)); overflow-y: auto; overscroll-behavior: contain;
      background: var(--surface); border-radius: 28px; box-shadow: 0 30px 80px -20px rgba(11, 31, 75, .45), 0 0 0 1px rgba(11, 31, 75, .06); animation: slide .32s cubic-bezier(.2, .8, .2, 1) both; }
    .x { position: absolute; top: 12px; right: 12px; z-index: 2; width: 30px; height: 30px; border-radius: 50%; border: 0; display: grid; place-items: center; cursor: pointer;
      background: rgba(255, 255, 255, .14); color: #fff; transition: background .15s; }
    .x:hover { background: rgba(255, 255, 255, .28); }
    @keyframes fade { from { opacity: 0; } }
    @keyframes slide { from { opacity: 0; transform: translateX(40px); } }
    @media (prefers-reduced-motion: reduce) { .scrim, .dw { animation: none; } }
  `],
})
export class DrawerComponent {
  open = input(false);
  label = input('Detay');
  closed = output<void>();

  constructor() {
    // main, sayfa geçişi yüzünden kendi katmanında; panel üst menünün de üstünde görünsün diye body'ye taşınır
    const el: HTMLElement = inject(ElementRef).nativeElement;
    document.body.appendChild(el);
    effect(() => document.body.classList.toggle('dw-open', this.open()));
    inject(DestroyRef).onDestroy(() => { document.body.classList.remove('dw-open'); el.remove(); });
  }
}

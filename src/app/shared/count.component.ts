import { Component, DestroyRef, effect, inject, input, signal, untracked } from '@angular/core';

/**
 * Sayıyı sıfırdan (veya önceki değerinden) hedefe doğru sayarak gösterir.
 * Kullanım: <ui-count [value]="98.4" [decimals]="1" prefix="%" />
 */
@Component({
  selector: 'ui-count',
  standalone: true,
  template: `{{ prefix() }}{{ text() }}{{ suffix() }}`,
  styles: [':host{font-variant-numeric:tabular-nums}'],
})
export class CountComponent {
  value = input.required<number>();
  decimals = input(0);
  duration = input(1100);
  prefix = input('');
  suffix = input('');

  text = signal('0');
  private current = 0;
  private raf = 0;

  constructor() {
    inject(DestroyRef).onDestroy(() => cancelAnimationFrame(this.raf));
    effect(() => {
      const to = this.value();
      untracked(() => this.animate(to));
    });
  }

  private fmt(n: number) {
    const d = this.decimals();
    return n.toLocaleString('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d });
  }

  private animate(to: number) {
    cancelAnimationFrame(this.raf);
    const from = this.current;
    const dur = this.duration();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || from === to) {
      this.current = to; this.text.set(this.fmt(to)); return;
    }
    const start = performance.now();
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / dur);
      const e = 1 - Math.pow(1 - p, 4); // easeOutQuart
      this.current = from + (to - from) * e;
      this.text.set(this.fmt(this.current));
      if (p < 1) this.raf = requestAnimationFrame(step);
      else this.current = to;
    };
    this.raf = requestAnimationFrame(step);
  }
}

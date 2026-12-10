import { Component, computed, input, signal, afterNextRender } from '@angular/core';
import { DecimalPipe } from '@angular/common';

export interface Ring { label: string; value: number; color: string; note?: string; }

/** İç içe halka grafiği: her halka 0–100 arası bir oran. Ortada ilk halkanın değeri yazar. */
@Component({
  selector: 'ui-rings',
  standalone: true,
  template: `
    <div class="wrap">
      <svg [attr.viewBox]="'0 0 ' + size + ' ' + size" role="img" [attr.aria-label]="aria()">
        @for (r of geo(); track r.label) {
          <circle class="track" [attr.cx]="c" [attr.cy]="c" [attr.r]="r.radius" [attr.stroke-width]="stroke" />
          <circle class="val" [attr.cx]="c" [attr.cy]="c" [attr.r]="r.radius" [attr.stroke-width]="stroke" [attr.stroke]="r.color"
            [attr.stroke-dasharray]="r.len" [attr.stroke-dashoffset]="shown() ? r.len * (1 - r.value / 100) : r.len"
            [style.transition-delay.ms]="$index * 120" [attr.transform]="'rotate(-90 ' + c + ' ' + c + ')'" />
        }
      </svg>
      <div class="mid"><b>{{ center() }}</b><small>{{ centerLabel() }}</small></div>
    </div>
    <ul class="leg">
      @for (r of rings(); track r.label) {
        <li><i [style.background]="r.color"></i><span>{{ r.label }}</span><b>%{{ r.value | number:'1.0-1' }}</b>@if (r.note) {<small>{{ r.note }}</small>}</li>
      }
    </ul>
  `,
  imports: [DecimalPipe],
  styles: [`
    :host { display: flex; align-items: center; gap: 26px; flex-wrap: wrap; }
    .wrap { position: relative; width: 220px; height: 220px; flex: none; }
    svg { width: 100%; height: 100%; }
    .track { fill: none; stroke: #eceff6; }
    .val { fill: none; stroke-linecap: round; transition: stroke-dashoffset 1.1s cubic-bezier(.2,.7,.2,1); }
    .mid { position: absolute; inset: 0; display: grid; place-content: center; text-align: center; }
    .mid b { font-family: var(--display); font-size: 28px; font-weight: 700; letter-spacing: -.03em; line-height: 1; }
    .mid small { font-size: 11px; color: var(--text-3); margin-top: 4px; }
    .leg { list-style: none; margin: 0; padding: 0; flex: 1; min-width: 170px; display: flex; flex-direction: column; gap: 14px; }
    .leg li { display: grid; grid-template-columns: 10px 1fr auto; column-gap: 10px; align-items: center; font-size: 13.5px; }
    .leg i { width: 10px; height: 10px; border-radius: 50%; }
    .leg b { font-family: var(--display); font-size: 15px; font-variant-numeric: tabular-nums; }
    .leg small { grid-column: 2 / 4; font-size: 12px; color: var(--text-3); }
    @media (prefers-reduced-motion: reduce) { .val { transition: none; } }
  `],
})
export class RingsComponent {
  rings = input.required<Ring[]>();
  centerLabel = input<string>('');
  readonly size = 220; readonly c = 110; readonly stroke = 12; private readonly gap = 5;
  shown = signal(false);

  constructor() { afterNextRender(() => requestAnimationFrame(() => this.shown.set(true))); }

  geo = computed(() => this.rings().map((r, i) => {
    const radius = this.c - this.stroke / 2 - i * (this.stroke + this.gap);
    return { ...r, radius, len: 2 * Math.PI * radius, value: Math.max(0, Math.min(100, r.value)) };
  }));
  center = computed(() => { const r = this.rings()[0]; return r ? '%' + (Math.round(r.value * 10) / 10).toLocaleString('tr-TR') : ''; });
  aria = computed(() => this.rings().map(r => `${r.label} yüzde ${r.value}`).join(', '));
}

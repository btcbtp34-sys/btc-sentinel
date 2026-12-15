import { Component, computed, input } from '@angular/core';
import { ChartComponent } from './chart.component';
import { axis, chartOpts } from './format';

export interface Series { label: string; data: (number | null)[]; /** Sınır çizgisi: kesikli ve nötr */ ref?: boolean; }

const css = (v: string) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();

/** Zaman serisi: tek eksen, üzerine gelince o andaki bütün değerler, altında tablo karşılığı */
@Component({
  selector: 'ui-series',
  standalone: true,
  imports: [ChartComponent],
  template: `
    <ui-chart [type]="type()" [data]="data()" [options]="opts()" [height]="height()" [flow]="flow()" />
    <details>
      <summary>Tablo olarak göster</summary>
      <div class="tw"><table class="dt">
        <thead><tr><th>Zaman</th>@for (s of series(); track s.label) { <th>{{ s.label }}</th> }</tr></thead>
        <tbody>@for (i of rows(); track i) { <tr><td>{{ labels()[i] }}</td>@for (s of series(); track s.label) { <td>{{ s.data[i] === null ? 'Ölçüm yok' : unit() === '%' ? '%' + s.data[i] : s.data[i] + ' ' + unit() }}</td> }</tr> }</tbody>
      </table></div>
    </details>
  `,
  styles: [`
    details { margin-top: 8px; } summary { width: max-content; cursor: pointer; font-size: 12.5px; color: var(--text-2); } summary:hover { color: var(--acc-text); }
    .tw { max-height: 240px; overflow: auto; margin-top: 8px; border: 1px solid var(--line); border-radius: 16px; }
  `],
})
export class SeriesComponent {
  type = input<'line' | 'bar'>('line');
  labels = input.required<string[]>();
  series = input.required<Series[]>();
  unit = input('%');
  max = input<number | undefined>(undefined);
  height = input('230px');
  flow = input(false);

  rows = computed(() => this.labels().map((_, i) => i).reverse());
  data = computed(() => ({
    labels: this.labels(),
    datasets: this.series().map((s, i) => {
      const c = () => css(s.ref ? '--text-3' : `--s${i + 1}`);
      return this.type() === 'bar'
        ? { label: s.label, data: s.data, backgroundColor: c, borderRadius: 4, maxBarThickness: 22, categoryPercentage: 0.8 }
        : { label: s.label, data: s.data, borderColor: c, backgroundColor: c, pointBackgroundColor: c, borderWidth: s.ref ? 1.5 : 2, borderDash: s.ref ? [5, 5] : [], pointRadius: 0, pointHoverRadius: s.ref ? 0 : 4, tension: 0.3, spanGaps: false };
    }),
  }));
  opts = computed(() => {
    const u = this.unit(), f = (v: unknown) => (u === '%' ? `%${v}` : `${v} ${u}`);
    const x = axis(undefined, false), y = axis();
    return chartOpts({
      interaction: { mode: 'index', intersect: false },
      plugins: { legend: { display: this.series().length > 1 }, tooltip: { backgroundColor: '#0b1f4b', padding: 12, cornerRadius: 12, boxPadding: 4, usePointStyle: true, callbacks: { label: (c: any) => ` ${c.dataset.label}: ${f(c.formattedValue)}` } } },
      scales: {
        x: { ...x, ticks: { ...x.ticks, maxTicksLimit: 8, maxRotation: 0 } },
        y: { ...y, beginAtZero: true, max: this.max(), ticks: { ...y.ticks, maxTicksLimit: 6, precision: 0, callback: (v: unknown) => f(v) } },
      },
    });
  });
}

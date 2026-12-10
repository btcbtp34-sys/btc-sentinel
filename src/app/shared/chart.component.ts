import { AfterViewInit, Component, ElementRef, OnDestroy, effect, input, viewChild } from '@angular/core';
import { Chart, registerables } from 'chart.js';

Chart.register(...registerables);
Chart.defaults.font.family = "'IBM Plex Sans Variable', 'Segoe UI', sans-serif";

/** Chart.js için ince sarmalayıcı (MIT lisanslı) */
@Component({
  selector: 'ui-chart',
  standalone: true,
  template: `<div class="wrap" [style.height]="height()"><canvas #c></canvas></div>`,
  styles: [':host{display:block}.wrap{position:relative;width:100%}'],
})
export class ChartComponent implements AfterViewInit, OnDestroy {
  type = input.required<'bar' | 'line' | 'doughnut'>();
  data = input.required<any>();
  options = input<any>({});
  height = input('260px');

  private canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('c');
  private chart?: Chart;

  constructor() {
    effect(() => {
      const d = this.data();
      if (this.chart) { this.chart.data = d; this.chart.update(); }
    });
  }

  ngAfterViewInit() {
    this.chart = new Chart(this.canvas().nativeElement, { type: this.type(), data: this.data(), options: this.options() });
  }

  ngOnDestroy() { this.chart?.destroy(); }
}

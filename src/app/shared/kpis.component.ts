import { Component, computed, inject, input, output } from '@angular/core';
import { Router } from '@angular/router';
import { SentinelDataService } from '../data/sentinel-data.service';
import { groupSolman, solmanEnv } from '../data/solman';

export type KpiKey = 'customers' | 'systems' | 'critical' | 'alarms' | 'unassigned';
const TARGET: Record<KpiKey, [string, Record<string, string>]> = {
  customers: ['/merkez/izleme', {}],
  systems: ['/merkez/izleme', {}],
  critical: ['/merkez/triage', { oncelik: 'P1' }],
  alarms: ['/merkez/alarmlar', {}],
  unassigned: ['/merkez/triage', { durum: 'new' }],
};

/**
 * Operasyon ekranlarının ortak özet kutuları (müşteri / sistem / kritik olay / açık alarm / atama bekleyen).
 * Basınca ilgili listeye gider; zaten o sayfadaysa (pick) sayfa kendi filtresini ayarlar.
 */
@Component({
  selector: 'ui-kpis',
  standalone: true,
  template: `
    @for (k of items(); track k.key) {
      <button type="button" [attr.data-t]="k.value ? k.tone : ''" (click)="go(k.key)">
        <span class="t"><b>{{ k.label }}</b><small>{{ k.sub }}</small></span>
        <span class="n">{{ k.value }}</span>
      </button>
    }
  `,
  styles: [`
    :host { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 10px; margin-bottom: 12px; }
    button { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 9px 18px; border-radius: 18px; border: 1px solid var(--line); background: #fff; font: inherit; color: inherit; text-align: left; cursor: pointer; transition: border-color .15s, box-shadow .15s; }
    button:hover { border-color: var(--acc-2); box-shadow: 0 8px 18px -14px rgba(11,31,75,.5); }
    .t { display: flex; flex-direction: column; min-width: 0; line-height: 1.3; }
    .t b { font-size: 13px; font-weight: 600; color: var(--text-2); }
    .t small { font-size: 11.5px; color: var(--text-3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .n { font-family: var(--display); font-size: 23px; font-weight: 700; letter-spacing: -.02em; font-variant-numeric: tabular-nums; }
    [data-t=red] .n { color: var(--red); } [data-t=amber] .n { color: var(--amber); }
    :host(.big) { gap: 14px; margin-bottom: 18px; }
    :host(.big) button { padding: 18px 22px; border-radius: 22px; border-color: transparent; box-shadow: var(--shadow-p); }
    :host(.big) .n { font-size: 34px; }
    :host(.big) .t b { font-size: 14px; } :host(.big) .t small { font-size: 12.5px; }
    :host(.big) button[data-t=red] { background: linear-gradient(120deg, #fff 35%, var(--red-soft)); }
    :host(.big) button[data-t=amber] { background: linear-gradient(120deg, #fff 35%, var(--amber-soft)); }
    @media (max-width: 1100px) { :host { grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); } }
  `],
})
export class KpisComponent {
  private data = inject(SentinelDataService);
  private router = inject(Router);
  tenant = input('');
  env = input('');
  pick = output<KpiKey>();

  items = computed(() => {
    const t = this.tenant(), e = this.env();
    const sys = this.data.systems().filter(s => (!t || s.tenant_id === t) && (!e || s.env === e));
    // Olayları Agent yalnızca canlı sistemden toplar
    const inc = this.data.incidents().filter(i => (!t || i.tenant_id === t) && (!e || e === 'PRD') && i.status !== 'RESOLVED' && i.status !== 'CLOSED');
    const alarms = groupSolman(this.data.solman()).filter(g => !g.root.closed && (!t || g.root.tenant_id === t) && (!e || solmanEnv(g.root) === e));
    return [
      { key: 'customers', label: 'Müşteri', sub: 'İzlenen firma', value: new Set(sys.map(s => s.tenant_id)).size, tone: '' },
      { key: 'systems', label: 'SAP sistemi', sub: e || 'PRD / QAS / DEV', value: sys.length, tone: '' },
      { key: 'critical', label: 'Kritik olay', sub: 'Öncelik P1', value: inc.filter(i => i.severity === 'P1').length, tone: 'red' },
      { key: 'alarms', label: 'Açık alarm', sub: 'Bağlılar birleştirildi', value: alarms.length, tone: '' },
      { key: 'unassigned', label: 'Atama bekleyen', sub: 'Danışmansız olay', value: inc.filter(i => i.status === 'AI_TRIAGED').length, tone: 'amber' },
    ] as { key: KpiKey; label: string; sub: string; value: number; tone: string }[];
  });

  go(k: KpiKey) {
    const [path, q] = TARGET[k];
    if (this.router.url.split('?')[0] === path) { this.pick.emit(k); return; }
    const queryParams: Record<string, string> = { ...q };
    if (this.tenant()) queryParams['firma'] = this.tenant();
    if (this.env()) queryParams['ortam'] = this.env();
    this.router.navigate([path], { queryParams });
  }
}

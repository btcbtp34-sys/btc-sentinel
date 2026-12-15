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
      <button type="button" class="fc" [attr.data-tone]="k.tone" [title]="k.sub" (click)="go(k.key)">
        <span class="fc-l"><i></i> {{ k.label }}</span>
        <span class="fc-n">{{ k.value }}</span>
        <span class="fc-go"></span>
      </button>
    }
  `,
  // Kutuların görünümü Yönetim'deki kartlarla aynı (.fc, styles.scss)
  styles: [`
    :host { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 12px; margin-bottom: 18px; }
    @media (max-width: 480px) { :host { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; } }
    @media (max-width: 1100px) { :host { grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); } }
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
    const sys = this.data.systems().filter(s => (this.data.inTenant(t, s.tenant_id)) && (!e || s.env === e));
    // Olayları Agent yalnızca canlı sistemden toplar
    const inc = this.data.incidents().filter(i => (this.data.inTenant(t, i.tenant_id)) && (!e || e === 'PRD') && i.status !== 'RESOLVED' && i.status !== 'CLOSED');
    const alarms = groupSolman(this.data.solman()).filter(g => !g.root.closed && (this.data.inTenant(t, g.root.tenant_id)) && (!e || solmanEnv(g.root) === e));
    return [
      { key: 'customers', label: 'Müşteri', sub: 'İzlenen firma', value: new Set(sys.map(s => s.tenant_id)).size, tone: 'blue' },
      { key: 'systems', label: 'SAP sistemi', sub: e || 'PRD / QAS / DEV', value: sys.length, tone: 'violet' },
      { key: 'critical', label: 'Kritik olay', sub: 'Öncelik P1', value: inc.filter(i => i.severity === 'P1').length, tone: 'red' },
      { key: 'alarms', label: 'Açık alarm', sub: 'Bağlılar birleştirildi', value: alarms.length, tone: 'teal' },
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

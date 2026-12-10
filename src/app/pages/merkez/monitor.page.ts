import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Tenant } from '../../data/models';
import { tenantHealth } from '../../data/plain';
import { SolmanGroup, groupSolman, solmanSeverity } from '../../data/solman';
import { SentinelDataService } from '../../data/sentinel-data.service';
import { CH, axis, chartOpts } from '../../shared/format';
import { IconComponent } from '../../shared/icon.component';
import { BandComponent } from '../../shared/band.component';

type F = 'all' | 'crit' | 'warn' | 'ok';

const LV_TONE: Record<string, string> = { ok: 'green', warn: 'amber', crit: 'red' };
const LV_WORD: Record<string, string> = { ok: 'Sorunsuz', warn: 'Uyarı', crit: 'Kritik' };
const SEV_WORD: Record<string, string> = { P1: 'Acil', P2: 'Yüksek', P3: 'Orta', P4: 'Düşük' };

/** Canlı izleme (ortak liste kalıbı): özet satırı + müşteri listesi + altta grafik ve agent alarmları. Satır → /merkez/izleme/:id */
@Component({
  selector: 'app-monitor',
  standalone: true,
  imports: [BandComponent, FormsModule, RouterLink, IconComponent],
  template: `
    <div class="page">
      <ui-band [tone]="bandTone()" live="Canlı · {{ clock() }}" [title]="leadMain()" text="{{ data.tenants().length }} müşteri bağlı. Kartlara tıklayarak listeyi süzün; satıra tıklayınca müşterinin detayı açılır.">
        <div band-side class="ftiles" role="group" aria-label="Filtre">
          @for (f of filters; track f.key) {
            <button class="ft" [attr.data-tone]="ftTone[f.key]" [class.on]="filter() === f.key" (click)="filter.set(f.key)" [attr.aria-pressed]="filter() === f.key">
              <span class="fn">{{ cnt(f.key) }}</span><span class="fl"><i></i>{{ f.label }}</span>
            </button>
          }
        </div>
      </ui-band>
      <section class="card">
        <div class="toolbar">
          <label class="search"><ui-icon name="search" [size]="16" /><input class="input" placeholder="Müşteri ara…" aria-label="Müşteri ara" [ngModel]="q()" (ngModelChange)="q.set($event)"></label>
        </div>
        <ul class="ilist">
          @for (t of rows(); track t.tenant_id) {
            @let h = health(t);
            @let sa = sysAlarms(t.tenant_id);
            @let oc = openCount(t);
            <li>
              <a class="it" [routerLink]="['/merkez/izleme', t.tenant_id]">
                <span class="lvl"><span [class]="'dot ' + tone(h.level)"></span>{{ word(h.level) }}</span>
                <span class="body">
                  <span class="ttl">{{ t.short_name }}</span>
                  <span class="sub">{{ h.title }} · {{ h.detail }}</span>
                  <span class="meta">
                    <span>Son sinyal {{ hhmm(t.agent_health.last_heartbeat) }}</span>
                    <span>{{ sa.length ? 'Sistem alarmı: ' + saSev(sa) + ' · ' + sa.length + ' açık' : 'Sistem alarmı yok' }}</span>
                    <span>{{ oc ? oc + ' açık olay' : 'Açık olay yok' }}</span>
                  </span>
                </span>
                <span class="side" [class.t-red]="t.agent_health.status === 'OFFLINE'">{{ age(t.agent_health.heartbeat_age_sec) }} önce</span>
                <ui-icon name="chevronRight" [size]="16" class="faint" />
              </a>
            </li>
          } @empty {
            <li class="empty-s">Bu filtrede müşteri yok.</li>
          }
        </ul>
      </section>

    </div>
  `,
  styles: [`
    .toolbar .search { width: 260px; }
    .ilist .sub { display: -webkit-box; -webkit-line-clamp: 1; -webkit-box-orient: vertical; overflow: hidden; }
    .side.t-red { color: var(--red-text); }
    @media (max-width: 760px) { .toolbar .search { flex: 1; width: auto; min-width: 0; } }

    .alarms { display: flex; flex-direction: column; }
    .scroll { flex: 1; max-height: 380px; overflow: auto; }
    .row-it { cursor: default; }
    .row-it .side { display: flex; flex-direction: column; align-items: flex-end; }
    .row-it .sub { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
    .row-it.done .lvl, .row-it.done .sub { color: var(--text-3); }
  `],
})
export class MonitorPage {
  ftTone: Record<string, string> = {'all': 'blue', 'crit': 'red', 'warn': 'amber', 'ok': 'green'};
  data = inject(SentinelDataService);
  private route = inject(ActivatedRoute);
  tick = signal(0);

  filters: { key: F; label: string }[] = [
    { key: 'all', label: 'Tümü' }, { key: 'crit', label: 'Kritik' }, { key: 'warn', label: 'Uyarı' }, { key: 'ok', label: 'Sorunsuz' },
  ];
  filter = signal<F>('all');
  q = signal('');

  constructor() {
    const id = setInterval(() => this.tick.update(t => t + 1), 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(id));
    // Eski ?musteri= bağlantıları müşteri detayına gider
    const m = this.route.snapshot.queryParamMap.get('musteri');
    if (m) inject(Router).navigate(['/merkez/izleme', m], { replaceUrl: true });
  }

  health = tenantHealth;
  tone = (l: string) => LV_TONE[l];
  word = (l: string) => LV_WORD[l];
  alTone = (l: string) => ({ critical: 'red', warning: 'amber' } as Record<string, string>)[l] ?? 'gray';
  alWord = (l: string) => ({ critical: 'Acil', warning: 'Yüksek' } as Record<string, string>)[l] ?? 'Düşük';
  hhmm = (iso: string) => iso.slice(11, 19);

  clock = computed(() => { this.tick(); return new Date().toLocaleTimeString('tr-TR'); });
  cnt(f: F) { return this.data.tenants().filter(t => f === 'all' || tenantHealth(t).level === f).length; }
  bandTone = computed(() => this.cnt('crit') ? 'red' : this.cnt('warn') ? 'amber' : 'green');
  leadMain = computed(() => {
    const c = this.cnt('crit'), w = this.cnt('warn');
    if (c) return `${c} müşteride kritik sorun var${w ? `, ${w} müşteride uyarı` : ''}.`;
    if (w) return `${w} müşteride uyarı var.`;
    return 'Tüm müşteriler sorunsuz.';
  });
  openAlerts = computed(() => this.data.alerts().filter(a => !a.acknowledged_by && a.level !== 'info').length);
  rows = computed(() => {
    const o: Record<string, number> = { crit: 0, warn: 1, ok: 2 };
    const q = this.q().trim().toLocaleLowerCase('tr');
    const f = this.filter();
    return this.data.tenants()
      .filter(t => f === 'all' || tenantHealth(t).level === f)
      .filter(t => !q || `${t.short_name} ${t.company_name} ${t.sap_system_id} ${t.tenant_id}`.toLocaleLowerCase('tr').includes(q))
      .sort((a, b) => o[tenantHealth(a).level] - o[tenantHealth(b).level] || b.agent_health.heartbeat_age_sec - a.agent_health.heartbeat_age_sec);
  });

  volData = computed(() => {
    const ts = this.data.tenants();
    return {
      labels: ts.map(t => t.short_name),
      datasets: [
        { label: 'Ham hata kaydı', data: ts.map(t => t.kpi_summary.raw_logs_24h), backgroundColor: CH.navyLight, borderRadius: 4, borderSkipped: false, maxBarThickness: 46, yAxisID: 'y' },
        { label: 'Tekil olay', data: ts.map(t => t.kpi_summary.deduplicated_incidents_24h), backgroundColor: CH.gold, borderRadius: 4, borderSkipped: false, maxBarThickness: 46, yAxisID: 'y1' },
      ],
    };
  });
  volOpts = chartOpts({
    scales: { x: axis(undefined, false), y: { ...axis('Ham kayıt'), position: 'left' }, y1: { ...axis('Tekil olay', false), position: 'right' } },
  });

  openCount(t: Tenant) { return this.data.incidents().filter(i => i.tenant_id === t.tenant_id && i.status !== 'RESOLVED' && i.status !== 'CLOSED').length; }
  age(sec: number) {
    const s = sec + (sec > 60 ? this.tick() : this.tick() % 45);
    return s < 60 ? `${s} sn` : `${Math.floor(s / 60)} dk ${s % 60} sn`;
  }
  ack(id: string) { this.data.acknowledgeAlert(id, 'Deniz Koç'); this.data.notify('Alarm üstlenildi.'); }
  /** Müşterinin açık (üstlenilmemiş) sistem alarmı grupları; en acili başta */
  sysAlarms(tenantId: string): SolmanGroup[] { return groupSolman(this.data.solman()).filter(g => g.root.tenant_id === tenantId && !g.root.acknowledged_by); }
  /** En acil grubun önem kelimesi (Acil/Yüksek/Orta/Düşük) */
  saSev(gs: SolmanGroup[]) { return SEV_WORD[solmanSeverity(gs[0].root)]; }
}

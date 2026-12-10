import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CUSTOMER_STATE_LABEL, customerState, plainTitle, tenantHealth } from '../../data/plain';
import { Incident } from '../../data/models';
import { SentinelDataService } from '../../data/sentinel-data.service';
import { ChartComponent } from '../../shared/chart.component';
import { axis, chartOpts, fmtMin } from '../../shared/format';
import { IconComponent } from '../../shared/icon.component';
import { CountComponent } from '../../shared/count.component';
import { BandComponent } from '../../shared/band.component';

/**
 * Genel Bakış (premium örnek): koyu geçişli durum bandı + cam KPI'lar,
 * katmanlı gölgeli kartlar, sıralı beliren satırlar, geçişli grafik.
 */
@Component({
  selector: 'app-overview',
  standalone: true,
  imports: [RouterLink, IconComponent, ChartComponent, CountComponent, BandComponent],
  template: `
    @let t = data.currentTenant();
    @let k = t.kpi_summary;
    @let a = t.agent_health;
    <div class="page">
      <ui-band [tone]="tone()" live="Canlı · 7/24 izleniyor" [title]="statusTitle()" [text]="statusText()">
        <div band-pills class="glass-pills">
          <span class="glass-pill"><span class="d" [class.bad]="a.sap_rfc_ping !== 'OK'"></span>SAP sistemi <b>{{ a.sap_rfc_ping === 'OK' ? 'Çalışıyor' : 'Yanıt yok' }}</b></span>
          <span class="glass-pill"><span class="d" [class.warn]="a.status === 'WARNING'" [class.bad]="a.status !== 'ONLINE' && a.status !== 'WARNING'"></span>İzleme <b>{{ a.status === 'ONLINE' ? 'Aktif' : a.status === 'WARNING' ? 'Gecikmeli' : 'Kopuk' }}</b></span>
          <span class="glass-pill"><ui-icon name="shield" [size]="14" /> {{ t.sla_tier }}</span>
        </div>
        <div band-side class="kstrip">
          <a class="ks" routerLink="/portal/olaylar">
            <span class="ks-l">Açık sorun</span>
            <span class="ks-v"><ui-count [value]="open().length" /></span>
            <span class="ks-f"><i [attr.data-s]="mine() ? 'warn' : 'ok'"></i>@if (mine()) { {{ mine() }}'i sizden yanıt bekliyor } @else { Hepsi BTC'de }</span>
          </a>
          <div class="ks">
            <span class="ks-l">Zamanında çözüm</span>
            <span class="ks-v"><ui-count [value]="k.sla_compliance_pct" [decimals]="1" prefix="%" /></span>
            <span class="ks-f"><i [attr.data-s]="k.sla_compliance_pct >= 97 ? 'ok' : 'warn'"></i>Hedef %97 {{ k.sla_compliance_pct >= 97 ? '· aşıldı' : '· altında' }}</span>
          </div>
          <div class="ks">
            <span class="ks-l">Ortalama çözüm</span>
            <span class="ks-v"><ui-count [value]="k.avg_resolution_min" /><small>dk</small></span>
            <span class="ks-f">Son 30 günde</span>
          </div>
        </div>
      </ui-band>

      <div class="duo">
        <!-- Açık sorunlar -->
        <section class="pcard">
          <header class="ph">
            <div><h3>Açık sorunlar</h3><span class="phs">Önem sırasına göre</span></div>
            <a class="more" routerLink="/portal/olaylar">Tümünü gör <ui-icon name="arrowRight" [size]="14" /></a>
          </header>
          @if (open().length) {
            <ul class="rows">
              @for (i of open().slice(0, 5); track i.incident_id; let n = $index) {
                <li [style.--i]="n">
                  <a class="row-a" [routerLink]="['/portal/olaylar', i.incident_id]">
                    <span class="sev" [attr.data-s]="i.severity"><ui-icon [name]="i.severity === 'P1' ? 'zap' : i.severity === 'P2' ? 'alert' : 'info'" [size]="16" /></span>
                    <span class="rb">
                      <span class="rt">{{ title(i) }}</span>
                      <span class="rm">
                        <span class="av xs-av">{{ initials(i.assigned_consultant.name) }}</span>
                        {{ stateLabel(i) }}
                      </span>
                    </span>
                    <span class="sla">
                      <span class="sla-t" [attr.data-t]="slaTone(i)">{{ fmt(i.sla_remaining_minutes) }}</span>
                      <span class="sla-b"><i [style.width.%]="slaPct(i)" [attr.data-t]="slaTone(i)"></i></span>
                    </span>
                  </a>
                </li>
              }
            </ul>
          } @else {
            <div class="empty-p">
              <span class="ok-ic"><ui-icon name="check" [size]="22" /></span>
              <b>Her şey yolunda</b>
              <span class="faint small">Açık sorununuz yok. BTC sisteminizi izlemeye devam ediyor.</span>
            </div>
          }
        </section>

        <!-- Son yaptıklarımız -->
        <section class="pcard">
          <header class="ph"><div><h3>Son yaptıklarımız</h3><span class="phs">BTC ekibinin son hareketleri</span></div></header>
          <ol class="feed">
            @for (e of activity(); track $index; let n = $index) {
              <li [style.--i]="n" [attr.data-k]="e.kind">
                <span class="fdot"><ui-icon [name]="kindIcon(e.kind)" [size]="13" /></span>
                <a class="fb" [routerLink]="['/portal/olaylar', e.id]">
                  <span class="ft2">{{ e.action }}</span>
                  <span class="fm">{{ e.time }} · {{ e.title }}</span>
                </a>
              </li>
            }
          </ol>
        </section>
      </div>

      <!-- Grafik -->
      <section class="pcard">
        <header class="ph">
          <div><h3>Son 7 günde olaylar</h3><span class="phs">Tekrarlar birleştirildikten sonra</span></div>
          <div class="tot"><b><ui-count [value]="weekTotal()" /></b><span>olay bu hafta</span></div>
        </header>
        <div class="chart-b"><ui-chart type="bar" [data]="trend()" [options]="trendOpts" height="230px" /></div>
      </section>
    </div>
  `,
  styles: [`
    :host { --shadow-p: 0 1px 1px rgba(15,23,41,.03), 0 4px 10px -4px rgba(15,23,41,.08), 0 18px 36px -24px rgba(15,23,41,.22); }
    .page { display: flex; flex-direction: column; gap: 18px; }

    ui-band { margin-bottom: 0; }
    .b-kpis { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }

    /* ---- Premium kart ---- */
    .pcard { position: relative; background: #fff; border-radius: 24px; box-shadow: var(--shadow-p); border: 1px solid rgba(15,23,41,.05); overflow: hidden; }
    .pcard::before { content: ''; position: absolute; inset: 0 0 auto; height: 1px; background: linear-gradient(90deg, transparent, rgba(109,139,255,.5), transparent); }
    .ph { display: flex; align-items: flex-end; justify-content: space-between; gap: 12px; padding: 20px 24px 12px; }
    .ph h3 { font-family: var(--display); font-size: 17px; font-weight: 700; letter-spacing: -.015em; }
    .ph h3::before { display: none; }
    .phs { display: block; font-size: 12.5px; color: var(--text-3); margin-top: 2px; }
    .more { display: inline-flex; align-items: center; gap: 4px; font-size: 13px; font-weight: 600; color: var(--acc-text); }
    .more:hover { gap: 7px; }
    .duo { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr); gap: 18px; align-items: start; }

    /* Sıralı beliriş */
    .rows li, .feed li { animation: rise .45s cubic-bezier(.2,.7,.2,1) both; animation-delay: calc(var(--i) * 60ms + 120ms); }
    @keyframes rise { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }

    .rows { list-style: none; margin: 0; padding: 0 12px 12px; }
    .row-a { display: flex; align-items: center; gap: 14px; padding: 12px; border-radius: 16px; color: inherit; transition: background .15s; }
    .row-a:hover { background: #f5f8ff; }
    .row-a:hover .rt { color: var(--acc-text); }
    .sev { width: 40px; height: 40px; border-radius: 14px; display: grid; place-items: center; flex-shrink: 0; }
    .sev[data-s=P1] { background: var(--red-soft); color: var(--red); }
    .sev[data-s=P2] { background: var(--amber-soft); color: var(--amber); }
    .sev[data-s=P3], .sev[data-s=P4] { background: var(--c-blue-soft); color: var(--c-blue); }
    .rb { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px; }
    .rt { font-weight: 600; font-size: 14.5px; transition: color .15s; }
    .rm { display: inline-flex; align-items: center; gap: 7px; font-size: 12.5px; color: var(--text-2); }
    .xs-av { width: 20px; height: 20px; font-size: 9px; background: var(--c-violet-soft); color: var(--c-violet-text); }
    .sla { width: 110px; flex-shrink: 0; display: flex; flex-direction: column; align-items: flex-end; gap: 6px; }
    .sla-t { font-size: 12.5px; font-weight: 600; font-variant-numeric: tabular-nums; }
    .sla-b { width: 100%; height: 5px; border-radius: 99px; background: var(--gray-soft); overflow: hidden; }
    .sla-b i { display: block; height: 100%; border-radius: 99px; transition: width .8s cubic-bezier(.2,.7,.2,1); }
    [data-t=green] { color: var(--green-text); } i[data-t=green] { background: linear-gradient(90deg, #34d399, var(--green)); }
    [data-t=amber] { color: var(--amber-text); } i[data-t=amber] { background: linear-gradient(90deg, #fbbf24, var(--amber)); }
    [data-t=red] { color: var(--red-text); } i[data-t=red] { background: linear-gradient(90deg, #fb7185, var(--red)); }

    .empty-p { display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 34px 20px 40px; text-align: center; }
    .ok-ic { width: 52px; height: 52px; border-radius: 50%; display: grid; place-items: center; background: var(--green-soft); color: var(--green); margin-bottom: 6px; }

    /* Akış */
    .feed { list-style: none; margin: 0; padding: 4px 24px 18px; }
    .feed li { position: relative; display: flex; gap: 12px; padding-bottom: 16px; }
    .feed li:not(:last-child)::after { content: ''; position: absolute; left: 13px; top: 30px; bottom: 2px; width: 2px; background: linear-gradient(var(--line), transparent); }
    .fdot { width: 28px; height: 28px; border-radius: 50%; flex-shrink: 0; display: grid; place-items: center; background: var(--c-blue-soft); color: var(--c-blue); }
    .feed li[data-k=consultant] .fdot { background: var(--c-violet-soft); color: var(--c-violet); }
    .feed li[data-k=customer] .fdot { background: var(--c-peach-soft); color: var(--c-peach); }
    .feed li[data-k=ai] .fdot { background: var(--c-teal-soft); color: var(--c-teal); }
    .fb { display: flex; flex-direction: column; gap: 3px; min-width: 0; color: inherit; padding-top: 4px; }
    .fb:hover .ft2 { color: var(--acc-text); }
    .ft2 { font-size: 13.5px; font-weight: 600; line-height: 1.45; }
    .fm { font-size: 12px; color: var(--text-3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

    .tot { display: flex; align-items: baseline; gap: 6px; }
    .tot b { font-family: var(--display); font-size: 26px; font-weight: 700; letter-spacing: -.02em; color: var(--text); }
    .tot span { font-size: 12.5px; color: var(--text-3); }
    .chart-b { padding: 4px 20px 18px; }

    @media (max-width: 1200px) { .band-in { grid-template-columns: minmax(0, 1fr); } .duo { grid-template-columns: minmax(0, 1fr); } }
    @media (max-width: 640px) { .b-kpis { grid-template-columns: minmax(0, 1fr); } .band-in { padding: 24px 20px; } .band h1 { font-size: 24px; } .sla { width: 80px; } }
    @media (prefers-reduced-motion: reduce) { .pulse, .rows li, .feed li { animation: none; } .gk, .row-a, .sla-b i { transition: none; } }
  `],
})
export class OverviewPage {
  data = inject(SentinelDataService);

  title = plainTitle;
  fmt = fmtMin;

  health = computed(() => tenantHealth(this.data.currentTenant()));
  tone = computed(() => {
    const t = this.data.currentTenant();
    if (t.agent_health.sap_rfc_ping === 'FAIL') return 'red';
    if (this.health().level !== 'ok' || this.data.tenantIncidents().some(i => i.severity === 'P1' && i.status !== 'RESOLVED')) return 'amber';
    return 'green';
  });
  open = computed(() => this.data.tenantIncidents()
    .filter(i => customerState(i) !== 'done')
    .sort((a, b) => a.severity.localeCompare(b.severity)));
  mine = computed(() => this.data.tenantIncidents().filter(i => customerState(i) === 'you').length);

  statusTitle = computed(() => {
    const t = this.data.currentTenant();
    if (t.agent_health.sap_rfc_ping === 'FAIL') return 'SAP sisteminize şu an ulaşılamıyor';
    const p1 = this.data.tenantIncidents().filter(i => i.severity === 'P1' && i.status !== 'RESOLVED').length;
    if (p1) return `SAP sisteminiz çalışıyor, ${p1} acil olay takipte`;
    return 'SAP sisteminiz sorunsuz çalışıyor';
  });
  statusText = computed(() => {
    const h = this.health();
    if (h.level !== 'ok') return h.detail;
    const p1 = this.data.tenantIncidents().filter(i => i.severity === 'P1' && i.status !== 'RESOLVED');
    if (p1.length) return `${p1[0].assigned_consultant.name} ilgileniyor, hedef çözüm süresine ${fmtMin(p1[0].sla_remaining_minutes)} var.`;
    return 'BTC ekibi sisteminizi 7/24 izliyor.';
  });

  weekTotal = computed(() => this.data.currentTenant().trend_7d.reduce((n, p) => n + p.unique, 0));
  trend = computed(() => {
    const tr = this.data.currentTenant().trend_7d;
    const last = tr.length - 1;
    return {
      labels: tr.map(p => p.day),
      datasets: [{
        label: 'Olay',
        data: tr.map(p => p.unique),
        backgroundColor: (ctx: any) => {
          const { chart, dataIndex } = ctx;
          const area = chart.chartArea;
          if (!area) return '#2f5bd3';
          const g = chart.ctx.createLinearGradient(0, area.bottom, 0, area.top);
          if (dataIndex === last) { g.addColorStop(0, '#1f3fa8'); g.addColorStop(1, '#4a6fe3'); }
          else { g.addColorStop(0, '#dfe5f3'); g.addColorStop(1, '#eef1f8'); }
          return g;
        },
        hoverBackgroundColor: '#1f3fa8',
        borderRadius: 10, borderSkipped: false, maxBarThickness: 44,
      }],
    };
  });
  trendOpts = chartOpts({ plugins: { legend: { display: false } }, scales: { y: axis(), x: axis(undefined, false) } });

  activity = computed(() =>
    this.data.tenantIncidents()
      .flatMap(i => i.timeline.map(e => ({ ...e, id: i.incident_id, title: plainTitle(i) })))
      .sort((a, b) => b.time.localeCompare(a.time))
      .slice(0, 5),
  );

  initials(n: string) { return n.split(/\s+/).filter(w => /^\p{L}/u.test(w)).slice(0, 2).map(w => w[0]).join('').toLocaleUpperCase('tr'); }
  kindIcon(k?: string) { return k === 'consultant' ? 'user' : k === 'customer' ? 'message' : k === 'ai' ? 'sparkles' : 'activity'; }
  slaTone(i: Incident) { const m = i.sla_remaining_minutes; return m <= 60 ? 'red' : m <= 240 ? 'amber' : 'green'; }
  /** Kalan süre çubuğu: 8 saatlik pencereye göre doluluk (prototip) */
  slaPct(i: Incident) { return Math.max(6, Math.min(100, (i.sla_remaining_minutes / 480) * 100)); }

  stateLabel(i: Incident) {
    const s = customerState(i);
    return s === 'btc' ? `${i.assigned_consultant.name} ilgileniyor` : CUSTOMER_STATE_LABEL[s];
  }
}

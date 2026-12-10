import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CUSTOMER_STATE_LABEL, customerState, plainTitle, tenantHealth } from '../../data/plain';
import { Incident } from '../../data/models';
import { SentinelDataService } from '../../data/sentinel-data.service';
import { ChartComponent } from '../../shared/chart.component';
import { axis, chartOpts, fmtMin } from '../../shared/format';
import { IconComponent } from '../../shared/icon.component';
import { CountComponent } from '../../shared/count.component';

/**
 * Genel Bakış (premium örnek): koyu geçişli durum bandı + cam KPI'lar,
 * katmanlı gölgeli kartlar, sıralı beliren satırlar, geçişli grafik.
 */
@Component({
  selector: 'app-overview',
  standalone: true,
  imports: [RouterLink, IconComponent, ChartComponent, CountComponent],
  template: `
    @let t = data.currentTenant();
    @let k = t.kpi_summary;
    @let a = t.agent_health;
    <div class="page">
      <!-- Durum bandı -->
      <section class="band" [attr.data-tone]="tone()">
        <div class="glow g1"></div><div class="glow g2"></div><div class="grid-bg"></div>
        <div class="band-in">
          <div class="b-left">
            <span class="live"><span class="pulse"></span> Canlı · 7/24 izleniyor</span>
            <h1>{{ statusTitle() }}</h1>
            <p>{{ statusText() }}</p>
            <div class="checks">
              <span class="glass-pill"><span class="d" [class.bad]="a.sap_rfc_ping !== 'OK'"></span>SAP sistemi <b>{{ a.sap_rfc_ping === 'OK' ? 'Çalışıyor' : 'Yanıt yok' }}</b></span>
              <span class="glass-pill"><span class="d" [class.warn]="a.status === 'WARNING'" [class.bad]="a.status !== 'ONLINE' && a.status !== 'WARNING'"></span>İzleme <b>{{ a.status === 'ONLINE' ? 'Aktif' : a.status === 'WARNING' ? 'Gecikmeli' : 'Kopuk' }}</b></span>
              <span class="glass-pill"><ui-icon name="shield" [size]="14" /> {{ t.sla_tier }}</span>
            </div>
          </div>
          <div class="b-kpis">
            <a class="gk" routerLink="/portal/olaylar">
              <span class="gk-l">Açık sorun</span>
              <span class="gk-v"><ui-count [value]="open().length" /></span>
              <span class="gk-f">@if (mine()) { {{ mine() }} tanesi sizi bekliyor } @else { Hepsi BTC'de }</span>
            </a>
            <div class="gk">
              <span class="gk-l">Zamanında çözüm</span>
              <span class="gk-v"><ui-count [value]="k.sla_compliance_pct" [decimals]="1" prefix="%" /></span>
              <span class="gk-f"><span class="ring" [style.--p]="k.sla_compliance_pct"></span> Hedef %97</span>
            </div>
            <div class="gk">
              <span class="gk-l">Ortalama çözüm</span>
              <span class="gk-v"><ui-count [value]="k.avg_resolution_min" /><small>dk</small></span>
              <span class="gk-f">Son 30 gün</span>
            </div>
          </div>
        </div>
      </section>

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

    /* ---- Durum bandı ---- */
    .band { position: relative; overflow: hidden; border-radius: 28px; color: #fff; isolation: isolate;
      background: linear-gradient(125deg, #0b1f4b 0%, #1c2f7a 48%, #4b3bb3 100%); box-shadow: 0 24px 48px -28px rgba(11,31,75,.7); }
    .band[data-tone=red] { background: linear-gradient(125deg, #0b1f4b 0%, #4a1d4f 55%, #9b2335 100%); }
    .glow { position: absolute; border-radius: 50%; filter: blur(60px); opacity: .55; z-index: -1; }
    .g1 { width: 380px; height: 380px; right: -60px; top: -140px; background: #6d8bff; }
    .g2 { width: 300px; height: 300px; left: 30%; bottom: -200px; background: #8b5cf6; }
    .grid-bg { position: absolute; inset: 0; z-index: -1; opacity: .07;
      background-image: linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px); background-size: 34px 34px;
      mask-image: linear-gradient(90deg, transparent, #000 40%, #000 70%, transparent); }
    .band-in { display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); gap: 28px; padding: 30px 32px; align-items: center; }
    .live { display: inline-flex; align-items: center; gap: 8px; font-size: 12.5px; font-weight: 500; color: rgba(255,255,255,.8); letter-spacing: .01em; }
    .pulse { width: 8px; height: 8px; border-radius: 50%; background: #4ade80; box-shadow: 0 0 0 0 rgba(74,222,128,.6); animation: breathe 2.4s ease-in-out infinite; }
    .band[data-tone=amber] .pulse { background: #fbbf24; box-shadow: 0 0 0 0 rgba(251,191,36,.6); }
    .band[data-tone=red] .pulse { background: #f87171; box-shadow: 0 0 0 0 rgba(248,113,113,.6); }
    @keyframes breathe { 0%, 100% { box-shadow: 0 0 0 0 rgba(255,255,255,.0); transform: scale(1); } 50% { box-shadow: 0 0 0 7px rgba(255,255,255,.08); transform: scale(1.15); } }
    .band h1 { font-family: var(--display); font-size: 30px; font-weight: 700; line-height: 1.2; letter-spacing: -.012em; word-spacing: .06em; margin: 12px 0 8px; }
    .band p { color: rgba(255,255,255,.78); font-size: 15px; line-height: 1.55; max-width: 560px; }
    .checks { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 20px; }
    .glass-pill { display: inline-flex; align-items: center; gap: 7px; height: 32px; padding: 0 14px; border-radius: var(--pill); font-size: 13px; color: rgba(255,255,255,.85);
      background: rgba(255,255,255,.09); border: 1px solid rgba(255,255,255,.16); backdrop-filter: blur(8px); }
    .glass-pill b { color: #fff; font-weight: 600; }
    .glass-pill .d { width: 7px; height: 7px; border-radius: 50%; background: #4ade80; }
    .glass-pill .d.warn { background: #fbbf24; } .glass-pill .d.bad { background: #f87171; }

    .b-kpis { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
    .gk { display: flex; flex-direction: column; gap: 6px; padding: 16px 16px 14px; border-radius: 20px; color: #fff; text-decoration: none;
      background: linear-gradient(180deg, rgba(255,255,255,.14), rgba(255,255,255,.06)); border: 1px solid rgba(255,255,255,.18);
      box-shadow: inset 0 1px 0 rgba(255,255,255,.22); backdrop-filter: blur(10px); transition: transform .2s, background .2s; }
    a.gk:hover { transform: translateY(-2px); background: linear-gradient(180deg, rgba(255,255,255,.2), rgba(255,255,255,.08)); }
    .gk-l { font-size: 12.5px; color: rgba(255,255,255,.72); font-weight: 500; }
    .gk-v { font-family: var(--display); font-size: 34px; font-weight: 700; letter-spacing: -.03em; line-height: 1; font-variant-numeric: tabular-nums; }
    .gk-v small { font-size: 14px; font-weight: 600; margin-left: 3px; color: rgba(255,255,255,.7); }
    .gk-f { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: rgba(255,255,255,.72); }
    .ring { width: 14px; height: 14px; border-radius: 50%; background: conic-gradient(#4ade80 calc(var(--p) * 1%), rgba(255,255,255,.2) 0); -webkit-mask: radial-gradient(circle, transparent 4px, #000 4.5px); mask: radial-gradient(circle, transparent 4px, #000 4.5px); }

    /* ---- Premium kart ---- */
    .pcard { position: relative; background: #fff; border-radius: 24px; box-shadow: var(--shadow-p); border: 1px solid rgba(15,23,41,.05); overflow: hidden; }
    .pcard::before { content: ''; position: absolute; inset: 0 0 auto; height: 1px; background: linear-gradient(90deg, transparent, rgba(109,139,255,.5), transparent); }
    .ph { display: flex; align-items: flex-end; justify-content: space-between; gap: 12px; padding: 20px 24px 12px; }
    .ph h3 { font-family: var(--display); font-size: 17px; font-weight: 700; letter-spacing: -.015em; }
    .ph h3::before { display: none; }
    .phs { display: block; font-size: 12.5px; color: var(--text-3); margin-top: 2px; }
    .more { display: inline-flex; align-items: center; gap: 4px; font-size: 13px; font-weight: 600; color: var(--c-blue); }
    .more:hover { gap: 7px; }
    .duo { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr); gap: 18px; align-items: start; }

    /* Sıralı beliriş */
    .rows li, .feed li { animation: rise .45s cubic-bezier(.2,.7,.2,1) both; animation-delay: calc(var(--i) * 60ms + 120ms); }
    @keyframes rise { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }

    .rows { list-style: none; margin: 0; padding: 0 12px 12px; }
    .row-a { display: flex; align-items: center; gap: 14px; padding: 12px; border-radius: 16px; color: inherit; transition: background .15s; }
    .row-a:hover { background: #f5f8ff; }
    .row-a:hover .rt { color: var(--c-blue-text); }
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
    .fb:hover .ft2 { color: var(--c-blue-text); }
    .ft2 { font-size: 13.5px; font-weight: 600; line-height: 1.45; }
    .fm { font-size: 12px; color: var(--text-3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

    .tot { display: flex; align-items: baseline; gap: 6px; }
    .tot b { font-family: var(--display); font-size: 26px; font-weight: 700; letter-spacing: -.02em; color: var(--c-blue-text); }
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
          if (dataIndex === last) { g.addColorStop(0, '#4b3bb3'); g.addColorStop(1, '#8b7bff'); }
          else { g.addColorStop(0, '#c7d4ff'); g.addColorStop(1, '#e6ecff'); }
          return g;
        },
        hoverBackgroundColor: '#2f5bd3',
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

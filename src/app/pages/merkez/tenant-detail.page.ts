import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { Incident, Tenant } from '../../data/models';
import { plainTitle, tenantHealth } from '../../data/plain';
import { groupSolman, solmanSeverity, solmanTitle } from '../../data/solman';
import { SentinelDataService } from '../../data/sentinel-data.service';
import { CH, axis, chartOpts, fmtMin, statusInfo } from '../../shared/format';
import { ChartComponent } from '../../shared/chart.component';
import { BandComponent } from '../../shared/band.component';
import { IconComponent } from '../../shared/icon.component';

const LV_TONE: Record<string, string> = { ok: 'green', warn: 'amber', crit: 'red' };
const LV_WORD: Record<string, string> = { ok: 'Sorunsuz', warn: 'Uyarı', crit: 'Kritik' };
const SEV_WORD: Record<string, string> = { P1: 'Acil', P2: 'Yüksek', P3: 'Orta', P4: 'Düşük' };
const SEV_TONE: Record<string, string> = { P1: 'red', P2: 'amber', P3: 'gray', P4: 'gray' };
const AGENT_WORD: Record<string, string> = { ONLINE: 'Bağlı', WARNING: 'Gecikmeli', OFFLINE: 'Bağlantı yok' };

/** Canlı izleme: tek müşteri detayı (merkez/izleme/:id, tenant_id). */
@Component({
  selector: 'app-tenant-detail',
  standalone: true,
  imports: [RouterLink, ChartComponent, IconComponent, BandComponent],
  template: `
    <div class="page">
      @if (tenant(); as t) {
        @let h = health(t);
        @let a = t.agent_health;
        @let sapDown = a.sap_rfc_ping === 'FAIL' || a.sap_latency_ms === null;
        @let basis = basisOf(t);

        <!-- Üst bant -->
        <ui-band solo [tone]="lvTone[h.level]" [live]="'Canlı · son sinyal ' + age(a.heartbeat_age_sec) + ' önce'" [title]="t.short_name + ': ' + h.title" [text]="h.detail">
          <a band-top class="back" routerLink="/merkez/izleme"><ui-icon name="chevronLeft" [size]="16" /> Canlı izleme</a>
          <div band-pills class="glass-pills">
            <span class="glass-pill"><span [class]="'dot ' + lvTone[h.level]"></span><b>{{ lvWord[h.level] }}</b></span>
            <span class="glass-pill" [class.hot]="h.level !== 'ok'">Agent: {{ agentWord[a.status] }}</span>
            <span class="glass-pill"><ui-icon name="building" [size]="14" /> {{ t.company_name }}</span>
            <span class="glass-pill mono">{{ t.tenant_id }}</span>
          </div>
        </ui-band>

        <!-- Bilgi kutucukları + karar -->
        <section class="card dfacts">
          <div class="tiles">
            <div class="tile" [class.t-red]="a.status === 'OFFLINE'" [class.t-blue]="a.status !== 'OFFLINE'">
              <span class="ti"><ui-icon name="pulse" [size]="18" /></span>
              <span class="tl">Son sinyal</span><b>{{ age(a.heartbeat_age_sec) }} önce</b>
            </div>
            <div class="tile" [class.t-red]="sapDown" [class.t-teal]="!sapDown">
              <span class="ti"><ui-icon name="gauge" [size]="18" /></span>
              <span class="tl">SAP yanıtı</span><b>{{ sapDown ? 'Yanıt yok' : a.sap_latency_ms + ' ms' }}</b>
            </div>
            <div class="tile t-violet">
              <span class="ti"><ui-icon name="database" [size]="18" /></span>
              <span class="tl">Bekleyen kayıt</span><b>{{ a.sqlite_spool_count }} kayıt</b>
            </div>
            <div class="tile t-peach">
              <span class="ti"><ui-icon name="ticket" [size]="18" /></span>
              <span class="tl">Açık olay</span><b>{{ incs().length ? incs().length + ' olay' : 'Yok' }}</b>
            </div>
          </div>

          <div class="person">
            <span class="av lg navy">{{ initials(basis) }}</span>
            <div class="col grow">
              <span class="xs faint">Basis sorumlusu</span>
              <b>{{ basis }}</b>
              <span class="small muted">{{ t.sla_tier }} · Mesai {{ t.business_hours }}</span>
            </div>
            <div class="acts">
              <button class="btn primary" (click)="notifyBasis(t, basis)"><ui-icon name="send" [size]="16" /> Basis'e haber ver</button>
              <a class="btn" routerLink="/merkez/triage" [queryParams]="{ musteri: t.tenant_id }"><ui-icon name="ticket" [size]="16" /> Olayları aç</a>
              <a class="btn" routerLink="/merkez/alarmlar" [queryParams]="{ musteri: t.tenant_id }"><ui-icon name="siren" [size]="16" /> Sistem alarmları</a>
            </div>
          </div>
        </section>

        <div class="cols">
          <!-- Sol sütun -->
          <div class="colw">
            <section class="card">
              <div class="card-h"><h3>Durum</h3></div>
              <div class="card-b">
                <p class="txt"><b>{{ h.title }}.</b> {{ h.detail }}</p>
                @if (a.warning_reason) { <p class="txt muted mt-1">Agent notu: {{ a.warning_reason }}</p> }
                <div class="chips">
                  <span class="chip"><span class="k">SAP bağlantısı</span> {{ a.sap_rfc_ping === 'OK' ? 'Ayakta' : 'Yanıt yok' }}</span>
                  <span class="chip"><span class="k">Son veri akışı</span> {{ a.last_data_flow }}</span>
                  @if (a.silence_alert) { <span class="chip"><span class="k">Sessizlik</span> Kayıt gelmiyor</span> }
                </div>
              </div>
            </section>

            <section class="card">
              <div class="card-h">
                <h3 class="grow">Agent alarmları</h3>
                <span class="small muted">{{ openAlerts() ? openAlerts() + ' açık' : 'Açık alarm yok' }}</span>
              </div>
              <ul class="ilist">
                @for (al of alerts(); track al.id) {
                  <li>
                    <div class="it row-it" [class.done]="al.acknowledged_by">
                      <span class="body">
                        <span class="lvl"><span [class]="'dot ' + alTone(al.level)"></span>{{ alWord(al.level) }} · {{ al.layer }}</span>
                        <span class="sub">{{ al.message }}</span>
                        @if (al.acknowledged_by) { <span class="meta">{{ al.acknowledged_by }} üstlendi</span> }
                      </span>
                      <span class="side">
                        {{ al.time }}
                        @if (!al.acknowledged_by && al.level !== 'info') { <button class="btn sm mt-1" (click)="ack(al.id)">Üstlen</button> }
                      </span>
                    </div>
                  </li>
                } @empty {
                  <li class="empty-s">Bu müşteri için agent alarmı yok.</li>
                }
              </ul>
            </section>

            <section class="card">
              <div class="card-h"><h3>Teknik bilgiler</h3></div>
              <div class="card-b">
                @let sapv = sapSys(t);
                <div class="kv">
                  <div><div class="k">Müşteri no</div><div class="v mono">{{ t.tenant_id }}</div></div>
                  <div><div class="k">SAP sistemi (SID)</div><div class="v mono">{{ sapv.sid }}</div></div>
                  <div><div class="k">SAP sürümü</div><div class="v">{{ sapv.ver || '—' }}</div></div>
                  <div><div class="k">Agent</div><div class="v mono">{{ a.agent_id }}</div></div>
                  <div><div class="k">Agent sürümü</div><div class="v mono">{{ a.agent_version }}</div></div>
                  <div><div class="k">Son sinyal</div><div class="v mono">{{ hhmm(a.last_heartbeat) }}</div></div>
                  <div><div class="k">SAP RFC ping</div><div class="v mono">{{ a.sap_rfc_ping }}{{ a.sap_latency_ms !== null ? ' · ' + a.sap_latency_ms + ' ms' : '' }}</div></div>
                  <div><div class="k">Yerel kuyruk</div><div class="v">{{ a.sqlite_spool_count }} kayıt · {{ a.sqlite_spool_mb }} MB</div></div>
                  <div><div class="k">Hizmet seviyesi</div><div class="v">{{ t.sla_tier }}</div></div>
                  <div><div class="k">API anahtarı</div><div class="v mono">{{ t.api_key_masked }}</div></div>
                </div>
              </div>
            </section>
          </div>

          <!-- Sağ sütun -->
          <div class="colw">
            <section class="card">
              <div class="card-h"><h3 class="grow">Açık olaylar</h3><span class="small muted">{{ incs().length }}</span></div>
              <ul class="sim">
                @for (i of incs(); track i.incident_id) {
                  <li>
                    <span class="lvl"><span [class]="'dot ' + sevTone[i.severity]"></span>{{ sevWord[i.severity] }}</span>
                    <div class="col grow">
                      <a class="small bold" [routerLink]="['/merkez/triage', i.incident_id]">{{ title(i) }}</a>
                      <span class="xs faint">{{ i.incident_id }} · {{ st(i) }} · {{ fmt(i.sla_remaining_minutes) }} kaldı</span>
                    </div>
                  </li>
                } @empty {
                  <li class="faint small">Açık olay yok.</li>
                }
              </ul>
            </section>

            <section class="card">
              <div class="card-h"><h3 class="grow">Sistem alarmları</h3><span class="small muted">{{ openSys() ? openSys() + ' açık' : 'Açık alarm yok' }}</span></div>
              <ul class="sim">
                @for (g of sys(); track g.root.id) {
                  <li [class.done]="g.root.acknowledged_by">
                    <span class="lvl"><span [class]="'dot ' + sevTone[smSev(g.root)]"></span>{{ sevWord[smSev(g.root)] }}</span>
                    <div class="col grow">
                      <a class="small bold" [routerLink]="['/merkez/alarmlar', g.root.id]">{{ smTitle(g.root) }}</a>
                      <span class="xs faint">{{ g.root.managed_object }} · {{ g.root.mail_count }} e-posta{{ g.children.length ? ' · ' + g.children.length + ' bağlı alarm' : '' }}{{ g.root.acknowledged_by ? ' · ' + g.root.acknowledged_by + ' üstlendi' : '' }}</span>
                    </div>
                  </li>
                } @empty {
                  <li class="faint small">Sistem alarmı yok.</li>
                }
              </ul>
            </section>

            <section class="card">
              <div class="card-h"><h3>Son 7 gün: ham kayıt ve tekil olay</h3></div>
              <div class="card-b">
                <p class="small muted">Son 24 saat: {{ t.kpi_summary.raw_logs_24h }} ham kayıt → {{ t.kpi_summary.deduplicated_incidents_24h }} tekil olay (%{{ t.kpi_summary.noise_reduction_pct }} gürültü azaltma)</p>
                <ui-chart class="mt-1" type="bar" [data]="trendData()" [options]="trendOpts" height="240px" />
              </div>
            </section>
          </div>
        </div>
      } @else {
        <section class="card empty-s">Müşteri bulunamadı.</section>
      }
    </div>
  `,
  styles: [`
    .page { display: flex; flex-direction: column; gap: 16px; }

    .page > ui-band { margin-bottom: 0; }
    ui-band .back { display: flex; width: fit-content; }
    .glass-pill.hot { background: rgba(251,146,60,.28); border-color: rgba(253,186,116,.55); color: #fff; }
    .glass-pill.mono { font-size: 12px; }

    .dfacts { padding: 20px 24px; }
    .tiles { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
    .tile { display: grid; grid-template-columns: 40px minmax(0, 1fr); grid-template-rows: auto auto; column-gap: 12px; align-items: center; padding: 12px 14px; border-radius: var(--r-md); background: var(--tile-soft, var(--surface-2)); }
    .tile .ti { grid-row: 1 / 3; }
    .tile .tl { font-size: 12px; color: var(--text-2); }
    .tile b { font-size: 15px; font-weight: 600; color: var(--tile-text, var(--text)); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .ti { width: 40px; height: 40px; border-radius: 50%; display: grid; place-items: center; background: #fff; color: var(--tile-c, var(--text-2)); }
    .t-blue { --tile-soft: var(--c-blue-soft); --tile-c: var(--c-blue); --tile-text: var(--c-blue-text); }
    .t-teal { --tile-soft: var(--c-teal-soft); --tile-c: var(--c-teal); --tile-text: var(--c-teal-text); }
    .t-violet { --tile-soft: var(--c-violet-soft); --tile-c: var(--c-violet); --tile-text: var(--c-violet-text); }
    .t-peach { --tile-soft: var(--c-peach-soft); --tile-c: var(--c-peach); --tile-text: var(--c-peach); }
    .t-red { --tile-soft: var(--red-soft); --tile-c: var(--red); --tile-text: var(--red-text); }

    .person { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; margin-top: 16px; padding: 14px 16px; border: 1px solid var(--line); border-radius: var(--r-md); background: #fff; }
    .person b { font-size: 15px; }
    .acts { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }

    .cols { display: grid; grid-template-columns: minmax(0, 1.55fr) minmax(0, 1fr); gap: 16px; align-items: start; }
    .colw { display: flex; flex-direction: column; gap: 16px; min-width: 0; }
    .txt { font-size: 14px; line-height: 1.65; }
    .chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 14px; }
    .chip { display: inline-flex; align-items: center; gap: 6px; height: 26px; padding: 0 11px; border-radius: var(--pill); background: var(--surface-2); border: 1px solid var(--line); font-size: 12.5px; }
    .chip .k { color: var(--text-3); }

    .row-it { cursor: default; }
    .row-it .side { display: flex; flex-direction: column; align-items: flex-end; }
    .row-it .sub { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
    .row-it.done .lvl, .row-it.done .sub { color: var(--text-3); }

    .sim { list-style: none; margin: 0; padding: 6px 22px 12px; }
    .sim li { display: flex; gap: 14px; align-items: flex-start; padding: 12px 0; }
    .sim .lvl { flex-shrink: 0; min-width: 72px; }
    .sim li.done a, .sim li.done .lvl { color: var(--text-3); }
    .sim a { color: var(--text); } .sim a:hover { color: var(--c-blue); text-decoration: underline; }

    @media (max-width: 1350px) { .cols { grid-template-columns: minmax(0, 1fr); } }
    @media (max-width: 900px) { .tiles { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  `],
})
export class TenantDetailPage {
  data = inject(SentinelDataService);
  private id = toSignal(inject(ActivatedRoute).paramMap.pipe(map(p => p.get('id'))));
  tick = signal(0);

  constructor() {
    const t = setInterval(() => this.tick.update(x => x + 1), 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(t));
  }

  health = tenantHealth;
  lvTone = LV_TONE;
  lvWord = LV_WORD;
  sevWord = SEV_WORD;
  sevTone = SEV_TONE;
  agentWord = AGENT_WORD;
  title = plainTitle;
  fmt = fmtMin;
  smSev = solmanSeverity;
  smTitle = solmanTitle;
  st = (i: Incident) => statusInfo(i.status).label;
  hhmm = (iso: string) => iso.slice(11, 19);
  alTone = (l: string) => ({ critical: 'red', warning: 'amber' } as Record<string, string>)[l] ?? 'gray';
  alWord = (l: string) => ({ critical: 'Acil', warning: 'Yüksek' } as Record<string, string>)[l] ?? 'Düşük';

  tenant = computed(() => this.data.tenants().find(t => t.tenant_id === this.id()) ?? null);
  incs = computed(() => this.data.incidents()
    .filter(i => i.tenant_id === this.id() && i.status !== 'RESOLVED' && i.status !== 'CLOSED')
    .sort((a, b) => b.priority_score - a.priority_score));
  alerts = computed(() => this.data.alerts().filter(a => a.tenant_id === this.id()));
  openAlerts = computed(() => this.alerts().filter(a => !a.acknowledged_by && a.level !== 'info').length);
  sys = computed(() => groupSolman(this.data.solman()).filter(g => g.root.tenant_id === this.id()));
  openSys = computed(() => this.sys().filter(g => !g.root.acknowledged_by).length);

  trendData = computed(() => {
    const tr = this.tenant()?.trend_7d ?? [];
    return {
      labels: tr.map(p => p.day),
      datasets: [
        { label: 'Ham hata kaydı', data: tr.map(p => p.raw), backgroundColor: CH.navyLight, borderRadius: 4, borderSkipped: false, maxBarThickness: 36, yAxisID: 'y' },
        { label: 'Tekil olay', data: tr.map(p => p.unique), backgroundColor: CH.gold, borderRadius: 4, borderSkipped: false, maxBarThickness: 36, yAxisID: 'y1' },
      ],
    };
  });
  trendOpts = chartOpts({
    scales: { x: axis(undefined, false), y: { ...axis('Ham kayıt'), position: 'left' }, y1: { ...axis('Tekil olay', false), position: 'right' } },
  });

  /** 'PRD (S/4HANA 2023 FPS01)' → SID + sürüm */
  sapSys(t: Tenant) {
    const m = /^(\S+)\s*(?:\((.*)\))?/.exec(t.sap_system_id);
    return { sid: m?.[1] ?? t.sap_system_id, ver: m?.[2] ?? '' };
  }
  initials(n: string) { return n.split(/\s+/).filter(w => /^\p{L}/u.test(w)).slice(0, 2).map(w => w[0]).join('').toLocaleUpperCase('tr'); }
  age(sec: number) {
    const s = sec + (sec > 60 ? this.tick() : this.tick() % 45);
    return s < 60 ? `${s} sn` : `${Math.floor(s / 60)} dk ${s % 60} sn`;
  }
  ack(id: string) { this.data.acknowledgeAlert(id, 'Deniz Koç'); this.data.notify('Alarm üstlenildi.'); }
  basisOf(t: Tenant): string { return t.consultants['BASIS'] ? t.consultants['BASIS'].primary : 'Basis ekibi'; }
  notifyBasis(t: Tenant, who: string) {
    this.data.notify(`${who} ve ${t.short_name} Basis ekibi bilgilendirildi.`, 'success', 'Haber verildi');
  }
}

import { Location, NgTemplateOutlet } from '@angular/common';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Incident, Tenant } from '../../data/models';
import { plainTitle, tenantHealth } from '../../data/plain';
import { SolmanGroup, groupSolman, solmanCount, solmanSeverity, solmanTitle } from '../../data/solman';
import { SentinelDataService } from '../../data/sentinel-data.service';
import { GroupByComponent } from '../../shared/group-by.component';
import { groupRows, toggled } from '../../shared/grouping';
import { LiveService } from '../../data/live.service';
import { liveRow } from '../../data/metrics';
import { LiveToggleComponent } from '../../shared/live-toggle.component';
import { SystemCardComponent } from '../../shared/system-card.component';
import { KpisComponent } from '../../shared/kpis.component';
import { ENVS, SystemRow, metricTone } from '../../data/systems';
import { ChartComponent } from '../../shared/chart.component';
import { DrawerComponent } from '../../shared/drawer.component';
import { CH, axis, chartOpts, fmtMin, statusInfo } from '../../shared/format';
import { IconComponent } from '../../shared/icon.component';

type F = 'all' | 'crit' | 'warn' | 'ok';

const LV_TONE: Record<string, string> = { ok: 'green', warn: 'amber', crit: 'red' };
const LV_WORD: Record<string, string> = { ok: 'Sorunsuz', warn: 'Uyarı', crit: 'Kritik' };
const SEV_WORD: Record<string, string> = { P1: 'Acil', P2: 'Yüksek', P3: 'Orta', P4: 'Düşük' };
const SEV_TONE: Record<string, string> = { P1: 'red', P2: 'amber', P3: 'gray', P4: 'gray' };
const AGENT_WORD: Record<string, string> = { ONLINE: 'Bağlı', WARNING: 'Gecikmeli', OFFLINE: 'Bağlantı yok' };

/**
 * Canlı izleme: her SAP sistemi (PRD / QAS / DEV) bir satır. İstenirse müşteri kartları görünümüne geçilir
 * (öncelikli alarm ve olay, hızlı işlemler). Satıra ya da karta basınca müşteri detayı sağ panelde açılır (?musteri=ID).
 */
@Component({
  selector: 'app-monitor',
  standalone: true,
  imports: [FormsModule, RouterLink, NgTemplateOutlet, IconComponent, DrawerComponent, ChartComponent, KpisComponent, GroupByComponent, SystemCardComponent, LiveToggleComponent],
  template: `
    <div class="page dense">
      <ui-kpis [tenant]="tenant()" [env]="env()" (pick)="resetFilters()" />
      <section class="card">
        <div class="toolbar dt-bar">
          @if (view() === 'table') {
            <ui-group-by [options]="groupOpts" [value]="group()" (valueChange)="setGroup($event)" [(desc)]="desc" [closed]="!!groups().length && shut().size >= groups().length" (all)="toggleAll()" />
          }
          <select class="select sm" aria-label="Müşteri" [ngModel]="tenant()" (ngModelChange)="tenant.set($event)">
            <option value="">Tüm müşteriler</option>
            @if (data.canFocus()) {
              <option value="@ekip">Sadece ekibim</option>
              @if (data.scope().direct.size) { <option value="@ozel">Özel yetkililerim</option> }
            }
            @for (t of data.tenants(); track t.tenant_id) { <option [value]="t.tenant_id">{{ t.short_name }}</option> }
          </select>
          <select class="select sm" aria-label="Ortam" [ngModel]="env()" (ngModelChange)="env.set($event)">
            <option value="">Tüm ortamlar</option>
            @for (e of envs; track e) { <option [value]="e">{{ e }}</option> }
          </select>
          <select class="select sm" aria-label="Durum" [ngModel]="filter()" (ngModelChange)="filter.set($event)">
            @for (f of filters; track f.key) { <option [value]="f.key">{{ f.label }} ({{ cnt(f.key) }})</option> }
          </select>
          <select class="select sm" aria-label="Görünüm" [ngModel]="view()" (ngModelChange)="view.set($event)"><option value="systems">Sistem kartları</option><option value="table">Tablo</option><option value="cards">Müşteri özeti</option></select>
          <ui-live-toggle />
          <span class="grow"></span>
          <label class="search"><ui-icon name="search" [size]="14" /><input class="input sm" placeholder="Müşteri, SID ara…" aria-label="Ara" [ngModel]="q()" (ngModelChange)="q.set($event)"></label>
        </div>
        @if (view() === 'table') {
          <div class="tbl-wrap">
          <table class="dt">
            <thead><tr><th>Müşteri / SID</th><th>Ortam</th><th>Agent</th><th>SAP</th><th>Genel durum</th><th>CPU</th><th>Bellek</th><th>Disk</th><th>Bekleyen kayıt</th></tr></thead>
            <tbody>
              @for (g of groups(); track g.key) {
                @if (g.key) {
                  <tr class="grp" (click)="toggle(g.key)">
                    <td colspan="9"><button type="button" [attr.aria-expanded]="!shut().has(g.key)"><ui-icon [name]="shut().has(g.key) ? 'chevronRight' : 'chevronDown'" [size]="16" /> <span class="gl">{{ groupLabel() }}:</span> <b>{{ g.key }}</b> <span class="gn">{{ g.rows.length }}</span></button></td>
                  </tr>
                }
                @if (!shut().has(g.key)) {
                  @for (r of g.rows; track r.tenant_id + r.sid) {
                    <tr class="rw" tabindex="0" [class.on]="sel() === r.tenant_id" (click)="openT(r.tenant_id)" (keydown.enter)="openT(r.tenant_id)">
                      <td><span class="t1">{{ r.tenant.short_name }}</span><span class="t2"><span class="mono">{{ r.sid }}</span> · {{ r.product }}</span></td>
                      <td><span class="tag sm outline">{{ r.env }}</span></td>
                      <td><span [class]="'tag sm ' + agentTone[r.agent]">{{ agentWord[r.agent] }}</span></td>
                      <td><span [class]="'tag sm ' + sapTone[r.sap]">{{ sapWord[r.sap] }}</span></td>
                      <td><span class="lvl"><span [class]="'dot ' + lvTone[r.level]"></span>{{ lvWord[r.level] }}</span></td>
                      @let v = now(r);
                      @for (m of [v.cpu, v.mem, v.disk]; track $index) {
                        <td><span class="mt"><span>%{{ m }}</span><span class="mb"><i [style.width.%]="m" [attr.data-t]="mTone(m)"></i></span></span></td>
                      }
                      <td>{{ r.backlog }}</td>
                    </tr>
                  }
                }
              }
              @if (!rows().length) { <tr><td colspan="9" class="empty-s">Bu filtrede sistem yok.</td></tr> }
            </tbody>
          </table>
          </div>
        } @else if (view() === 'systems') {
          <div class="sgs">
            @for (t of cardTenants(); track t.tenant_id) {
              <section>
                <header><h3>{{ t.short_name }}</h3><span class="small muted">{{ t.sla_tier }}</span><span class="grow"></span><button type="button" class="lnk" (click)="openT(t.tenant_id)">Müşteri ayrıntısı <ui-icon name="arrowRight" [size]="13" /></button></header>
                <div class="scs" [attr.data-n]="rowsOf(t.tenant_id).length">@for (r of rowsOf(t.tenant_id); track r.sid) { <ui-system-card staff [r]="r" [on]="sel() === r.tenant_id" (pick)="openT(r.tenant_id)" /> }</div>
              </section>
            } @empty { <p class="empty-s">Bu filtrede sistem yok.</p> }
          </div>
        } @else {
          <ul class="ilist">
            @for (t of cardTenants(); track t.tenant_id) {
              @let h = health(t);
              @let a = t.agent_health;
              @let sa = sysAlarms(t.tenant_id);
              @let ic = incsOf(t.tenant_id);
              <li>
                <div class="it rc" role="button" tabindex="0" [class.on]="sel() === t.tenant_id" (click)="openT(t.tenant_id)" (keydown.enter)="openT(t.tenant_id)">
                  <span class="lvl"><span [class]="'dot ' + lvTone[h.level]"></span>{{ lvWord[h.level] }}</span>
                  <span class="body">
                    <span class="ttl">{{ t.short_name }}</span>
                    <span class="sub">{{ h.title }} · {{ h.detail }}</span>
                    <span class="meta">
                      <span>Agent: {{ agentWord[a.status] }}</span>
                      <span>SAP {{ a.sap_latency_ms === null || a.sap_rfc_ping === 'FAIL' ? 'yanıt yok' : a.sap_latency_ms + ' ms' }}</span>
                      <span>{{ a.sqlite_spool_count }} bekleyen kayıt</span>
                      @if (notesOf(t.tenant_id).length) { <span>{{ notesOf(t.tenant_id).length }} not</span> }
                    </span>

                    <span class="rc-ai">
                      @if (sa[0]; as g) {
                        <div class="pr">
                          <span class="ic"><ui-icon name="siren" [size]="15" /></span>
                          <span class="tx"><b>ÖNCELİKLİ SİSTEM ALARMI · {{ up(sevWord[smSev(g.root)]) }}{{ sa.length > 1 ? ' · +' + (sa.length - 1) + ' DAHA' : '' }}</b><span>{{ smTitle(g.root) }}{{ g.children.length ? ' (' + g.children.length + ' bağlı alarm)' : '' }}</span></span>
                        </div>
                      } @else {
                        <div class="pr calm">
                          <span class="ic"><ui-icon name="checkCircle" [size]="15" /></span>
                          <span class="tx"><b>SİSTEM ALARMI YOK</b><span>SolMan'den açık alarm gelmedi.</span></span>
                        </div>
                      }
                      @if (ic[0]; as i) {
                        <div class="po">
                          <span class="ic"><ui-icon name="ticket" [size]="15" /></span>
                          <span class="tx"><b>ÖNCELİKLİ OLAY · {{ up(sevWord[i.severity]) }}{{ ic.length > 1 ? ' · +' + (ic.length - 1) + ' DAHA' : '' }}</b><span>{{ title(i) }} · {{ fmt(i.sla_remaining_minutes) }} kaldı</span></span>
                        </div>
                      } @else {
                        <div class="pr calm">
                          <span class="ic"><ui-icon name="checkCircle" [size]="15" /></span>
                          <span class="tx"><b>AÇIK OLAY YOK</b><span>Bekleyen iş yok.</span></span>
                        </div>
                      }
                    </span>

                    <ng-container *ngTemplateOutlet="acts; context: { $implicit: t }" />
                  </span>
                  <span class="side" [class.t-red]="a.status === 'OFFLINE'">{{ age(a.heartbeat_age_sec) }} önce</span>
                </div>
              </li>
            } @empty {
              <li class="empty-s">Bu filtrede müşteri yok.</li>
            }
          </ul>
        }
      </section>
    </div>

    <!-- Hızlı işlemler -->
    <ng-template #acts let-t>
      @let oa = openAgentAlerts(t.tenant_id);
      <span class="rc-acts" (click)="$event.stopPropagation()" (keydown.enter)="$event.stopPropagation()">
        <button class="pbtn" [class.pri]="health(t).level !== 'ok'" type="button" (click)="notifyBasis(t)"><ui-icon name="send" [size]="14" /> Basis'e haber ver</button>
        <button class="pbtn" type="button" (click)="noteFor.set(noteFor() === t.tenant_id ? null : t.tenant_id)"><ui-icon name="message" [size]="14" /> Not ekle</button>
        @if (oa.length) {
          <button class="pbtn ok" type="button" (click)="ackAll(t)"><ui-icon name="check" [size]="14" /> {{ oa.length }} agent alarmını üstlen</button>
        }
      </span>
      @if (noteFor() === t.tenant_id) {
        <span class="rc-note" (click)="$event.stopPropagation()" (keydown.enter)="$event.stopPropagation()">
          <input class="input" [(ngModel)]="draft" (keydown.enter)="addNote(t)" placeholder="Notunuzu yazın…" aria-label="Not">
          <button class="btn sm primary" [disabled]="!draft.trim()" (click)="addNote(t)">Kaydet</button>
          <button class="btn sm ghost" (click)="noteFor.set(null)">Vazgeç</button>
        </span>
      }
    </ng-template>

    <!-- Müşteri paneli -->
    <ui-drawer [open]="!!cur()" label="Müşteri detayı" (closed)="openT(null)">
      @if (cur(); as t) {
        @let h = health(t);
        @let a = t.agent_health;
        @let sapDown = a.sap_rfc_ping === 'FAIL' || a.sap_latency_ms === null;
        @let sv = sapSys(t);
        <header class="dw-head" [class.red]="h.level === 'crit'" [class.amber]="h.level === 'warn'">
          <div class="glass-pills">
            <span class="glass-pill"><span [class]="'dot ' + lvTone[h.level]"></span><b>{{ lvWord[h.level] }}</b></span>
            <span class="glass-pill" [class.hot]="a.status !== 'ONLINE'">Agent: {{ agentWord[a.status] }}</span>
            <span class="glass-pill mono">{{ sv.sid }}</span>
            <span class="glass-pill mono">{{ t.tenant_id }}</span>
          </div>
          <h2>{{ t.company_name }}</h2>
          <p><b>{{ h.title }}.</b> {{ h.detail }}</p>
        </header>
        <div class="dw-acts"><ng-container *ngTemplateOutlet="acts; context: { $implicit: t }" /><button class="pbtn portal" type="button" (click)="viewPortal(t)"><ui-icon name="eye" [size]="14" /> Müşteri gözüyle bak</button></div>

        <div class="dw-b">
          <div class="dw-facts">
            <div [class.bad]="a.status === 'OFFLINE'"><span>Son sinyal</span><b>{{ age(a.heartbeat_age_sec) }} önce</b></div>
            <div [class.bad]="sapDown"><span>SAP yanıtı</span><b>{{ sapDown ? 'Yanıt yok' : a.sap_latency_ms + ' ms' }}</b></div>
            <div [class.bad]="a.sqlite_spool_count >= 250"><span>Bekleyen kayıt</span><b>{{ a.sqlite_spool_count }}</b></div>
            <div [class.bad]="a.silence_alert"><span>Son veri</span><b>{{ a.last_data_flow }}</b></div>
          </div>

          <section class="dw-sec">
            <h4><ui-icon name="server" [size]="15" /> SAP sistemleri</h4>
            <ul class="sysl">
              @for (r of systemsOf(t.tenant_id); track r.sid) {
                <li><span [class]="'dot ' + lvTone[r.level]"></span><b class="mono">{{ r.sid }}</b><span class="tag sm outline">{{ r.env }}</span><span class="grow"></span>
                  <span class="sm-m" [attr.data-t]="mTone(now(r).cpu)">CPU <b>%{{ now(r).cpu }}</b></span>
                  <span class="sm-m" [attr.data-t]="mTone(now(r).mem)">Bellek <b>%{{ now(r).mem }}</b></span>
                  <span class="sm-m" [attr.data-t]="mTone(r.disk)">Disk <b>%{{ r.disk }}</b></span>
                </li>
              }
            </ul>
          </section>

          <section class="dw-sec">
            <h4><ui-icon name="zap" [size]="15" /> Öncelikli işler <span class="grow"></span><span class="small muted">{{ sysAlarms(t.tenant_id).length }} alarm · {{ incsOf(t.tenant_id).length }} olay</span></h4>
            <ul class="dw-links">
              @for (g of sysAlarms(t.tenant_id); track g.root.id) {
                <li><a routerLink="/merkez/alarmlar" [queryParams]="{ alarm: g.root.id }">
                  <span class="lvl"><span [class]="'dot ' + sevTone[smSev(g.root)]"></span>{{ sevWord[smSev(g.root)] }}</span>
                  <span class="grow"><span class="xs faint">Sistem alarmı · {{ smCount(g.root) }}{{ g.children.length ? ' · ' + g.children.length + ' bağlı alarm' : '' }}</span><b>{{ smTitle(g.root) }}</b></span>
                  <ui-icon name="arrowRight" [size]="15" />
                </a></li>
              }
              @for (i of incsOf(t.tenant_id); track i.incident_id) {
                <li><a routerLink="/merkez/triage" [queryParams]="{ olay: i.incident_id }">
                  <span class="lvl"><span [class]="'dot ' + sevTone[i.severity]"></span>{{ sevWord[i.severity] }}</span>
                  <span class="grow"><span class="xs faint">Olay · {{ st(i) }} · {{ fmt(i.sla_remaining_minutes) }} kaldı</span><b>{{ title(i) }}</b></span>
                  <ui-icon name="arrowRight" [size]="15" />
                </a></li>
              }
              @if (!sysAlarms(t.tenant_id).length && !incsOf(t.tenant_id).length) { <li class="faint small">Açık alarm ya da olay yok.</li> }
            </ul>
          </section>

          <section class="dw-sec">
            <h4><ui-icon name="activity" [size]="15" /> Agent alarmları</h4>
            <ul class="dw-links">
              @for (al of agentAlerts(t.tenant_id); track al.id) {
                <li><div class="arow" [class.done]="al.acknowledged_by">
                  <span class="lvl"><span [class]="'dot ' + alTone(al.level)"></span>{{ alWord(al.level) }}</span>
                  <span class="grow"><span class="xs faint">{{ al.layer }} · {{ al.time }}{{ al.acknowledged_by ? ' · ' + al.acknowledged_by + ' üstlendi' : '' }}</span><span class="small">{{ al.message }}</span></span>
                  @if (!al.acknowledged_by && al.level !== 'info') { <button class="btn sm" (click)="ack(al.id)">Üstlen</button> }
                </div></li>
              } @empty { <li class="faint small">Agent alarmı yok.</li> }
            </ul>
          </section>

          <section class="dw-sec">
            <h4><ui-icon name="message" [size]="15" /> Notlar</h4>
            <ol class="tl2">
              @for (n of notesOf(t.tenant_id); track $index) {
                <li data-k="note"><span class="td"></span><span class="col"><span>{{ n.text }}</span><span class="xs faint">{{ n.time }} · {{ n.who }}</span></span></li>
              } @empty { <li class="faint small">Henüz not yok.</li> }
            </ol>
          </section>

          <section class="dw-sec">
            <h4><ui-icon name="chart" [size]="15" /> Son 7 gün: ham kayıt ve tekil olay</h4>
            <p class="small muted">Son 24 saat: {{ t.kpi_summary.raw_logs_24h }} ham kayıt → {{ t.kpi_summary.deduplicated_incidents_24h }} tekil olay (%{{ t.kpi_summary.noise_reduction_pct }} gürültü azaltma)</p>
            <ui-chart class="mt-1" type="bar" [data]="trendData()" [options]="trendOpts" height="200px" />
          </section>

          <section class="dw-sec">
            <h4><ui-icon name="terminal" [size]="15" /> Teknik bilgiler</h4>
            <div class="kv">
              <div><div class="k">SAP sistemi</div><div class="v mono">{{ sv.sid }}{{ sv.ver ? ' · ' + sv.ver : '' }}</div></div>
              <div><div class="k">Basis sorumlusu</div><div class="v">{{ basisOf(t) }}</div></div>
              <div><div class="k">Agent</div><div class="v mono">{{ a.agent_id }} · v{{ a.agent_version }}</div></div>
              <div><div class="k">SAP RFC ping</div><div class="v mono">{{ a.sap_rfc_ping }}{{ a.sap_latency_ms !== null ? ' · ' + a.sap_latency_ms + ' ms' : '' }}</div></div>
              <div><div class="k">Yerel kuyruk</div><div class="v">{{ a.sqlite_spool_count }} kayıt · {{ a.sqlite_spool_mb }} MB</div></div>
              <div><div class="k">Hizmet · mesai</div><div class="v">{{ t.sla_tier }} · {{ t.business_hours }}</div></div>
              <div><div class="k">API anahtarı</div><div class="v mono">{{ t.api_key_masked }}</div></div>
              @if (a.warning_reason) { <div><div class="k">Agent notu</div><div class="v">{{ a.warning_reason }}</div></div> }
            </div>
          </section>
        </div>
      }
    </ui-drawer>
  `,
  styles: [`
    .portal { margin-left: auto; }
    .sgs { display: flex; flex-direction: column; gap: 26px; padding: 14px 20px 22px; } .sgs header { display: flex; align-items: baseline; gap: 10px; padding: 0 4px 10px; } .sgs h3 { font-family: var(--display); font-size: 17px; font-weight: 700; } .sgs .grow { flex: 1; }
    .dw-acts .rc-acts { margin-top: 0; }
    .sysl { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
    .sysl li { display: flex; align-items: center; gap: 10px; padding: 9px 12px; border-radius: 14px; background: var(--surface-2); font-size: 12.5px; }
    .sm-m { color: var(--text-3); white-space: nowrap; } .sm-m b { color: var(--text); font-weight: 600; }
    .sm-m[data-t=amber] b { color: var(--amber-text); } .sm-m[data-t=red] b { color: var(--red-text); }
    .ilist .sub { display: -webkit-box; -webkit-line-clamp: 1; -webkit-box-orient: vertical; overflow: hidden; }
    .side.t-red { color: var(--red-text); }
    .arow { display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-radius: 14px; border: 1px solid var(--line); background: var(--surface); font-size: 13.5px; }
    .arow .grow { flex: 1; min-width: 0; display: flex; flex-direction: column; }
    .arow.done { opacity: .6; }
  `],
})
export class MonitorPage {
  data = inject(SentinelDataService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private location = inject(Location);
  private live = inject(LiveService);
  tick = signal(0);

  filters: { key: F; label: string }[] = [
    { key: 'all', label: 'Tüm durumlar' }, { key: 'crit', label: 'Kritik' }, { key: 'warn', label: 'Uyarı' }, { key: 'ok', label: 'Sorunsuz' },
  ];
  filter = signal<F>('all');
  q = signal('');
  tenant = signal(this.route.snapshot.queryParamMap.get('firma') ?? '');
  env = signal(this.route.snapshot.queryParamMap.get('ortam') ?? '');
  view = signal<'systems' | 'table' | 'cards'>(this.data.systemRows().length <= 24 ? 'systems' : 'table');
  envs = ENVS;
  groupOpts = [{ key: 'customer', label: 'Müşteri' }, { key: 'env', label: 'Ortam' }];
  agentTone: Record<string, string> = { ONLINE: 'green', WARNING: 'amber', OFFLINE: 'red' };
  sapTone: Record<string, string> = { up: 'green', down: 'red', unknown: 'gray' };
  sapWord: Record<string, string> = { up: 'Çalışıyor', down: 'Yanıt yok', unknown: 'Bilinmiyor' };
  mTone = metricTone;
  sel = signal<string | null>(this.route.snapshot.queryParamMap.get('musteri'));
  noteFor = signal<string | null>(null);
  draft = '';

  constructor() {
    const id = setInterval(() => this.tick.update(t => t + 1), 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(id));
  }

  health = tenantHealth;
  up = (s: string) => s.toLocaleUpperCase('tr');
  lvTone = LV_TONE;
  lvWord = LV_WORD;
  sevWord = SEV_WORD;
  sevTone = SEV_TONE;
  agentWord = AGENT_WORD;
  title = plainTitle;
  fmt = fmtMin;
  smSev = solmanSeverity;
  smTitle = solmanTitle;
  smCount = solmanCount;
  st = (i: Incident) => statusInfo(i.status).label;
  alTone = (l: string) => ({ critical: 'red', warning: 'amber' } as Record<string, string>)[l] ?? 'gray';
  alWord = (l: string) => ({ critical: 'Acil', warning: 'Yüksek' } as Record<string, string>)[l] ?? 'Düşük';

  private base = computed(() => {
    const q = this.q().trim().toLocaleLowerCase('tr');
    return this.data.systemRows().filter(r => (this.data.inTenant(this.tenant(), r.tenant_id)) && (!this.env() || r.env === this.env())
      && (!q || `${r.tenant.short_name} ${r.tenant.company_name} ${r.sid} ${r.product} ${r.tenant_id}`.toLocaleLowerCase('tr').includes(q)));
  });
  cnt(f: F) { return this.base().filter(r => f === 'all' || r.level === f).length; }
  rows = computed(() => {
    const o: Record<string, number> = { crit: 0, warn: 1, ok: 2 };
    const f = this.filter();
    return this.base().filter(r => f === 'all' || r.level === f)
      .sort((a, b) => o[a.level] - o[b.level] || ENVS.indexOf(a.env) - ENVS.indexOf(b.env) || b.backlog - a.backlog);
  });
  groups = computed(() => {
    const by = this.group();
    return groupRows(this.rows(), by === 'customer' ? (r: SystemRow) => r.tenant.short_name : by === 'env' ? (r: SystemRow) => r.env : null, this.desc());
  });
  /** Kart görünümü: filtreye uyan sistemi olan müşteriler */
  cardTenants = computed(() => [...new Map(this.rows().map(r => [r.tenant_id, r.tenant] as const)).values()]);
  rowsOf(id: string) { return this.rows().filter(r => r.tenant_id === id).sort((a, b) => ENVS.indexOf(a.env) - ENVS.indexOf(b.env)); }
  systemsOf(id: string) { return this.data.systemRows().filter(r => r.tenant_id === id); }
  resetFilters() { this.filter.set('all'); this.q.set(''); }
  /** Satırın o anki canlı ölçümü */
  now(r: SystemRow) { return liveRow(r, this.live.now()); }
  viewPortal(t: Tenant) { this.data.currentTenantId.set(t.tenant_id); this.router.navigateByUrl('/portal/izleme'); }

  /* ---- Gruplama ---- */
  group = signal('');
  desc = signal(false);
  shut = signal<Set<string>>(new Set());
  groupLabel = computed(() => this.groupOpts.find(o => o.key === this.group())?.label ?? '');
  setGroup(k: string) { this.group.set(k); this.shut.set(new Set()); }
  toggleAll() { const k = this.groups().map(g => g.key); this.shut.set(new Set(this.shut().size >= k.length ? [] : k)); }
  toggle(k: string) { this.shut.update(s => toggled(s, k)); }

  cur = computed(() => this.data.tenants().find(t => t.tenant_id === this.sel()) ?? null);

  /** Müşterinin açık sistem alarmı grupları (en acili başta) */
  sysAlarms(id: string): SolmanGroup[] { return groupSolman(this.data.solman()).filter(g => g.root.tenant_id === id && !g.root.acknowledged_by && !g.root.closed); }
  /** Müşterinin açık olayları (öncelik puanına göre) */
  incsOf(id: string) {
    return this.data.incidents().filter(i => i.tenant_id === id && i.status !== 'RESOLVED' && i.status !== 'CLOSED')
      .sort((a, b) => b.priority_score - a.priority_score);
  }
  agentAlerts(id: string) { return this.data.alerts().filter(a => a.tenant_id === id); }
  openAgentAlerts(id: string) { return this.agentAlerts(id).filter(a => !a.acknowledged_by && a.level !== 'info'); }
  notesOf(id: string) { return this.data.tenantNotes()[id] ?? []; }

  trendData = computed(() => {
    const tr = this.cur()?.trend_7d ?? [];
    return {
      labels: tr.map(p => p.day),
      datasets: [
        { label: 'Ham hata kaydı', data: tr.map(p => p.raw), backgroundColor: CH.navyLight, borderRadius: 4, borderSkipped: false, maxBarThickness: 30, yAxisID: 'y' },
        { label: 'Tekil olay', data: tr.map(p => p.unique), backgroundColor: CH.gold, borderRadius: 4, borderSkipped: false, maxBarThickness: 30, yAxisID: 'y1' },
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
  basisOf(t: Tenant) { return t.consultants['BASIS']?.primary ?? 'Basis ekibi'; }
  age(sec: number) {
    const s = sec + (sec > 60 ? this.tick() : this.tick() % 45);
    return s < 60 ? `${s} sn` : `${Math.floor(s / 60)} dk ${s % 60} sn`;
  }

  openT(id: string | null) {
    this.sel.set(id);
    this.noteFor.set(null);
    this.location.replaceState(this.router.serializeUrl(this.router.createUrlTree([], { relativeTo: this.route, queryParams: { musteri: id } })));
  }
  notifyBasis(t: Tenant) {
    this.data.noteTenant(t.tenant_id, this.data.me(), `${this.basisOf(t)} ve müşteri Basis ekibine haber verildi.`);
    this.data.notify(`${this.basisOf(t)} ve ${t.short_name} Basis ekibi bilgilendirildi.`, 'success', 'Haber verildi');
  }
  addNote(t: Tenant) {
    const x = this.draft.trim();
    if (!x) return;
    this.data.noteTenant(t.tenant_id, this.data.me(), x);
    this.draft = '';
    this.noteFor.set(null);
    this.data.notify('Not eklendi.');
  }
  ack(id: string) { this.data.acknowledgeAlert(id, this.data.me()); this.data.notify('Alarm üstlenildi.'); }
  ackAll(t: Tenant) {
    const list = this.openAgentAlerts(t.tenant_id);
    list.forEach(a => this.data.acknowledgeAlert(a.id, this.data.me()));
    this.data.notify(`${list.length} agent alarmı üstlenildi.`);
  }
}

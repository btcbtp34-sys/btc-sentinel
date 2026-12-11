import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { IconComponent } from '../shared/icon.component';
import { BandComponent } from '../shared/band.component';
import { CountComponent } from '../shared/count.component';
import { ChartComponent } from '../shared/chart.component';
import { RingsComponent } from '../shared/rings.component';
import { SentinelDataService } from '../data/sentinel-data.service';
import { plainTitle, tenantHealth } from '../data/plain';
import { openCriticalRoots, solmanSeverity, solmanTitle } from '../data/solman';
import { axis, chartOpts } from '../shared/format';
import { GeneralTicket, GtItem, buildGeneralTickets } from '../data/general-tickets';

interface Attn { kind: 'olay' | 'alarm' | 'baglanti'; sev: string; title: string; sub: string; link: any[]; }

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [FormsModule, BandComponent, RouterLink, IconComponent, CountComponent, ChartComponent, RingsComponent],
  template: `
    <div class="page">
      <ui-band [tone]="tone()" [live]="greeting()" [title]="headline()" [text]="subline()">
        <div band-side class="kstrip">
          <a class="ks" routerLink="/merkez/triage">
            <span class="ks-l">Atama bekleyen</span>
            <span class="ks-v"><ui-count [value]="waiting().length" /><small>olay</small></span>
            <span class="ks-f"><i [attr.data-s]="waiting().length ? 'warn' : 'ok'"></i>{{ waiting().length ? 'Danışman atanmadı' : 'Hepsi atandı' }}</span>
          </a>
          <a class="ks" routerLink="/merkez/alarmlar">
            <span class="ks-l">Acil sistem alarmı</span>
            <span class="ks-v"><ui-count [value]="roots().length" /></span>
            <span class="ks-f"><i [attr.data-s]="roots().length ? 'bad' : 'ok'"></i>{{ roots().length ? 'Kimse üstlenmedi' : 'Açık alarm yok' }}</span>
          </a>
        </div>
      </ui-band>

      <div class="duo">
        <!-- Dikkat isteyenler -->
        <section class="card">
          <div class="card-h"><h3>Şu an dikkat isteyenler</h3><span class="cnt">{{ totalAttn() }}</span></div>
          @if (attention().length) {
            <ul class="att">
              @for (a of attention(); track $index) {
                <li [style.animation-delay.ms]="$index * 50">
                  <a [routerLink]="a.link">
                    <span class="sev" [attr.data-s]="a.sev"><ui-icon [name]="a.kind === 'olay' ? 'alert' : a.kind === 'alarm' ? 'siren' : 'zap'" [size]="16" /></span>
                    <span class="ab"><b>{{ a.title }}</b><small>{{ a.sub }}</small></span>
                    <span class="tag" [attr.data-s]="a.sev">{{ a.kind === 'olay' ? 'Olay' : a.kind === 'alarm' ? 'Alarm' : 'Bağlantı' }}</span>
                    <ui-icon class="go" name="chevronRight" [size]="16" />
                  </a>
                </li>
              }
            </ul>
          } @else {
            <div class="calm"><ui-icon name="check" [size]="20" /> Bekleyen bir iş yok. Her şey kontrol altında.</div>
          }
        </section>

        <!-- Genel sağlık: iç içe halkalar -->
        <section class="card">
          <div class="card-h"><h3>Genel sağlık</h3><span class="muted">Tüm müşteriler</span></div>
          <div class="rings-b"><ui-rings [rings]="rings()" centerLabel="zamanında çözüm" /></div>
        </section>
      </div>

      <div class="trio">
        <!-- Müşteri sağlığı -->
        <section class="card">
          <div class="card-h"><h3>Müşteriler</h3><a class="more" routerLink="/merkez/izleme">Canlı izleme <ui-icon name="arrowRight" [size]="13" /></a></div>
          <ul class="tn">
            @for (t of tenants(); track t.id) {
              <li>
                <a [routerLink]="['/merkez/izleme', t.id]">
                  <span class="hd" [attr.data-l]="t.level"></span>
                  <span class="ab"><b>{{ t.name }}</b><small>{{ t.state }}</small></span>
                  <span class="oc" [class.zero]="!t.open">{{ t.open }} <small>açık</small></span>
                </a>
              </li>
            }
          </ul>
        </section>

        <!-- Ekip yükü -->
        <section class="card">
          <div class="card-h"><h3>Ekip yükü</h3><span class="muted">En yoğun 5 / {{ data.consultants().length }} danışman</span></div>
          <ul class="team">
            @for (c of team(); track c.name) {
              <li>
                <span class="av" [attr.data-l]="c.tone">{{ initials(c.name) }}</span>
                <span class="ab"><b>{{ c.name }}</b><small>{{ c.role }}</small></span>
                <span class="load"><span class="bar"><i [attr.data-l]="c.tone" [style.width.%]="c.pct"></i></span><small>{{ c.active }}/{{ c.capacity }}</small></span>
              </li>
            }
          </ul>
        </section>

        <!-- Haftalık trend -->
        <section class="card">
          <div class="card-h">
            <h3>Son 7 gün</h3>
            <span class="tot"><b><ui-count [value]="weekRaw()" /></b> kayıt → <b><ui-count [value]="weekUnique()" /></b> olay</span>
          </div>
          <div class="chart-b"><ui-chart type="bar" [data]="trend()" [options]="trendOpts" height="236px" /></div>
        </section>
      </div>

      <!-- Genel ticketlar: aynı kök nedenden etkilenen kayıtlar tek çatı altında -->
      <section class="card gts">
        <div class="card-h">
          <h3>Genel ticketlar</h3>
          <span class="muted">Aynı sorundan etkilenen tüm kayıtlar tek yerde</span>
          <span class="cnt">{{ openGts() }}</span>
        </div>
        <ul class="gtl">
          @for (g of gts(); track g.id) {
            @let isOpen = expanded().has(g.id);
            @let closed = allDone(g);
            <li [class.open]="isOpen" [class.closed]="closed" [attr.data-sev]="g.sev">
              <button type="button" class="gth" (click)="toggle(g.id)" [attr.aria-expanded]="isOpen">
                <span class="lvl"><span [class]="'dot ' + (closed ? 'green' : sevTone[g.sev])"></span>{{ closed ? 'Kapandı' : sevWord[g.sev] }}</span>
                <span class="gtt">
                  <b>{{ g.tenantName }}: {{ g.title }}</b>
                  <span class="gts-m"><span class="mono">{{ g.id }}</span>@if (g.since) { · {{ g.since }}'den beri }@if (g.owner) { · {{ g.owner }} }</span>
                </span>
                <span class="gtc">
                  @for (k of kinds; track k.key) {
                    @let n = countOf(g, k.key);
                    @if (n) { <span class="kc" [attr.data-k]="k.key"><ui-icon [name]="k.icon" [size]="13" /> {{ n }} {{ k.label }}</span> }
                  }
                </span>
                <span class="prog" [title]="doneCount(g) + ' / ' + g.items.length + ' kapandı'"><i [style.width.%]="doneCount(g) / g.items.length * 100"></i></span>
                <ui-icon class="chev" name="chevronDown" [size]="18" />
              </button>
              @if (isOpen) {
                <div class="gtb">
                  <p class="cause"><ui-icon name="sparkles" [size]="15" /> <span><b>Kök neden:</b> {{ g.cause }}</span></p>
                  <ul class="gti">
                    @for (x of g.items; track x.id) {
                      <li [class.done]="x.done">
                        <a [routerLink]="linkOf(x, g)[0]" [queryParams]="linkOf(x, g)[1]">
                          <span class="ki" [attr.data-k]="x.kind"><ui-icon [name]="kindIcon[x.kind]" [size]="15" /></span>
                          <span class="grow"><span class="xs faint">{{ x.root ? 'Kök neden · ' : '' }}{{ x.sub }}</span><span class="it-t">{{ x.title }}</span></span>
                          <span class="st">{{ x.done ? 'Kapandı' : 'Açık' }}</span>
                          <ui-icon name="chevronRight" [size]="15" class="faint" />
                        </a>
                      </li>
                    }
                  </ul>
                  @if (!closed) {
                    <div class="gta">
                      <label class="pbtn" [class.who]="g.owner">
                        @if (g.owner) { <span class="av navy">{{ initials(g.owner) }}</span> {{ g.owner }} } @else { <ui-icon name="userCheck" [size]="14" /> Hepsini ata }
                        <ui-icon name="chevronDown" [size]="13" />
                        <select [ngModel]="g.owner ?? ''" (ngModelChange)="assignAll(g, $event)" aria-label="Genel ticketı ata">
                          <option value="" disabled>Uzman seçin</option>
                          @for (c of basis(); track c.name) { <option [value]="c.name">{{ c.name }}</option> }
                        </select>
                      </label>
                      <button class="pbtn" type="button" (click)="informAll(g)"><ui-icon name="send" [size]="14" /> Müşteriye toplu bilgi ver</button>
                      <button class="pbtn ok" type="button" (click)="closeAll(g)"><ui-icon name="check" [size]="14" /> Hepsini kapat ({{ g.items.length - doneCount(g) }})</button>
                    </div>
                  }
                </div>
              }
            </li>
          } @empty {
            <li class="calm"><ui-icon name="check" [size]="20" /> Birden fazla kaydı etkileyen ortak bir sorun yok.</li>
          }
        </ul>
      </section>
    </div>
  `,
  styles: [`
    .b-kpis { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; align-self: center; }

    .duo { margin-top: 18px; display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr); gap: 18px; }
    .trio { margin-top: 18px; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 18px; }
    @media (max-width: 1280px) { .trio { grid-template-columns: 1fr 1fr; } .trio > :last-child { grid-column: 1 / -1; } }
    .duo > .card { display: flex; flex-direction: column; }
    .rings-b { flex: 1; display: flex; align-items: center; justify-content: center; padding: 4px 24px 24px; }
    .rings-b ui-rings { gap: 40px; }
    @media (max-width: 980px) { .duo, .trio { grid-template-columns: 1fr; } .b-kpis { grid-template-columns: 1fr 1fr 1fr; } }
    .card-h { display: flex; align-items: center; gap: 10px; }
    .card-h h3 { flex: 1; }
    .cnt { min-width: 26px; height: 26px; padding: 0 8px; border-radius: var(--pill); display: inline-grid; place-items: center; font-size: 12.5px; font-weight: 700; background: var(--c-peach-soft); color: var(--c-peach-text); }
    .more { display: inline-flex; align-items: center; gap: 5px; font-size: 13px; font-weight: 600; color: var(--acc-text); text-decoration: none; }
    .more:hover { text-decoration: underline; }
    .muted { font-size: 12.5px; color: var(--text-3, #6b7280); }

    ul { list-style: none; margin: 0; padding: 6px 10px 12px; }
    li a, .team li { display: flex; align-items: center; gap: 12px; padding: 11px 12px; border-radius: 16px; color: inherit; text-decoration: none; transition: background .15s; }
    li a:hover { background: #f3f6fc; }
    .att li { animation: rise .35s both; }
    .ab { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
    .ab b { font-size: 14px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .ab small { font-size: 12.5px; color: var(--text-3, #6b7280); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .go { color: #9aa6bd; }

    .sev { width: 38px; height: 38px; flex: none; border-radius: 13px; display: grid; place-items: center; background: var(--c-blue-soft); color: var(--c-blue-text); }
    .sev[data-s=P1] { background: var(--red-soft); color: var(--red-text); }
    .sev[data-s=P2] { background: var(--amber-soft); color: var(--amber-text); }
    .tag { font-size: 11.5px; font-weight: 600; padding: 3px 10px; border-radius: var(--pill); background: #eef1f7; color: #55627a; }
    .tag[data-s=P1] { background: var(--red-soft); color: var(--red-text); }
    .tag[data-s=P2] { background: var(--amber-soft); color: var(--amber-text); }
    .calm { display: flex; align-items: center; gap: 10px; margin: 8px 20px 20px; padding: 16px; border-radius: 16px; background: var(--green-soft); color: var(--green-text); font-weight: 500; }

    .hd { width: 12px; height: 12px; flex: none; border-radius: 50%; background: var(--green); box-shadow: 0 0 0 4px var(--green-soft); }
    .hd[data-l=warn] { background: var(--amber); box-shadow: 0 0 0 4px var(--amber-soft); }
    .hd[data-l=crit] { background: var(--red); box-shadow: 0 0 0 4px var(--red-soft); }
    .oc { font-family: var(--display); font-weight: 700; font-size: 18px; font-variant-numeric: tabular-nums; }
    .oc small { font-family: inherit; font-size: 12px; font-weight: 500; color: var(--text-3, #6b7280); }
    .oc.zero { color: #a3adc2; }

    .av { width: 36px; height: 36px; flex: none; border-radius: 50%; display: grid; place-items: center; font-size: 12.5px; font-weight: 700; background: var(--navy-soft); color: var(--text); }
    .av[data-l=amber] { background: var(--amber-soft); color: var(--amber-text); }
    .av[data-l=red] { background: var(--red-soft); color: var(--red-text); }
    .load { display: flex; align-items: center; gap: 10px; width: 42%; }
    .load small { font-size: 12px; color: var(--text-3, #6b7280); font-variant-numeric: tabular-nums; min-width: 30px; text-align: right; }
    .bar { flex: 1; height: 8px; border-radius: var(--pill); background: #edf1f8; overflow: hidden; }
    .bar i { display: block; height: 100%; border-radius: inherit; background: linear-gradient(90deg, #8fa8f0, var(--acc)); transition: width .6s; }
    .bar i[data-l=amber] { background: linear-gradient(90deg, #fcd34d, #f59e0b); }
    .bar i[data-l=red] { background: linear-gradient(90deg, #fca5a5, #ef4444); }

    .tot { font-size: 13px; color: var(--text-3, #6b7280); }
    .tot b { font-family: var(--display); color: var(--text, #111827); font-size: 15px; }
    .chart-b { padding: 4px 20px 18px; }

    /* Genel ticketlar */
    .gts { margin-top: 18px; }
    .gts .card-h .muted { font-size: 12.5px; }
    .gtl { list-style: none; margin: 0; padding: 14px 18px 18px; display: flex; flex-direction: column; gap: 10px; }
    .gtl > li { --sv: var(--line-2); position: relative; border: 1px solid var(--line); border-radius: 18px; background: #fff; overflow: hidden; transition: box-shadow .15s, border-color .15s; }
    .gtl > li::before { content: ''; position: absolute; left: 0; top: 0; bottom: 0; width: 4px; background: var(--sv); }
    .gtl > li[data-sev=P1] { --sv: var(--red); } .gtl > li[data-sev=P2] { --sv: var(--amber); }
    .gtl > li.closed { --sv: var(--green); }
    .gtl > li.open { border-color: #c9d3ea; box-shadow: 0 12px 28px -18px rgba(11,31,75,.35); }
    .gth { width: 100%; display: flex; align-items: center; gap: 14px; padding: 14px 18px 14px 22px; border: 0; background: none; font: inherit; color: inherit; text-align: left; cursor: pointer; }
    .gth:hover { background: #f8faff; }
    .gth > .lvl { width: 86px; flex-shrink: 0; }
    .gtt { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
    .gtt b { font-size: 14.5px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .gts-m { font-size: 12px; color: var(--text-3); }
    .gtc { display: flex; gap: 6px; flex-wrap: wrap; justify-content: flex-end; }
    .kc { display: inline-flex; align-items: center; gap: 4px; height: 24px; padding: 0 9px; border-radius: var(--pill); font-size: 12px; font-weight: 600; background: var(--surface-2); color: var(--text-2); white-space: nowrap; }
    .kc[data-k=alarm] { background: #fff1ee; color: #9a2f1f; } .kc[data-k=olay] { background: var(--acc-soft); color: var(--acc-text); } .kc[data-k=agent] { background: var(--c-violet-soft); color: var(--c-violet-text); }
    .prog { width: 70px; height: 6px; border-radius: 99px; background: var(--gray-soft); overflow: hidden; flex-shrink: 0; }
    .prog i { display: block; height: 100%; background: var(--green); border-radius: 99px; transition: width .4s; }
    .chev { color: var(--text-3); transition: transform .2s; flex-shrink: 0; }
    li.open .chev { transform: rotate(180deg); }
    .gtb { padding: 4px 18px 16px 22px; animation: rise .25s ease both; }
    .cause { display: flex; gap: 8px; align-items: flex-start; margin: 0 0 10px; padding: 10px 12px; border-radius: 14px; background: linear-gradient(120deg, #eef2ff, #f4efff); color: #2b2f6b; font-size: 13.5px; line-height: 1.5; }
    .cause ui-icon { color: var(--c-violet); margin-top: 2px; flex-shrink: 0; }
    .gti { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
    .gti a { display: flex; align-items: center; gap: 12px; padding: 9px 12px; border-radius: 12px; background: var(--surface-2); color: inherit; text-decoration: none; }
    .gti a:hover { background: #eef2fb; }
    .gti .grow { flex: 1; min-width: 0; display: flex; flex-direction: column; }
    .it-t { font-size: 13.5px; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .gti li.done .it-t { color: var(--text-3); text-decoration: line-through; }
    .ki { width: 30px; height: 30px; border-radius: 10px; display: grid; place-items: center; flex-shrink: 0; background: #fff; }
    .ki[data-k=alarm] { color: var(--red); } .ki[data-k=olay] { color: var(--acc); } .ki[data-k=agent] { color: var(--c-violet); }
    .st { font-size: 12px; font-weight: 600; color: var(--red-text); }
    .gti li.done .st { color: var(--green-text); }
    .gta { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 12px; }
    @media (max-width: 900px) { .gtc, .prog { display: none; } }
    @keyframes rise { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
    @media (prefers-reduced-motion: reduce) { .att li { animation: none; } .gk, .bar i { transition: none; } }
  `],
})
export class HomePage {
  data = inject(SentinelDataService);

  /* ---- Genel ticketlar ---- */
  sevWord: Record<string, string> = { P1: 'Acil', P2: 'Yüksek', P3: 'Orta', P4: 'Düşük' };
  sevTone: Record<string, string> = { P1: 'red', P2: 'amber', P3: 'gray', P4: 'gray' };
  kinds = [{ key: 'alarm', label: 'alarm', icon: 'siren' }, { key: 'olay', label: 'olay', icon: 'ticket' }, { key: 'agent', label: 'agent', icon: 'activity' }] as const;
  kindIcon: Record<string, string> = { alarm: 'siren', olay: 'ticket', agent: 'activity' };
  gts = computed(() => buildGeneralTickets(this.data.tenants(), this.data.solman(), this.data.incidents(), this.data.alerts()));
  openGts = computed(() => this.gts().filter(g => !this.allDone(g)).length);
  expanded = signal<Set<string>>(new Set());
  basis = computed(() => this.data.consultants().filter(c => c.modules.includes('BASIS')));

  toggle(id: string) {
    this.expanded.update(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  }
  countOf(g: GeneralTicket, k: string) { return g.items.filter(x => x.kind === k).length; }
  doneCount(g: GeneralTicket) { return g.items.filter(x => x.done).length; }
  allDone(g: GeneralTicket) { return g.items.every(x => x.done); }
  linkOf(x: GtItem, g: GeneralTicket): [string, Record<string, string>] {
    if (x.kind === 'alarm') return ['/merkez/alarmlar', { alarm: x.id }];
    if (x.kind === 'olay') return ['/merkez/triage', { olay: x.id }];
    return ['/merkez/izleme', { musteri: g.tenantId }];
  }
  assignAll(g: GeneralTicket, who: string) {
    if (!who) return;
    for (const x of g.items.filter(i => !i.done)) {
      if (x.kind === 'alarm' && x.root) this.data.assignSolman(x.id, who);
      if (x.kind === 'olay') this.data.reassign(x.id, who);
    }
    this.data.notify(`${g.id} ve bağlı ${g.items.length} kayıt ${who} kişisine atandı.`, 'success', 'Atandı');
  }
  informAll(g: GeneralTicket) {
    this.data.noteTenant(g.tenantId, 'Deniz Koç', `${g.id} için müşteriye toplu bilgi verildi: ${g.title}.`);
    this.data.notify(`${g.tenantName} Basis ekibine tek e-posta gönderildi (${g.items.length} kayıt).`, 'info', 'Gönderildi');
  }
  closeAll(g: GeneralTicket) {
    for (const x of g.items.filter(i => !i.done)) {
      if (x.kind === 'alarm' && x.root) this.data.closeSolman(x.id, 'Deniz Koç');
      if (x.kind === 'olay') this.data.setStatus(x.id, 'RESOLVED', 'Çözüldü', 'Operasyon', `Genel ticket ${g.id} ile birlikte kapatıldı.`);
      if (x.kind === 'agent') this.data.acknowledgeAlert(x.id, 'Deniz Koç');
    }
    this.data.notify(`${g.id} ve bağlı tüm kayıtlar kapatıldı.`, 'success', 'Kapatıldı');
  }

  private open = computed(() => this.data.incidents().filter(i => i.status !== 'RESOLVED' && i.status !== 'CLOSED'));
  waiting = computed(() => this.data.incidents().filter(i => i.status === 'AI_TRIAGED'));
  roots = computed(() => openCriticalRoots(this.data.solman()));
  sla = computed(() => {
    const ts = this.data.tenants();
    return Math.round(ts.reduce((n, t) => n + t.kpi_summary.sla_compliance_pct, 0) / ts.length * 10) / 10;
  });

  tenants = computed(() => this.data.tenants().map(t => {
    const h = tenantHealth(t);
    return { id: t.tenant_id, name: t.company_name, level: h.level, state: h.title,
      open: this.open().filter(i => i.tenant_id === t.tenant_id).length };
  }).sort((a, b) => ({ crit: 0, warn: 1, ok: 2 }[a.level] - { crit: 0, warn: 1, ok: 2 }[b.level])));

  attention = computed<Attn[]>(() => {
    const conn: Attn[] = [], alarm: Attn[] = [], olay: Attn[] = [];
    for (const t of this.tenants().filter(t => t.level === 'crit'))
      conn.push({ kind: 'baglanti', sev: 'P1', title: `${t.name}: ${t.state}`, sub: 'Bağlantı sağlığı', link: ['/merkez/izleme', t.id] });
    for (const g of this.roots())
      alarm.push({ kind: 'alarm', sev: solmanSeverity(g.root), title: solmanTitle(g.root), sub: `${g.root.tenant_name} · SolMan alarmı`, link: ['/merkez/alarmlar', g.root.id] });
    for (const i of [...this.waiting()].sort((a, b) => a.severity.localeCompare(b.severity)))
      olay.push({ kind: 'olay', sev: i.severity, title: plainTitle(i), sub: `${i.tenant_name} · danışman atanmadı`, link: ['/merkez/triage', i.incident_id] });
    // Her türden en önemli ikisi: liste tek türle dolmasın
    return [...olay.slice(0, 2), ...conn.slice(0, 2), ...alarm.slice(0, 2)].sort((a, b) => a.sev.localeCompare(b.sev));
  });

  totalAttn = computed(() => this.tenants().filter(t => t.level === 'crit').length + this.roots().length + this.waiting().length);

  rings = computed(() => {
    const ts = this.tenants();
    const cs = this.data.consultants();
    const used = cs.reduce((n, c) => n + c.active_tickets, 0), cap = cs.reduce((n, c) => n + c.capacity, 0);
    const ok = ts.filter(t => t.level === 'ok').length;
    return [
      { label: 'Zamanında çözüm', value: this.sla(), color: '#1f3fa8', note: 'Hedef %97' },
      { label: 'Bağlantısı sağlıklı müşteri', value: ts.length ? ok / ts.length * 100 : 0, color: '#7fa2ff', note: `${ok} / ${ts.length} müşteri` },
      { label: 'Ekip doluluğu', value: cap ? used / cap * 100 : 0, color: '#c3d2ff', note: `${used} / ${cap} iş` },
    ];
  });

  team = computed(() => this.data.consultants()
    .map(c => {
      const pct = Math.min(100, Math.round(c.active_tickets / c.capacity * 100));
      return { name: c.name, role: c.role, active: c.active_tickets, capacity: c.capacity, pct, tone: pct >= 90 ? 'red' : pct >= 70 ? 'amber' : 'blue' };
    })
    .sort((a, b) => b.pct - a.pct)
    .slice(0, 5));

  tone = computed(() => this.tenants().some(t => t.level === 'crit') || this.roots().length ? 'amber' : 'green');

  greeting = computed(() => {
    const h = new Date().getHours();
    const g = h < 6 ? 'İyi geceler' : h < 12 ? 'Günaydın' : h < 18 ? 'İyi günler' : 'İyi akşamlar';
    const n = this.data.session()?.name?.split(' ')[0];
    return n ? `${g}, ${n}` : g;
  });

  headline = computed(() => {
    const total = this.tenants().length;
    const bad = this.tenants().filter(t => t.level !== 'ok').length;
    if (!bad && !this.roots().length && !this.waiting().length) return `${total} müşterinin SAP'si sorunsuz çalışıyor`;
    const parts = this.totalAttn();
    return `${total} müşteri izleniyor, ${parts} konu sizi bekliyor`;
  });

  subline = computed(() => {
    const ts = this.data.tenants();
    const raw = ts.reduce((n, t) => n + t.kpi_summary.raw_logs_24h, 0);
    const uniq = ts.reduce((n, t) => n + t.kpi_summary.deduplicated_incidents_24h, 0);
    const f = (n: number) => n.toLocaleString('tr-TR');
    return `Son 24 saatte ${f(raw)} SAP kaydı geldi; tekrarlar birleşti ve ${f(uniq)} gerçek olay kaldı.`;
  });

  private days = computed(() => {
    const ts = this.data.tenants();
    return ts[0].trend_7d.map((p, i) => ({
      day: p.day,
      raw: ts.reduce((n, t) => n + (t.trend_7d[i]?.raw ?? 0), 0),
      unique: ts.reduce((n, t) => n + (t.trend_7d[i]?.unique ?? 0), 0),
    }));
  });
  weekRaw = computed(() => this.days().reduce((n, d) => n + d.raw, 0));
  weekUnique = computed(() => this.days().reduce((n, d) => n + d.unique, 0));

  trend = computed(() => {
    const d = this.days();
    const last = d.length - 1;
    return {
      labels: d.map(p => p.day),
      datasets: [{
        label: 'Olay',
        data: d.map(p => p.unique),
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

  initials(n: string) { return n.split(/\s+/).filter(w => /^\p{L}/u.test(w)).slice(0, 2).map(w => w[0]).join('').toLocaleUpperCase('tr'); }
}

import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { IconComponent } from '../shared/icon.component';
import { KpisComponent } from '../shared/kpis.component';
import { CountComponent } from '../shared/count.component';
import { ChartComponent } from '../shared/chart.component';
import { SentinelDataService } from '../data/sentinel-data.service';
import { plainTitle, tenantHealth } from '../data/plain';
import { solmanEnv, solmanSeverity, solmanSla, solmanTitle } from '../data/solman';
import { ENVS, SystemRow } from '../data/systems';
import { axis, chartOpts, fmtMin, slaTone } from '../shared/format';
import { GeneralTicket, GtItem, buildGeneralTickets } from '../data/general-tickets';

interface Due { id: string; sev: string; title: string; tenant: string; owner: string; min: number; link: string; q: Record<string, string>; }

/**
 * Genel Bakış: BTC ekibinin tek özet ekranı (eski Başlangıç ve Genel Bakış birleşti).
 * Özet kutuları, sunucu yükü, süresi yaklaşan kayıtlar, müşteri sağlığı, genel ticketlar, ekip yükü.
 */
@Component({
  selector: 'app-home',
  standalone: true,
  imports: [FormsModule, KpisComponent, RouterLink, IconComponent, CountComponent, ChartComponent],
  template: `
    <div class="page">
      <header class="hd-row">
        <div class="hi"><h1>{{ greeting() }}</h1><p>{{ headline() }}</p></div>
        <select class="select" aria-label="Müşteri" [ngModel]="tenant()" (ngModelChange)="tenant.set($event)">
          <option value="">Tüm müşteriler</option>
          @for (t of data.tenants(); track t.tenant_id) { <option [value]="t.tenant_id">{{ t.short_name }}</option> }
        </select>
        <select class="select" aria-label="Ortam" [ngModel]="env()" (ngModelChange)="env.set($event)">
          <option value="">Tüm ortamlar</option>
          @for (e of envs; track e) { <option [value]="e">{{ e }}</option> }
        </select>
      </header>

      <ui-kpis [tenant]="tenant()" [env]="env()" />

      <div class="duo">
        <!-- Sunucu yükü -->
        <section class="card">
          <div class="card-h"><h3>Sunucu yükü</h3><span class="muted">Son 24 saat · {{ rows().length }} sistemin ortalaması · örnek veri</span></div>
          <div class="chart-b"><ui-chart type="line" [data]="load()" [options]="loadOpts" height="308px" /></div>
        </section>

        <!-- Süresi en yakın kayıtlar -->
        <section class="card">
          <div class="card-h"><h3>Süresi dolmak üzere</h3><span class="muted">Olay ve alarmlar</span></div>
          <ul class="due">
            @for (x of due(); track x.id) {
              <li><a [routerLink]="x.link" [queryParams]="x.q">
                <span class="lvl"><span [class]="'dot ' + sevTone[x.sev]"></span>{{ x.sev }}</span>
                <span class="ab"><b>{{ x.title }}</b><small>{{ x.tenant }} · {{ x.owner || 'Atanmadı' }}</small></span>
                <span [class]="'tag ' + slaTone(x.min)">{{ fmt(x.min) }}</span>
              </a></li>
            } @empty { <li class="calm"><ui-icon name="check" [size]="20" /> Bekleyen kayıt yok.</li> }
          </ul>
        </section>
      </div>

      <!-- Müşteri sağlık matrisi -->
      <section class="card mx-c">
        <div class="card-h"><h3>Müşteri sağlığı</h3><span class="muted">Ayrıntı için müşteriye basın</span><a class="more" routerLink="/merkez/izleme">Canlı izleme <ui-icon name="arrowRight" [size]="13" /></a></div>
        <div class="mx">
          @for (c of shown(); track c.id) {
            <a class="mxc" [attr.data-l]="c.level" routerLink="/merkez/izleme" [queryParams]="{ musteri: c.id }">
              <span class="mxt"><span class="lvl"><span [class]="'dot ' + lvTone[c.level]"></span>{{ lvWord[c.level] }}</span><small>{{ c.open }} açık kayıt</small></span>
              <b>{{ c.name }}</b>
              <small class="mxs">{{ c.state }}</small>
              <span class="mxe">@for (r of c.systems; track r.sid) { <span class="tag sm outline" [title]="r.sid + ': ' + lvWord[r.level]">{{ r.env }} <span [class]="'dot ' + lvTone[r.level]"></span></span> }</span>
            </a>
          } @empty { <p class="muted">Bu filtrede müşteri yok.</p> }
        </div>
        @if (matrix().length > LIMIT) { <div class="mx-m"><button class="btn sm" type="button" (click)="allCust.set(!allCust())">{{ allCust() ? 'Daha az göster' : 'Tüm müşterileri göster (' + matrix().length + ')' }}</button></div> }
      </section>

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

      <div class="duo even">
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
          <div class="chart-b"><ui-chart type="bar" [data]="trend()" [options]="trendOpts" height="300px" /></div>
        </section>
      </div>
    </div>
  `,
  styles: [`
    .hd-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin: 0 2px 16px; }
    .hi { flex: 1; min-width: 260px; } .hi h1 { font-family: var(--display); font-size: 23px; font-weight: 700; letter-spacing: -.02em; } .hi p { color: var(--text-2); margin-top: 2px; }
    .duo { margin-top: 18px; display: grid; grid-template-columns: minmax(0, 1.45fr) minmax(0, 1fr); gap: 18px; }
    .duo.even { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    @media (max-width: 980px) { .duo, .duo.even { grid-template-columns: minmax(0, 1fr); } }
    .due li + li { border-top: 1px solid var(--line); } .due li a { border-radius: 12px; }
    .due .tag { height: 24px; } .due .lvl { min-width: 52px; }

    .mx-c { margin-top: 18px; }
    .mx { display: grid; grid-template-columns: repeat(auto-fill, minmax(195px, 1fr)); gap: 12px; padding: 14px 20px 20px; }
    .mxc { display: flex; flex-direction: column; gap: 4px; padding: 14px 16px; border-radius: 18px; border: 1px solid var(--line); background: var(--surface); color: inherit; transition: border-color .15s, box-shadow .15s; }
    .mxc[data-l=crit] { background: linear-gradient(160deg, var(--red-soft), var(--surface) 46%); } .mxc[data-l=warn] { background: linear-gradient(160deg, var(--amber-soft), var(--surface) 46%); }
    .mxc:hover { border-color: var(--acc-2); box-shadow: 0 12px 24px -18px rgba(11,31,75,.5); }
    .mxc b { font-size: 15px; font-weight: 600; margin-top: 6px; } .mxc small { font-size: 12.5px; color: var(--text-3); }
    .mxc[data-l=crit] .lvl, .mxc[data-l=warn] .lvl { background: var(--surface); }
    .mx-m { display: flex; justify-content: center; padding: 0 0 18px; margin-top: -4px; }
    .mxc b { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .mxt { display: flex; align-items: center; justify-content: space-between; }
    .mxe { display: flex; gap: 6px; margin-top: 8px; }
    .card-h { display: flex; align-items: center; gap: 10px; }
    .card-h h3 { flex: 1; }
    .cnt { min-width: 26px; height: 26px; padding: 0 8px; border-radius: var(--pill); display: inline-grid; place-items: center; font-size: 12.5px; font-weight: 700; background: var(--c-peach-soft); color: var(--c-peach-text); }
    .more { display: inline-flex; align-items: center; gap: 5px; font-size: 13px; font-weight: 600; color: var(--acc-text); text-decoration: none; }
    .more:hover { text-decoration: underline; }
    .muted { font-size: 12.5px; color: var(--text-3, #6b7280); }

    ul { list-style: none; margin: 0; padding: 6px 10px 12px; }
    li a, .team li { display: flex; align-items: center; gap: 12px; padding: 11px 12px; border-radius: 16px; color: inherit; text-decoration: none; transition: background .15s; }
    li a:hover { background: var(--tint); }
    .ab { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
    .ab b { font-size: 14px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .ab small { font-size: 12.5px; color: var(--text-3, #6b7280); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .calm { display: flex; align-items: center; gap: 10px; margin: 8px 20px 20px; padding: 16px; border-radius: 16px; background: var(--green-soft); color: var(--green-text); font-weight: 500; }

    .av { width: 36px; height: 36px; flex: none; border-radius: 50%; display: grid; place-items: center; font-size: 12.5px; font-weight: 700; background: var(--navy-soft); color: var(--text); }
    .av[data-l=amber] { background: var(--amber-soft); color: var(--amber-text); }
    .av[data-l=red] { background: var(--red-soft); color: var(--red-text); }
    .load { display: flex; align-items: center; gap: 10px; width: 42%; }
    .load small { font-size: 12px; color: var(--text-3, #6b7280); font-variant-numeric: tabular-nums; min-width: 30px; text-align: right; }
    .bar { flex: 1; height: 8px; border-radius: var(--pill); background: var(--track); overflow: hidden; }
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
    .gtl > li { --sv: var(--line-2); position: relative; border: 1px solid var(--line); border-radius: 18px; background: var(--surface); overflow: hidden; transition: box-shadow .15s, border-color .15s; }
    .gtl > li::before { content: ''; position: absolute; left: 0; top: 0; bottom: 0; width: 4px; background: var(--sv); }
    .gtl > li[data-sev=P1] { --sv: var(--red); } .gtl > li[data-sev=P2] { --sv: var(--amber); }
    .gtl > li.closed { --sv: var(--green); }
    .gtl > li.open { border-color: var(--line-2); box-shadow: 0 12px 28px -18px rgba(11,31,75,.35); }
    .gth { width: 100%; display: flex; align-items: center; gap: 14px; padding: 14px 18px 14px 22px; border: 0; background: none; font: inherit; color: inherit; text-align: left; cursor: pointer; }
    .gth:hover { background: var(--tint); }
    .gth > .lvl { width: 86px; flex-shrink: 0; }
    .gtt { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
    .gtt b { font-size: 14.5px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .gts-m { font-size: 12px; color: var(--text-3); }
    .gtc { display: flex; gap: 6px; flex-wrap: wrap; justify-content: flex-end; }
    .kc { display: inline-flex; align-items: center; gap: 4px; height: 24px; padding: 0 9px; border-radius: var(--pill); font-size: 12px; font-weight: 600; background: var(--surface-2); color: var(--text-2); white-space: nowrap; }
    .kc[data-k=alarm] { background: var(--red-soft); color: var(--red-text); } .kc[data-k=olay] { background: var(--acc-soft); color: var(--acc-text); } .kc[data-k=agent] { background: var(--c-violet-soft); color: var(--c-violet-text); }
    .prog { width: 70px; height: 6px; border-radius: 99px; background: var(--gray-soft); overflow: hidden; flex-shrink: 0; }
    .prog i { display: block; height: 100%; background: var(--green); border-radius: 99px; transition: width .4s; }
    .chev { color: var(--text-3); transition: transform .2s; flex-shrink: 0; }
    li.open .chev { transform: rotate(180deg); }
    .gtb { padding: 4px 18px 16px 22px; animation: rise .25s ease both; }
    .cause { display: flex; gap: 8px; align-items: flex-start; margin: 0 0 10px; padding: 10px 12px; border-radius: 14px; background: var(--ai-bg); color: var(--ai-text); font-size: 13.5px; line-height: 1.5; }
    .cause ui-icon { color: var(--c-violet); margin-top: 2px; flex-shrink: 0; }
    .gti { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
    .gti a { display: flex; align-items: center; gap: 12px; padding: 9px 12px; border-radius: 12px; background: var(--surface-2); color: inherit; text-decoration: none; }
    .gti a:hover { background: var(--tint); }
    .gti .grow { flex: 1; min-width: 0; display: flex; flex-direction: column; }
    .it-t { font-size: 13.5px; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .gti li.done .it-t { color: var(--text-3); text-decoration: line-through; }
    .ki { width: 30px; height: 30px; border-radius: 10px; display: grid; place-items: center; flex-shrink: 0; background: var(--surface); }
    .ki[data-k=alarm] { color: var(--red); } .ki[data-k=olay] { color: var(--acc-text); } .ki[data-k=agent] { color: var(--c-violet); }
    .st { font-size: 12px; font-weight: 600; color: var(--red-text); }
    .gti li.done .st { color: var(--green-text); }
    .gta { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 12px; }
    @media (max-width: 900px) { .gtc, .prog { display: none; } }
    @keyframes rise { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
    @media (prefers-reduced-motion: reduce) { .bar i { transition: none; } }
  `],
})
export class HomePage {
  data = inject(SentinelDataService);

  /* ---- Genel ticketlar ---- */
  sevWord: Record<string, string> = { P1: 'Acil', P2: 'Yüksek', P3: 'Orta', P4: 'Düşük' };
  sevTone: Record<string, string> = { P1: 'red', P2: 'amber', P3: 'gray', P4: 'gray' };
  kinds = [{ key: 'alarm', label: 'alarm', icon: 'siren' }, { key: 'olay', label: 'olay', icon: 'ticket' }, { key: 'agent', label: 'agent', icon: 'activity' }] as const;
  kindIcon: Record<string, string> = { alarm: 'siren', olay: 'ticket', agent: 'activity' };
  gts = computed(() => buildGeneralTickets(this.data.tenants(), this.data.solman(), this.data.incidents(), this.data.alerts())
    .filter(g => !this.tenant() || g.tenantId === this.tenant()));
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
    this.data.noteTenant(g.tenantId, 'Hasan Koçak', `${g.id} için müşteriye toplu bilgi verildi: ${g.title}.`);
    this.data.notify(`${g.tenantName} Basis ekibine tek e-posta gönderildi (${g.items.length} kayıt).`, 'info', 'Gönderildi');
  }
  closeAll(g: GeneralTicket) {
    for (const x of g.items.filter(i => !i.done)) {
      if (x.kind === 'alarm' && x.root) this.data.closeSolman(x.id, 'Hasan Koçak');
      if (x.kind === 'olay') this.data.setStatus(x.id, 'RESOLVED', 'Çözüldü', 'Operasyon', `Genel ticket ${g.id} ile birlikte kapatıldı.`);
      if (x.kind === 'agent') this.data.acknowledgeAlert(x.id, 'Hasan Koçak');
    }
    this.data.notify(`${g.id} ve bağlı tüm kayıtlar kapatıldı.`, 'success', 'Kapatıldı');
  }

  /* ---- Filtre ve özet ---- */
  envs = ENVS;
  tenant = signal('');
  env = signal('');
  lvTone: Record<string, string> = { ok: 'green', warn: 'amber', crit: 'red' };
  lvWord: Record<string, string> = { ok: 'Sorunsuz', warn: 'Uyarı', crit: 'Kritik' };
  slaTone = slaTone;
  fmt = fmtMin;

  rows = computed(() => this.data.systemRows().filter(r => (!this.tenant() || r.tenant_id === this.tenant()) && (!this.env() || r.env === this.env())));
  private tenants = computed(() => this.data.tenants().filter(t => !this.tenant() || t.tenant_id === this.tenant()));
  /** Açık olaylar (yalnızca canlı sistemden gelir) ve açık kök alarmlar */
  private incs = computed(() => this.data.incidents().filter(i => (!this.tenant() || i.tenant_id === this.tenant()) && (!this.env() || this.env() === 'PRD')
    && i.status !== 'RESOLVED' && i.status !== 'CLOSED'));
  private alarms = computed(() => this.data.solman().filter(a => !a.parent_id && !a.closed
    && (!this.tenant() || a.tenant_id === this.tenant()) && (!this.env() || solmanEnv(a) === this.env())));

  /** Süresi en yakın 5 kayıt; olaya bağlı alarm ayrıca gösterilmez */
  due = computed<Due[]>(() => {
    const name = (id: string) => this.data.tenantById(id)?.short_name ?? id;
    const incs = this.incs(), ids = new Set(incs.map(i => i.incident_id));
    return [
      ...incs.map(i => ({ id: i.incident_id, sev: i.severity, title: plainTitle(i), tenant: name(i.tenant_id), owner: i.status === 'AI_TRIAGED' ? '' : i.assigned_consultant.name,
        min: i.sla_remaining_minutes, link: '/merkez/triage', q: { olay: i.incident_id } as Record<string, string> })),
      ...this.alarms().filter(a => !a.incident_id || !ids.has(a.incident_id)).map(a => ({ id: a.id, sev: solmanSeverity(a), title: solmanTitle(a), tenant: name(a.tenant_id), owner: a.acknowledged_by ?? '',
        min: solmanSla(a, incs), link: '/merkez/alarmlar', q: { alarm: a.id } as Record<string, string> })),
    ].sort((a, b) => a.min - b.min).slice(0, 5);
  });

  /** Müşteri kartı, seçili ortamdaki en kötü sistemin durumunu gösterir */
  matrix = computed(() => {
    const o: Record<string, number> = { crit: 0, warn: 1, ok: 2 };
    return this.tenants().flatMap(t => {
      const systems = this.rows().filter(r => r.tenant_id === t.tenant_id);
      if (!systems.length) return [];
      const worst = [...systems].sort((a, b) => o[a.level] - o[b.level])[0];
      const h = tenantHealth(t);
      const state = worst.level === 'ok' ? 'Her şey yolunda' : worst.env === 'PRD' && h.level !== 'ok' ? h.title : `${worst.sid} kaynak sınırında`;
      return [{ id: t.tenant_id, name: t.short_name, level: worst.level, state, systems,
        open: this.incs().filter(i => i.tenant_id === t.tenant_id).length + this.alarms().filter(a => a.tenant_id === t.tenant_id).length }];
    }).sort((a, b) => o[a.level] - o[b.level] || b.open - a.open);
  });

  /** En sorunlu müşteriler önde; kalanı düğmeyle açılır */
  readonly LIMIT = 21;
  allCust = signal(false);
  shown = computed(() => this.allCust() ? this.matrix() : this.matrix().slice(0, this.LIMIT));

  /** Prototip eğrisi: anlık ortalamaya biten, mesai saatinde yükselen 24 saatlik yük */
  load = computed(() => {
    const rows = this.rows();
    const avg = (f: (r: SystemRow) => number) => rows.length ? rows.reduce((n, r) => n + f(r), 0) / rows.length : 0;
    const now = new Date().getHours();
    const hours = Array.from({ length: 25 }, (_, i) => (now + i) % 24);
    const wave = (h: number, amp: number) => amp * Math.exp(-((h - 13) ** 2) / 22) + (h === 2 ? amp * .7 : 0) + Math.sin(h * 2.3) * amp * .1;
    const line = (v: number, amp: number) => hours.map(h => Math.round(Math.max(2, Math.min(99, v + wave(h, amp) - wave(now, amp)))));
    const ds = (label: string, data: number[], c: string) => ({ label, data, borderColor: c, backgroundColor: c, borderWidth: 2, tension: .35, pointRadius: 0, pointHoverRadius: 5 });
    return {
      labels: hours.map(h => `${String(h).padStart(2, '0')}:00`),
      datasets: [ds('CPU', line(avg(r => r.cpu), 24), '#2f5bd3'), ds('Bellek', line(avg(r => r.mem), 10), '#0f8a84')],
    };
  });
  loadOpts = chartOpts({
    interaction: { mode: 'index', intersect: false },
    scales: {
      y: { ...axis(), min: 0, max: 100, ticks: { ...axis().ticks, stepSize: 25, callback: (v: number) => '%' + v } },
      x: { ...axis(undefined, false), ticks: { ...axis().ticks, maxTicksLimit: 9, maxRotation: 0 } },
    },
    plugins: { legend: { labels: { ...chartOpts().plugins.legend.labels, boxWidth: 7, boxHeight: 7 } }, tooltip: { ...chartOpts().plugins.tooltip, callbacks: { label: (c: any) => ` ${c.dataset.label}: %${c.parsed.y}` } } },
  });

  team = computed(() => this.data.consultants()
    .map(c => {
      const pct = Math.min(100, Math.round(c.active_tickets / c.capacity * 100));
      return { name: c.name, role: c.role, active: c.active_tickets, capacity: c.capacity, pct, tone: pct >= 90 ? 'red' : pct >= 70 ? 'amber' : 'blue' };
    })
    .sort((a, b) => b.pct - a.pct)
    .slice(0, 5));

  greeting = computed(() => {
    const h = new Date().getHours();
    const g = h < 6 ? 'İyi geceler' : h < 12 ? 'Günaydın' : h < 18 ? 'İyi günler' : 'İyi akşamlar';
    const n = this.data.session()?.name?.split(' ')[0];
    return n ? `${g}, ${n}` : g;
  });

  headline = computed(() => {
    const bad = this.matrix().filter(c => c.level === 'crit').length;
    const wait = this.incs().filter(i => i.status === 'AI_TRIAGED').length;
    const parts = [bad ? `${bad} müşteride kritik durum var` : '', wait ? `${wait} olay atama bekliyor` : ''].filter(Boolean);
    return parts.length ? parts.join(', ') + '.' : 'Bekleyen kritik bir iş yok.';
  });

  private days = computed(() => {
    const ts = this.tenants();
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

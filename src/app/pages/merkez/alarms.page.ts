import { Location } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NgTemplateOutlet } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { SentinelDataService } from '../../data/sentinel-data.service';
import {
  CATEGORY_LABEL, SolmanAlert, SolmanGroup, groupSolman, normalizeTime, parseManagedObject, ratingDotTone, solmanAi, solmanEnv, solmanInsight, solmanSeverity, solmanSid, solmanSla, solmanCount, solmanSource, solmanStatus, solmanTitle,
} from '../../data/solman';
import { GroupByComponent } from '../../shared/group-by.component';
import { groupRows, toggled } from '../../shared/grouping';
import { KpisComponent } from '../../shared/kpis.component';
import { UnreachedComponent } from '../../shared/unreached.component';
import { fmtMin, slaTone } from '../../shared/format';
import { ENVS } from '../../data/systems';
import { DrawerComponent } from '../../shared/drawer.component';
import { IconComponent } from '../../shared/icon.component';

type StF = 'open' | 'new' | 'ack' | 'work' | 'closed' | 'all';
type Sort = 'pri' | 'sla' | 'cnt';

/**
 * Sistem alarmları: SolMan e-postaları ve Agent'ın topladığı (ST22, SM37, SM59, ST06, HANA Cockpit…) alarmlar (tekilleştirilmiş, kök nedene göre gruplu).
 * Sık satırlı tablo; müşteri ya da kayıt adına göre gruplanabilir, sorumlu satırdan atanır.
 * Satıra basınca YZ önerisi, geçmiş vakalar ve işlemler sağdaki panelde açılır (?alarm=ID).
 */
@Component({
  selector: 'app-alarms',
  standalone: true,
  imports: [FormsModule, RouterLink, NgTemplateOutlet, IconComponent, DrawerComponent, KpisComponent, GroupByComponent, UnreachedComponent],
  template: `
    <div class="page dense">
      <ui-unreached />
      <ui-kpis [tenant]="tenant()" [env]="env()" (pick)="resetFilters()" />
      <section class="card">
        <div class="toolbar dt-bar">
          <ui-group-by [options]="groupOpts" [value]="group()" (valueChange)="setGroup($event)" [(desc)]="desc" [closed]="!!groups().length && shut().size >= groups().length" (all)="toggleAll()" />
          <select class="select sm" aria-label="Müşteri" [ngModel]="tenant()" (ngModelChange)="setTenant($event)">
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
          <select class="select sm" aria-label="Öncelik" [ngModel]="pri()" (ngModelChange)="pri.set($event)">
            <option value="">Tüm öncelikler</option>
            @for (p of pris; track p) { <option [value]="p">{{ p }} · {{ lvlLabel[p] }}</option> }
          </select>
          <select class="select sm" aria-label="Durum" [ngModel]="st()" (ngModelChange)="st.set($event)">
            @for (f of filters; track f.key) { <option [value]="f.key">{{ f.label }} ({{ cnt(f.key) }})</option> }
          </select>
          <select class="select sm" aria-label="Sırala" [ngModel]="sort()" (ngModelChange)="sort.set($event)">
            <option value="pri">Önceliğe göre</option><option value="sla">Kalan süreye göre</option><option value="cnt">Tekrar sayısına göre</option>
          </select>
          <span class="grow"></span>
          <label class="search"><ui-icon name="search" [size]="14" /><input class="input sm" placeholder="Müşteri, SID, alarm ara…" aria-label="Ara" [ngModel]="q()" (ngModelChange)="q.set($event)"></label>
        </div>
        <div class="tbl-wrap">
          <table class="dt">
            <thead><tr><th>Öncelik</th><th>Kayıt / sorun</th><th>Müşteri / SID</th><th>Kaynak</th><th>Durum</th><th>Sorumlu</th><th>Tekrar</th><th>Kalan süre</th></tr></thead>
            <tbody>
              @for (g of groups(); track g.key) {
                @if (g.key) {
                  <tr class="grp" (click)="toggle(g.key)">
                    <td colspan="8"><button type="button" [attr.aria-expanded]="!shut().has(g.key)"><ui-icon [name]="shut().has(g.key) ? 'chevronRight' : 'chevronDown'" [size]="16" /> <span class="gl">{{ groupLabel() }}:</span> <b>{{ g.key }}</b> <span class="gn">{{ g.rows.length }}</span> @if (p1(g.rows); as c) { <span class="tag sm red">{{ c }} acil</span> }</button></td>
                  </tr>
                }
                @if (!shut().has(g.key)) {
                  @for (r of g.rows; track r.root.id) {
                    @let a = r.root;
                    @let sv = sev(a);
                    <tr class="rw" tabindex="0" [class.on]="sel() === a.id" [class.off]="a.closed" (click)="openAlarm(a.id)" (keydown.enter)="openAlarm(a.id)">
                      <td><span class="lvl" [title]="lvlLabel[sv]"><span [class]="'dot ' + lvlTone[sv]"></span>{{ sv }}</span></td>
                      <td><span class="t1">{{ title(a) }}</span><span class="t2 mono">{{ a.id }}{{ a.incident_id ? ' · ' + a.incident_id : '' }}</span></td>
                      <td><span class="t0">{{ short(a) }}</span><span class="t2 mono">{{ sid(a) }} / {{ envOf(a) }}</span></td>
                      <td>{{ srcOf(a) }}<span class="t2">{{ catLabel[a.category] }}</span></td>
                      <td><span [class]="'tag sm ' + stOf(a).tone">{{ stOf(a).label }}</span></td>
                      <td (click)="$event.stopPropagation()" (keydown.enter)="$event.stopPropagation()">
                        @if (a.closed) { {{ a.acknowledged_by }} } @else {
                          <label class="ow" [class.none]="!a.acknowledged_by">{{ a.acknowledged_by || 'Atanmadı' }} <ui-icon name="chevronDown" [size]="12" />
                            <select [ngModel]="a.acknowledged_by ?? ''" (ngModelChange)="assign(a, $event)" aria-label="Uzman ata">
                              <option value="" disabled>Uzman seçin</option>
                              @for (c of basis(); track c.name) { <option [value]="c.name">{{ c.name }} ({{ c.active_tickets }}/{{ c.capacity }} iş)</option> }
                            </select>
                          </label>
                        }
                      </td>
                      <td>{{ a.mail_count }}@if (r.children.length) { <span class="faint"> · {{ r.children.length }} bağlı</span> }</td>
                      <td>@if (a.closed) { <span class="faint">—</span> } @else { <span [class]="'tag sm ' + slaTone(slaOf(a))">{{ fmt(slaOf(a)) }}</span> }</td>
                    </tr>
                  }
                }
              }
              @if (!rows().length) { <tr><td colspan="8" class="empty-s">Bu filtrede alarm yok.</td></tr> }
            </tbody>
          </table>
        </div>
      </section>
    </div>

    <!-- Hızlı işlemler: kartta ve panelde aynı -->
    <ng-template #acts let-a>
      <span class="rc-acts" (click)="$event.stopPropagation()" (keydown.enter)="$event.stopPropagation()">
        @if (a.closed) {
          <span class="pbtn done"><ui-icon name="checkCircle" [size]="14" /> Kapatıldı · {{ a.acknowledged_by }}</span>
        } @else {
          <label class="pbtn" [class.who]="a.acknowledged_by" [title]="a.acknowledged_by ? 'Başka uzmana ata' : 'Uzman ata'">
            @if (a.acknowledged_by) { <span class="av navy">{{ initials(a.acknowledged_by) }}</span> {{ a.acknowledged_by }} }
            @else { <ui-icon name="userCheck" [size]="14" /> Ata }
            <ui-icon name="chevronDown" [size]="13" />
            <select [ngModel]="a.acknowledged_by ?? ''" (ngModelChange)="assign(a, $event)" aria-label="Uzman ata">
              <option value="" disabled>Uzman seçin</option>
              @for (c of basis(); track c.name) { <option [value]="c.name">{{ c.name }} ({{ c.active_tickets }}/{{ c.capacity }} iş)</option> }
            </select>
          </label>
          <button class="pbtn" type="button" (click)="noteFor.set(noteFor() === a.id ? null : a.id)"><ui-icon name="message" [size]="14" /> Not ekle</button>
          <button class="pbtn ok" type="button" (click)="close(a)"><ui-icon name="check" [size]="14" /> Kaydı kapat</button>
        }
      </span>
      @if (noteFor() === a.id) {
        <span class="rc-note" (click)="$event.stopPropagation()" (keydown.enter)="$event.stopPropagation()">
          <input class="input" [(ngModel)]="draft" (keydown.enter)="addNote(a)" placeholder="Notunuzu yazın…" aria-label="Not">
          <button class="btn sm primary" [disabled]="!draft.trim()" (click)="addNote(a)">Kaydet</button>
          <button class="btn sm ghost" (click)="noteFor.set(null)">Vazgeç</button>
        </span>
      }
    </ng-template>

    <!-- Detay paneli -->
    <ui-drawer [open]="!!cur()" label="Alarm detayı" (closed)="openAlarm(null)">
      @if (cur(); as a) {
        @let sv = sev(a);
        @let mo = moOf(a);
        @let ai = aiOf(a);
        <header class="dw-head" [class.red]="sv === 'P1' && !a.closed" [class.amber]="sv === 'P2' && !a.closed">
          <div class="glass-pills">
            <span class="glass-pill"><span [class]="'dot ' + lvlTone[sv]"></span><b>{{ lvlLabel[sv] }}</b></span>
            <span class="glass-pill" [class.hot]="!a.acknowledged_by && !a.closed">{{ stOf(a).label }}</span>
            <span class="glass-pill"><ui-icon name="building" [size]="14" /> {{ a.tenant_name }}</span>
            <span class="glass-pill mono">{{ a.id }}</span>
          </div>
          <h2>{{ title(a) }}</h2>
          <p>{{ insight(a) }}</p>
        </header>
        <div class="dw-acts"><ng-container *ngTemplateOutlet="acts; context: { $implicit: a }" /></div>

        <div class="dw-b">
          @if (!a.closed) {
            <section class="dw-sec">
              <h4><ui-icon name="sparkles" [size]="15" /> Yapay zekâ önerisi <span class="grow"></span><span class="conf-p">%{{ ai.confidence }} güven</span></h4>
              <div class="ai-box">
                @if (ai.past.length) { <p class="lead">Geçmişte en çok işe yarayan: {{ ai.past[0].fix }}</p> }
                <ol class="steps">@for (s of ai.steps; track $index) { <li><b>{{ $index + 1 }}</b><span>{{ s }}</span></li> }</ol>
              </div>
            </section>
          }

          @if (ai.past.length) {
            <section class="dw-sec">
              <h4><ui-icon name="history" [size]="15" /> Benzer geçmiş vakalar</h4>
              <ul class="past">
                @for (p of ai.past; track p.id) {
                  <li>
                    <span class="pct">%{{ p.similarity }}<small>benzer</small></span>
                    <span class="pb">
                      <span>{{ p.fix }}</span>
                      <span class="pm">{{ p.who }} · {{ p.when }} · {{ p.took }}'da çözüldü · <span class="mono">{{ p.id }}</span></span>
                      @if (!a.closed) { <button class="lnk" (click)="useFix(a, p.fix)"><ui-icon name="copy" [size]="13" /> Çözümü nota ekle</button> }
                    </span>
                  </li>
                }
              </ul>
            </section>
          }

          @if (par() || kids().length) {
            <section class="dw-sec">
              <h4><ui-icon name="workflow" [size]="15" /> Bağlı alarmlar</h4>
              <ul class="dw-links">
                @if (par(); as p) {
                  <li><button (click)="openAlarm(p.id)"><ui-icon name="siren" [size]="16" /><span class="grow"><span class="xs faint">Kök neden</span><b>{{ title(p) }}</b></span><ui-icon name="chevronRight" [size]="15" /></button></li>
                }
                @for (c of kids(); track c.id) {
                  <li><button (click)="openAlarm(c.id)"><ui-icon name="siren" [size]="16" /><span class="grow"><span class="xs faint">{{ c.correlation_reason || 'Bağlı alarm' }}</span><b>{{ title(c) }}</b></span><ui-icon name="chevronRight" [size]="15" /></button></li>
                }
              </ul>
            </section>
          }

          @if (a.incident_id) {
            <section class="dw-sec">
              <h4><ui-icon name="inbox" [size]="15" /> Bağlı olay</h4>
              <ul class="dw-links"><li><a routerLink="/merkez/triage" [queryParams]="{ olay: a.incident_id }"><ui-icon name="ticket" [size]="16" /><span class="grow mono">{{ a.incident_id }}</span><ui-icon name="arrowRight" [size]="15" /></a></li></ul>
            </section>
          }

          <section class="dw-sec">
            <h4><ui-icon name="message" [size]="15" /> Notlar ve geçmiş</h4>
            <ol class="tl2">
              <li data-k="start"><span class="td"></span><span class="col"><span>Alarm başladı</span><span class="xs faint">{{ time(a.start_time_raw) }} · {{ srcOf(a) }}</span></span></li>
              <li><span class="td"></span><span class="col"><span>Son kayıt geldi (toplam {{ count(a) }})</span><span class="xs faint">{{ a.last_mail }} · {{ a.sender }}</span></span></li>
              @for (n of a.notes ?? []; track $index) {
                <li [attr.data-k]="n.text === 'Kapatıldı.' ? 'done' : 'note'"><span class="td"></span><span class="col"><span>{{ n.text }}</span><span class="xs faint">{{ n.time }} · {{ n.who }}</span></span></li>
              }
            </ol>
          </section>

          <section class="dw-sec">
            <h4><ui-icon name="terminal" [size]="15" /> Teknik bilgiler</h4>
            <div class="kv">
              <div><div class="k">Sistem · sunucu</div><div class="v mono">{{ moText(a) }}</div></div>
              <div><div class="k">Alarm adı · kaynak</div><div class="v">{{ a.name }} · {{ srcOf(a) }}</div></div>
              <div><div class="k">Managed object</div><div class="v mono">{{ a.managed_object }}</div></div>
              <div><div class="k">Tür</div><div class="v">{{ a.managed_object_type }} · {{ mo.kind }}</div></div>
              <div><div class="k">Rating</div><div class="v"><span [class]="'dot ' + dot(a.rating)"></span> {{ a.rating }}</div></div>
              <div><div class="k">Kategori</div><div class="v">{{ catLabel[a.category] }}</div></div>
              <div><div class="k">Gönderen</div><div class="v mono">{{ a.sender }}</div></div>
              <div><div class="k">Başlangıç</div><div class="v mono">{{ a.start_time_raw }}</div></div>
            </div>
            @if (a.metrics?.length) {
              <div class="tbl-wrap mt-2">
                <table class="tbl">
                  <thead><tr><th>Dizin</th><th>Sunucu</th><th>İlk</th><th>Son</th></tr></thead>
                  <tbody>
                    @for (m of a.metrics; track m.metric) {
                      <tr><td class="mono">{{ m.metric }}</td><td class="mono faint">{{ m.object }}</td><td><span [class]="'dot ' + dot(m.first)"></span> {{ m.first }}</td><td><span [class]="'dot ' + dot(m.last)"></span> {{ m.last }}</td></tr>
                    }
                  </tbody>
                </table>
              </div>
            }
            @if (a.text_value && srcOf(a) === 'SolMan') { <details class="mt-2"><summary>Ham e-posta metni</summary><pre class="code mt-1">{{ a.text_value }}</pre></details> }
          </section>
        </div>
      }
    </ui-drawer>
  `,
  styles: [`
    .dw-b .tbl-wrap { border: 1px solid var(--line); border-radius: var(--r-md); }
  `],
})
export class AlarmsPage {
  data = inject(SentinelDataService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private location = inject(Location);

  sev = solmanSeverity;
  title = solmanTitle;
  insight = solmanInsight;
  aiOf = solmanAi;
  time = normalizeTime;
  dot = ratingDotTone;
  catLabel = CATEGORY_LABEL;
  sid = solmanSid;
  srcOf = solmanSource;
  stOf = solmanStatus;
  count = solmanCount;
  envOf = solmanEnv;
  slaOf = (a: SolmanAlert) => solmanSla(a, this.data.incidents());
  slaTone = slaTone;
  fmt = fmtMin;
  moOf = (a: SolmanAlert) => parseManagedObject(a.managed_object, a.managed_object_type);
  moText(a: SolmanAlert) { const mo = this.moOf(a); return [mo.sid, mo.host].filter(Boolean).join(' · ') || a.managed_object; }
  lvlLabel: Record<string, string> = { P1: 'Acil', P2: 'Yüksek', P3: 'Orta', P4: 'Düşük' };
  lvlTone: Record<string, string> = { P1: 'red', P2: 'amber', P3: 'gray', P4: 'gray' };

  filters: { key: StF; label: string }[] = [
    { key: 'open', label: 'Açık kayıtlar' }, { key: 'new', label: 'Yeni' }, { key: 'ack', label: 'Atandı' }, { key: 'work', label: 'Çalışılıyor' }, { key: 'closed', label: 'Kapandı' }, { key: 'all', label: 'Tümü' },
  ];
  private qp = this.route.snapshot.queryParamMap;
  st = signal<StF>('open');
  tenant = signal(this.qp.get('firma') ?? this.qp.get('musteri') ?? '');
  env = signal(this.qp.get('ortam') ?? '');
  pri = signal('');
  sort = signal<Sort>('pri');
  envs = ENVS;
  pris = ['P1', 'P2', 'P3', 'P4'];
  groupOpts = [{ key: 'customer', label: 'Müşteri' }, { key: 'record', label: 'Kayıt adı' }];
  q = signal('');
  sel = signal<string | null>(this.qp.get('alarm'));
  noteFor = signal<string | null>(null);
  draft = '';

  basis = computed(() => this.data.consultants().filter(c => c.modules.includes('BASIS')).sort((x, y) => x.active_tickets - y.active_tickets));
  private shortNames = computed(() => new Map(this.data.tenants().map(t => [t.tenant_id, t.short_name])));
  short = (a: SolmanAlert) => this.shortNames().get(a.tenant_id) ?? a.tenant_name;

  allGroups = computed(() => groupSolman(this.data.solman()));
  /** Durum dışındaki filtrelere (müşteri, arama) uyan gruplar; sayaçlar bunlardan hesaplanır */
  private base = computed(() => {
    const q = this.q().trim().toLocaleLowerCase('tr');
    const hit = (a: SolmanAlert) => [solmanTitle(a), a.name, a.managed_object, a.tenant_name, a.id, solmanSid(a), solmanSource(a)].some(s => s.toLocaleLowerCase('tr').includes(q));
    return this.allGroups().filter(g => (this.data.inTenant(this.tenant(), g.root.tenant_id)) && (!this.env() || solmanEnv(g.root) === this.env())
      && (!this.pri() || solmanSeverity(g.root) === this.pri()) && (!q || hit(g.root) || g.children.some(hit)));
  });
  private match = (a: SolmanAlert, f: StF) =>
    f === 'all' ? true : f === 'open' ? !a.closed : f === 'closed' ? !!a.closed : f === 'work' ? !a.closed && !!a.in_progress : f === 'ack' ? !a.closed && !!a.acknowledged_by && !a.in_progress : !a.closed && !a.acknowledged_by;
  rows = computed(() => {
    const by = this.sort();
    return this.base().filter(g => this.match(g.root, this.st())).sort((x, y) =>
      Number(!!x.root.closed) - Number(!!y.root.closed)
      || (by === 'cnt' ? y.root.mail_count - x.root.mail_count : by === 'sla' ? 0 : solmanSeverity(x.root).localeCompare(solmanSeverity(y.root)))
      || this.slaOf(x.root) - this.slaOf(y.root));
  });
  groups = computed(() => {
    const by = this.group();
    const key = by === 'customer' ? (g: SolmanGroup) => this.short(g.root) : by === 'record' ? (g: SolmanGroup) => solmanTitle(g.root) : null;
    return groupRows(this.rows(), key, this.desc());
  });
  p1(rows: SolmanGroup[]) { return rows.filter(r => solmanSeverity(r.root) === 'P1').length; }
  resetFilters() { this.st.set('open'); this.pri.set(''); this.q.set(''); }
  /* ---- Gruplama ---- */
  group = signal('customer');
  desc = signal(false);
  shut = signal<Set<string>>(new Set());
  groupLabel = computed(() => this.groupOpts.find(o => o.key === this.group())?.label ?? '');
  setGroup(k: string) { this.group.set(k); this.shut.set(new Set()); }
  toggleAll() { const k = this.groups().map(g => g.key); this.shut.set(new Set(this.shut().size >= k.length ? [] : k)); }
  toggle(k: string) { this.shut.update(s => toggled(s, k)); }
  cnt(f: StF) { return this.base().filter(g => this.match(g.root, f)).length; }

  cur = computed(() => this.data.solman().find(a => a.id === this.sel()) ?? null);
  par = computed(() => { const a = this.cur(); return a?.parent_id ? this.data.solman().find(p => p.id === a.parent_id) ?? null : null; });
  kids = computed(() => { const a = this.cur(); return a ? this.data.solman().filter(c => c.parent_id === a.id) : []; });

  initials(n: string) { return n.split(/\s+/).slice(0, 2).map(w => w[0]).join('').toLocaleUpperCase('tr'); }

  openAlarm(id: string | null) {
    this.sel.set(id);
    this.noteFor.set(null);
    this.location.replaceState(this.router.serializeUrl(this.router.createUrlTree([], { relativeTo: this.route, queryParams: { alarm: id }, queryParamsHandling: 'merge' })));
  }
  setTenant(id: string) {
    this.tenant.set(id);
    this.router.navigate([], { queryParams: { firma: id || null, musteri: null }, queryParamsHandling: 'merge', replaceUrl: true });
  }

  /** Bağlı bir alarm üzerinde işlem yapılırsa kök alarmla birlikte yapılır */
  private rootId = (a: SolmanAlert) => a.parent_id ?? a.id;
  assign(a: SolmanAlert, who: string) {
    if (!who) return;
    this.data.assignSolman(this.rootId(a), who);
    this.data.notify(`${who} atandı ve Teams'ten bilgilendirildi.`, 'success', 'Atandı');
  }
  addNote(a: SolmanAlert) {
    const t = this.draft.trim();
    if (!t) return;
    this.data.noteSolman(a.id, this.data.me(), t);
    this.draft = '';
    this.noteFor.set(null);
    this.data.notify('Not kayda eklendi.');
  }
  useFix(a: SolmanAlert, fix: string) {
    this.data.noteSolman(a.id, this.data.me(), 'Önerilen çözüm: ' + fix);
    this.data.notify('Çözüm kayda not olarak eklendi.');
  }
  close(a: SolmanAlert) {
    this.data.closeSolman(this.rootId(a), this.data.me());
    this.data.notify('Kayıt ve bağlı alarmlar kapatıldı.', 'success', 'Kapatıldı');
  }
}

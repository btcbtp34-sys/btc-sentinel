import { Location } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NgTemplateOutlet } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { SentinelDataService } from '../../data/sentinel-data.service';
import {
  CATEGORY_LABEL, SolmanAlert, groupSolman, normalizeTime, parseManagedObject, ratingDotTone, solmanAi, solmanInsight, solmanSeverity, solmanTitle,
} from '../../data/solman';
import { DrawerComponent } from '../../shared/drawer.component';
import { IconComponent } from '../../shared/icon.component';

type StF = 'open' | 'ack' | 'closed' | 'all';
const ME = 'Deniz Koç';

/**
 * Sistem alarmları: müşterilerin SolMan'lerinden e-postayla gelen alarmlar (tekilleştirilmiş, kök nedene göre gruplu).
 * Her kartta YZ önerisi, benzer geçmiş vaka ve hızlı işlemler (ata / not / kapat) var.
 * Karta basınca detay sağdaki panelde açılır (?alarm=ID); ayrı detay sayfası yok.
 */
@Component({
  selector: 'app-alarms',
  standalone: true,
  imports: [FormsModule, RouterLink, NgTemplateOutlet, IconComponent, DrawerComponent],
  template: `
    <div class="page">
      <div class="fcards" role="group" aria-label="Filtre">
        @for (f of filters; track f.key) {
          <button class="fc" [attr.data-tone]="ftTone[f.key]" [class.on]="st() === f.key" (click)="st.set(f.key)" [attr.aria-pressed]="st() === f.key">
            <span class="fc-l"><i></i>{{ f.label }}</span><span class="fc-n">{{ cnt(f.key) }}</span><span class="fc-go"></span>
          </button>
        }
      </div>
      <section class="card">
        <div class="toolbar">
          <label class="search"><ui-icon name="search" [size]="16" /><input class="input" placeholder="Alarm ara…" aria-label="Alarm ara" [ngModel]="q()" (ngModelChange)="q.set($event)"></label>
          <select class="select" aria-label="Müşteri" [ngModel]="tenant()" (ngModelChange)="setTenant($event)">
            <option value="">Tüm müşteriler</option>
            @for (t of data.tenants(); track t.tenant_id) { <option [value]="t.tenant_id">{{ t.short_name }}</option> }
          </select>
        </div>
        <ul class="ilist">
          @for (g of rows(); track g.root.id) {
            @let a = g.root;
            @let sv = sev(a);
            @let ai = aiOf(a);
            <li>
              <div class="it rc" role="button" tabindex="0" [class.on]="sel() === a.id" (click)="openAlarm(a.id)" (keydown.enter)="openAlarm(a.id)">
                <span class="lvl"><span [class]="'dot ' + lvlTone[sv]"></span>{{ lvlLabel[sv] }}</span>
                <span class="body">
                  <span class="ttl">{{ title(a) }}</span>
                  <span class="sub">{{ insight(a) }}</span>
                  <span class="meta">
                    <span>{{ short(a) }}</span>
                    @if (g.children.length) { <span>Kök neden · +{{ g.children.length }} bağlı alarm</span> }
                    @if (a.incident_id) { <span>Olay açıldı</span> } @else { <span>{{ a.mail_count }} e-posta</span> }
                    @if (a.notes?.length) { <span>{{ a.notes!.length }} not</span> }
                  </span>

                  @if (!a.closed) {
                    <span class="rc-ai">
                      <div class="sg">
                        <span class="ic"><ui-icon name="sparkles" [size]="15" /></span>
                        <span class="tx"><b>YZ ÖNERİSİ · %{{ ai.confidence }} GÜVEN</b><span>{{ ai.suggestion }}</span></span>
                      </div>
                      <div class="pc">
                        <span class="ic"><ui-icon name="history" [size]="15" /></span>
                        @if (ai.past.length) {
                          <span class="tx"><b>{{ ai.past.length }} BENZER GEÇMİŞ VAKA · EN YAKINI %{{ ai.past[0].similarity }}</b><span>{{ ai.past[0].who }} {{ ai.past[0].took }}'da çözdü ({{ ai.past[0].when }})</span></span>
                        } @else {
                          <span class="tx"><b>BENZER VAKA YOK</b><span>Bu tür alarm ilk kez görülüyor.</span></span>
                        }
                      </div>
                    </span>
                  }

                  <ng-container *ngTemplateOutlet="acts; context: { $implicit: a }" />
                </span>
                <span class="side">{{ a.last_mail }}</span>
              </div>
            </li>
          } @empty {
            <li class="empty-s">Bu filtrede alarm yok.</li>
          }
        </ul>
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
            <span class="glass-pill" [class.hot]="!a.acknowledged_by && !a.closed">{{ a.closed ? 'Kapatıldı' : a.acknowledged_by ? 'Atandı' : 'Açık' }}</span>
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
              <li data-k="start"><span class="td"></span><span class="col"><span>Alarm başladı</span><span class="xs faint">{{ time(a.start_time_raw) }} · SolMan</span></span></li>
              <li><span class="td"></span><span class="col"><span>Son e-posta geldi ({{ a.mail_count }} e-posta toplam)</span><span class="xs faint">{{ a.last_mail }} · {{ a.sender }}</span></span></li>
              @for (n of a.notes ?? []; track $index) {
                <li [attr.data-k]="n.text === 'Kapatıldı.' ? 'done' : 'note'"><span class="td"></span><span class="col"><span>{{ n.text }}</span><span class="xs faint">{{ n.time }} · {{ n.who }}</span></span></li>
              }
            </ol>
          </section>

          <section class="dw-sec">
            <h4><ui-icon name="terminal" [size]="15" /> Teknik bilgiler</h4>
            <div class="kv">
              <div><div class="k">Sistem · sunucu</div><div class="v mono">{{ moText(a) }}</div></div>
              <div><div class="k">SolMan alarmı</div><div class="v">{{ a.name }}</div></div>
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
            @if (a.text_value) { <details class="mt-2"><summary>Ham e-posta metni</summary><pre class="code mt-1">{{ a.text_value }}</pre></details> }
          </section>
        </div>
      }
    </ui-drawer>
  `,
  styles: [`
    .toolbar .search { width: 260px; }
    .toolbar .select { min-width: 180px; }
    .ilist .sub { display: -webkit-box; -webkit-line-clamp: 1; -webkit-box-orient: vertical; overflow: hidden; }
    .tbl-wrap { border: 1px solid var(--line); border-radius: var(--r-md); }
    @media (max-width: 760px) { .toolbar .search, .toolbar .select { flex: 1; width: auto; min-width: 0; } }
  `],
})
export class AlarmsPage {
  ftTone: Record<string, string> = { open: 'red', ack: 'blue', closed: 'green', all: 'violet' };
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
  moOf = (a: SolmanAlert) => parseManagedObject(a.managed_object, a.managed_object_type);
  moText(a: SolmanAlert) { const mo = this.moOf(a); return [mo.sid, mo.host].filter(Boolean).join(' · ') || a.managed_object; }
  lvlLabel: Record<string, string> = { P1: 'Acil', P2: 'Yüksek', P3: 'Orta', P4: 'Düşük' };
  lvlTone: Record<string, string> = { P1: 'red', P2: 'amber', P3: 'gray', P4: 'gray' };

  filters: { key: StF; label: string }[] = [
    { key: 'open', label: 'Açık' }, { key: 'ack', label: 'Atanan' }, { key: 'closed', label: 'Kapanan' }, { key: 'all', label: 'Tümü' },
  ];
  private qp = this.route.snapshot.queryParamMap;
  st = signal<StF>('open');
  tenant = signal(this.qp.get('musteri') ?? '');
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
    const hit = (a: SolmanAlert) => [solmanTitle(a), a.name, a.managed_object, a.tenant_name].some(s => s.toLocaleLowerCase('tr').includes(q));
    return this.allGroups().filter(g => (!this.tenant() || g.root.tenant_id === this.tenant()) && (!q || hit(g.root) || g.children.some(hit)));
  });
  private match = (a: SolmanAlert, f: StF) =>
    f === 'all' ? true : f === 'closed' ? !!a.closed : f === 'ack' ? !a.closed && !!a.acknowledged_by : !a.closed && !a.acknowledged_by;
  rows = computed(() => this.base().filter(g => this.match(g.root, this.st())));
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
    this.router.navigate([], { queryParams: { musteri: id || null }, queryParamsHandling: 'merge', replaceUrl: true });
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
    this.data.noteSolman(a.id, ME, t);
    this.draft = '';
    this.noteFor.set(null);
    this.data.notify('Not kayda eklendi.');
  }
  useFix(a: SolmanAlert, fix: string) {
    this.data.noteSolman(a.id, ME, 'Önerilen çözüm: ' + fix);
    this.data.notify('Çözüm kayda not olarak eklendi.');
  }
  close(a: SolmanAlert) {
    this.data.closeSolman(this.rootId(a), ME);
    this.data.notify('Kayıt ve bağlı alarmlar kapatıldı.', 'success', 'Kapatıldı');
  }
}

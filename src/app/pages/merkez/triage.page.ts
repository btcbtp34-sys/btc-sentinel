import { Location } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NgTemplateOutlet } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Incident } from '../../data/models';
import { plainTitle } from '../../data/plain';
import { SentinelDataService } from '../../data/sentinel-data.service';
import { SolmanAlert, solmanTitle } from '../../data/solman';
import { DrawerComponent } from '../../shared/drawer.component';
import { fmtMin, statusInfo } from '../../shared/format';
import { IconComponent } from '../../shared/icon.component';

type F = 'new' | 'active' | 'done' | 'all';

/**
 * Triage kuyruğu: her kartta YZ önerisi, benzer geçmiş vaka ve hızlı işlemler (ata / not / kapat).
 * Karta basınca detay sağdaki panelde açılır (?olay=ID); ayrı detay sayfası yok.
 */
@Component({
  selector: 'app-triage',
  standalone: true,
  imports: [FormsModule, RouterLink, NgTemplateOutlet, IconComponent, DrawerComponent],
  template: `
    <div class="page">
      <div class="fcards" role="group" aria-label="Filtre">
        @for (f of filters; track f.key) {
          <button class="fc" [attr.data-tone]="ftTone[f.key]" [class.on]="filter() === f.key" (click)="filter.set(f.key)" [attr.aria-pressed]="filter() === f.key">
            <span class="fc-l"><i></i>{{ f.label }}</span><span class="fc-n">{{ cnt(f.key) }}</span><span class="fc-go"></span>
          </button>
        }
      </div>
      <section class="card">
        <div class="toolbar">
          <label class="search"><ui-icon name="search" [size]="16" /><input class="input" placeholder="Olay ara…" aria-label="Olay ara" [ngModel]="q()" (ngModelChange)="q.set($event)"></label>
          <select class="select" aria-label="Müşteri" [ngModel]="tenant()" (ngModelChange)="tenant.set($event)">
            <option value="">Tüm müşteriler</option>
            @for (t of data.tenants(); track t.tenant_id) { <option [value]="t.tenant_id">{{ t.short_name }}</option> }
          </select>
        </div>
        <ul class="ilist">
          @for (i of rows(); track i.incident_id) {
            @let ai = i.ai_analysis;
            @let top = ai.rag_matches[0];
            <li>
              <div class="it rc" role="button" tabindex="0" [class.on]="sel() === i.incident_id" (click)="openInc(i.incident_id)" (keydown.enter)="openInc(i.incident_id)">
                <span class="lvl"><span [class]="'dot ' + lvlTone[i.severity]"></span>{{ lvlLabel[i.severity] }}</span>
                <span class="body">
                  <span class="ttl">{{ title(i) }}</span>
                  <span class="sub">{{ i.friendly_description }}</span>
                  <span class="meta"><span>{{ short(i) }}</span><span>{{ st(i) }}</span><span>{{ i.module }} · {{ i.tcode }}</span><span>{{ i.affected_users }} kullanıcı</span></span>

                  @if (!done(i)) {
                    <span class="rc-ai">
                      <div class="sg">
                        <span class="ic"><ui-icon name="sparkles" [size]="15" /></span>
                        <span class="tx"><b>YZ ÖNERİSİ · %{{ ai.confidence_score }} GÜVEN</b><span>{{ suggestion(i) }}</span></span>
                      </div>
                      <div class="pc">
                        <span class="ic"><ui-icon name="history" [size]="15" /></span>
                        @if (top) {
                          <span class="tx"><b>{{ ai.rag_matches.length }} BENZER GEÇMİŞ VAKA · EN YAKINI %{{ top.similarity_pct }}</b><span>{{ top.resolution_note }}</span></span>
                        } @else {
                          <span class="tx"><b>BENZER VAKA YOK</b><span>Bu hata ilk kez görülüyor.</span></span>
                        }
                      </div>
                    </span>
                  }

                  <ng-container *ngTemplateOutlet="acts; context: { $implicit: i }" />
                </span>
                <span class="side">{{ done(i) ? 'Çözüldü' : fmt(i.sla_remaining_minutes) + ' kaldı' }}</span>
              </div>
            </li>
          } @empty {
            <li class="empty-s">Bu filtrede olay yok.</li>
          }
        </ul>
      </section>
    </div>

    <!-- Hızlı işlemler: kartta ve panelde aynı -->
    <ng-template #acts let-i>
      @let unassigned = i.status === 'AI_TRIAGED';
      <span class="rc-acts" (click)="$event.stopPropagation()" (keydown.enter)="$event.stopPropagation()">
        @if (done(i)) {
          <span class="pbtn done"><ui-icon name="checkCircle" [size]="14" /> Çözüldü · {{ i.assigned_consultant.name }}</span>
        } @else {
          <label class="pbtn" [class.who]="!unassigned" [title]="unassigned ? 'Danışman ata' : 'Yeniden ata'">
            @if (unassigned) { <ui-icon name="userCheck" [size]="14" /> Ata <span class="faint">· önerilen {{ recommended(i) }}</span> }
            @else { <span class="av navy">{{ initials(i.assigned_consultant.name) }}</span> {{ i.assigned_consultant.name }} }
            <ui-icon name="chevronDown" [size]="13" />
            <select [ngModel]="unassigned ? '' : i.assigned_consultant.name" (ngModelChange)="assign(i, $event)" aria-label="Danışman ata">
              <option value="" disabled>Danışman seçin</option>
              @for (c of candidates(i); track c.name) { <option [value]="c.name">{{ c.name }} ({{ c.active_tickets }}/{{ c.capacity }} iş){{ c.name === recommended(i) ? ' · önerilen' : '' }}</option> }
            </select>
          </label>
          <button class="pbtn" type="button" (click)="noteFor.set(noteFor() === i.incident_id ? null : i.incident_id)"><ui-icon name="message" [size]="14" /> Not ekle</button>
          <button class="pbtn ok" type="button" (click)="close(i)"><ui-icon name="check" [size]="14" /> Kaydı kapat</button>
        }
      </span>
      @if (noteFor() === i.incident_id) {
        <span class="rc-note" (click)="$event.stopPropagation()" (keydown.enter)="$event.stopPropagation()">
          <input class="input" [(ngModel)]="draft" (keydown.enter)="addNote(i)" placeholder="Notunuzu yazın…" aria-label="Not">
          <button class="btn sm primary" [disabled]="!draft.trim()" (click)="addNote(i)">Kaydet</button>
          <button class="btn sm ghost" (click)="noteFor.set(null)">Vazgeç</button>
        </span>
      }
    </ng-template>

    <!-- Detay paneli -->
    <ui-drawer [open]="!!cur()" label="Olay detayı" (closed)="openInc(null)">
      @if (cur(); as i) {
        @let ai = i.ai_analysis;
        @let open = !done(i);
        <header class="dw-head" [class.red]="i.severity === 'P1' && open" [class.amber]="i.severity === 'P2' && open">
          <div class="glass-pills">
            <span class="glass-pill"><span [class]="'dot ' + lvlTone[i.severity]"></span><b>{{ lvlLabel[i.severity] }}</b></span>
            <span class="glass-pill" [class.hot]="i.status === 'AI_TRIAGED'">{{ st(i) }}</span>
            <span class="glass-pill"><ui-icon name="building" [size]="14" /> {{ i.tenant_name }}</span>
            <span class="glass-pill"><ui-icon name="timer" [size]="14" /> {{ open ? fmt(i.sla_remaining_minutes) + ' kaldı' : 'Çözüldü' }}</span>
            <span class="glass-pill mono">{{ i.incident_id }}</span>
          </div>
          <h2>{{ title(i) }}</h2>
          <p>{{ i.friendly_description }}</p>
        </header>
        <div class="dw-acts"><ng-container *ngTemplateOutlet="acts; context: { $implicit: i }" /></div>

        <div class="dw-b">
          <section class="dw-sec">
            <h4><ui-icon name="sparkles" [size]="15" /> Yapay zekâ önerisi <span class="grow"></span><span class="conf-p">%{{ ai.confidence_score }} güven</span></h4>
            <div class="ai-box">
              <p class="lead">{{ ai.root_cause_summary }}</p>
              @if (ai.key_user_self_service.length) {
                <ol class="steps">@for (x of ai.key_user_self_service; track $index) { <li><b>{{ $index + 1 }}</b><span>{{ x }}</span></li> }</ol>
              }
              <div class="chips">
                <span class="chip"><span class="k">Modül</span> {{ ai.predicted_module }}</span>
                <span class="chip"><span class="k">Tür</span> {{ ai.error_type }}</span>
                @for (o of ai.suggested_objects; track o) { <span class="chip mono">{{ o }}</span> }
              </div>
            </div>
          </section>

          @if (ai.rag_matches.length) {
            <section class="dw-sec">
              <h4><ui-icon name="history" [size]="15" /> Benzer geçmiş vakalar</h4>
              <ul class="past">
                @for (r of ai.rag_matches; track r.similar_ticket_id) {
                  <li>
                    <span class="pct">%{{ r.similarity_pct }}<small>benzer</small></span>
                    <span class="pb">
                      <span>{{ r.resolution_note }}</span>
                      <span class="pm">{{ r.tenant_label }} · <span class="mono">{{ r.similar_ticket_id }}</span></span>
                      @if (open) { <button class="lnk" (click)="useFix(i, r.resolution_note)"><ui-icon name="copy" [size]="13" /> Çözümü nota ekle</button> }
                    </span>
                  </li>
                }
              </ul>
            </section>
          }

          @if (solmanFor(i).length) {
            <section class="dw-sec">
              <h4><ui-icon name="siren" [size]="15" /> Bağlı sistem alarmı</h4>
              <ul class="dw-links">
                @for (a of solmanFor(i); track a.id) {
                  <li><a routerLink="/merkez/alarmlar" [queryParams]="{ alarm: a.id }"><ui-icon name="siren" [size]="16" /><span class="grow"><span class="xs faint">{{ a.name }} · {{ a.mail_count }} e-posta</span><b>{{ smTitle(a) }}</b></span><ui-icon name="arrowRight" [size]="15" /></a></li>
                }
              </ul>
            </section>
          }

          <section class="dw-sec">
            <h4><ui-icon name="message" [size]="15" /> Notlar ve geçmiş</h4>
            <ol class="tl2">
              @for (e of i.timeline; track $index) {
                <li [attr.data-k]="e.action.startsWith('Çözüldü') ? 'done' : e.kind"><span class="td"></span><span class="col"><span>{{ e.action }}</span><span class="xs faint">{{ e.time }} · {{ e.actor }}</span></span></li>
              }
            </ol>
          </section>

          <section class="dw-sec">
            <h4><ui-icon name="terminal" [size]="15" /> Teknik bilgiler</h4>
            <div class="kv">
              <div><div class="k">Kaynak · işlem</div><div class="v mono">{{ i.source_type }} · {{ i.tcode }}</div></div>
              <div><div class="k">Tekrar</div><div class="v">{{ i.occurrence_count }} kayıt · {{ i.affected_users }} kullanıcı</div></div>
              @if (i.itsm_ticket) { <div><div class="k">ITSM kaydı</div><div class="v mono">{{ i.itsm_ticket }}</div></div> }
              <div><div class="k">Öncelik puanı</div><div class="v">{{ i.priority_score }} / 100</div></div>
              @for (kv of entries(i.sap_technical); track kv[0]) { <div><div class="k">{{ kv[0] }}</div><div class="v mono">{{ kv[1] }}</div></div> }
            </div>
            @if (i.call_stack.length) {
              <details class="mt-2"><summary>Çağrı yığını ({{ i.call_stack.length }} satır)</summary><pre class="code mt-1">{{ i.call_stack.join('\n') }}</pre></details>
            }
          </section>
        </div>
      }
    </ui-drawer>
  `,
  styles: [`
    .toolbar .search { width: 260px; }
    .toolbar .select { min-width: 180px; }
    .ilist .sub { display: -webkit-box; -webkit-line-clamp: 1; -webkit-box-orient: vertical; overflow: hidden; }
    .chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 14px; }
    .chip { display: inline-flex; align-items: center; gap: 6px; height: 26px; padding: 0 11px; border-radius: var(--pill); background: #fff; font-size: 12.5px; }
    .chip .k { color: var(--text-3); }
    .chip.mono { font-size: 12px; color: var(--c-violet-text); }
    .pbtn .faint { font-weight: 500; }
    @media (max-width: 760px) { .toolbar .search, .toolbar .select { flex: 1; width: auto; min-width: 0; } }
  `],
})
export class TriagePage {
  ftTone: Record<string, string> = { new: 'peach', active: 'blue', done: 'green', all: 'violet' };
  data = inject(SentinelDataService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private location = inject(Location);

  title = plainTitle;
  smTitle = solmanTitle;
  fmt = fmtMin;
  st = (i: Incident) => statusInfo(i.status).label;
  lvlLabel: Record<string, string> = { P1: 'Acil', P2: 'Yüksek', P3: 'Orta', P4: 'Düşük' };
  lvlTone: Record<string, string> = { P1: 'red', P2: 'amber', P3: 'gray', P4: 'gray' };

  filters: { key: F; label: string }[] = [
    { key: 'new', label: 'Yeni' }, { key: 'active', label: 'Süren' }, { key: 'done', label: 'Çözülen' }, { key: 'all', label: 'Tümü' },
  ];
  private qp = this.route.snapshot.queryParamMap;
  filter = signal<F>(this.qp.get('musteri') ? 'all' : 'new');
  tenant = signal(this.qp.get('musteri') ?? '');
  q = signal('');
  sel = signal<string | null>(this.qp.get('olay'));
  noteFor = signal<string | null>(null);
  draft = '';

  private shortNames = computed(() => new Map(this.data.tenants().map(t => [t.tenant_id, t.short_name])));
  short = (i: Incident) => this.shortNames().get(i.tenant_id) ?? i.tenant_name;
  done = (i: Incident) => i.status === 'RESOLVED' || i.status === 'CLOSED';
  suggestion = (i: Incident) => i.ai_analysis.key_user_self_service[0] ?? i.ai_analysis.root_cause_summary;

  private match(i: Incident, f: F) {
    if (f === 'new') return i.status === 'AI_TRIAGED';
    if (f === 'active') return i.status !== 'AI_TRIAGED' && !this.done(i);
    if (f === 'done') return this.done(i);
    return true;
  }
  cnt(f: F) { return this.data.incidents().filter(i => !this.tenant() || i.tenant_id === this.tenant()).filter(i => this.match(i, f)).length; }
  rows = computed(() => {
    const q = this.q().trim().toLocaleLowerCase('tr');
    return this.data.incidents()
      .filter(i => !this.tenant() || i.tenant_id === this.tenant())
      .filter(i => this.match(i, this.filter()))
      .filter(i => !q || `${plainTitle(i)} ${i.tenant_name}`.toLocaleLowerCase('tr').includes(q))
      .sort((a, b) => b.priority_score - a.priority_score);
  });
  cur = computed(() => this.data.incidents().find(i => i.incident_id === this.sel()) ?? null);

  entries(o: Record<string, string>) { return Object.entries(o); }
  initials(n: string) { return n.split(/\s+/).filter(w => /^\p{L}/u.test(w)).slice(0, 2).map(w => w[0]).join('').toLocaleUpperCase('tr'); }
  candidates(i: Incident) {
    const all = this.data.consultants();
    const fit = all.filter(c => c.modules.includes(i.module)).sort((a, b) => a.active_tickets - b.active_tickets);
    return fit.length ? fit : all;
  }
  recommended(i: Incident) { return this.candidates(i)[0]?.name ?? i.assigned_consultant.name; }
  /** Bu olaya bağlı SolMan alarmları: doğrudan bağlı olanlar ve onların sonucu olan alarmlar */
  solmanFor(i: Incident): SolmanAlert[] {
    const all = this.data.solman();
    const direct = all.filter(a => a.incident_id === i.incident_id);
    return [...direct, ...all.filter(a => a.parent_id && direct.some(d => d.id === a.parent_id))];
  }

  openInc(id: string | null) {
    this.sel.set(id);
    this.noteFor.set(null);
    this.location.replaceState(this.router.serializeUrl(this.router.createUrlTree([], { relativeTo: this.route, queryParams: { olay: id }, queryParamsHandling: 'merge' })));
  }
  assign(i: Incident, name: string) {
    if (!name) return;
    this.data.reassign(i.incident_id, name);
    this.data.notify(`${name} atandı ve Teams'ten bilgilendirildi.`, 'success', 'Atandı');
  }
  addNote(i: Incident) {
    const t = this.draft.trim();
    if (!t) return;
    this.data.addComment(i.incident_id, 'Operasyon', t, 'consultant');
    this.draft = '';
    this.noteFor.set(null);
    this.data.notify('Not kayda eklendi.');
  }
  useFix(i: Incident, note: string) {
    this.data.addComment(i.incident_id, 'Operasyon', 'Önerilen çözüm: ' + note, 'consultant');
    this.data.notify('Çözüm kayda not olarak eklendi.');
  }
  close(i: Incident) {
    this.data.setStatus(i.incident_id, 'RESOLVED', 'Çözüldü', i.assigned_consultant.name, 'Çözüldü, kayıt kapatıldı.');
    this.data.notify('Kayıt kapatıldı.', 'success', 'Kapatıldı');
  }
}

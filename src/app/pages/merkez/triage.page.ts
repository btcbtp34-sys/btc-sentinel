import { Location } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NgTemplateOutlet } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Incident } from '../../data/models';
import { plainTitle } from '../../data/plain';
import { SentinelDataService } from '../../data/sentinel-data.service';
import { SolmanAlert, solmanCount, solmanTitle } from '../../data/solman';
import { GroupByComponent } from '../../shared/group-by.component';
import { groupRows, toggled } from '../../shared/grouping';
import { KpiKey, KpisComponent } from '../../shared/kpis.component';
import { UnreachedComponent } from '../../shared/unreached.component';
import { ENVS, prdSid } from '../../data/systems';
import { DrawerComponent } from '../../shared/drawer.component';
import { fmtMin, slaTone, statusInfo } from '../../shared/format';
import { FlowComponent, FlowStep } from '../../shared/flow.component';
import { IconComponent } from '../../shared/icon.component';

type F = 'open' | 'new' | 'active' | 'done' | 'all';
type Sort = 'pri' | 'sla' | 'cnt';

/**
 * Triage kuyruğu: sık satırlı tablo; müşteri ya da kayıt adına göre gruplanabilir, danışman satırdan atanır.
 * Satıra basınca YZ önerisi, geçmiş vakalar ve işlemler sağdaki panelde açılır (?olay=ID).
 */
@Component({
  selector: 'app-triage',
  standalone: true,
  imports: [FormsModule, RouterLink, NgTemplateOutlet, IconComponent, DrawerComponent, KpisComponent, GroupByComponent, UnreachedComponent, FlowComponent],
  template: `
    <div class="page dense">
      <ui-unreached />
      <ui-kpis [tenant]="tenant()" [env]="env()" (pick)="onKpi($event)" />
      <section class="card">
        <div class="toolbar dt-bar">
          <ui-group-by [options]="groupOpts" [value]="group()" (valueChange)="setGroup($event)" [(desc)]="desc" [closed]="!!groups().length && shut().size >= groups().length" (all)="toggleAll()" />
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
          <select class="select sm" aria-label="Öncelik" [ngModel]="pri()" (ngModelChange)="pri.set($event)">
            <option value="">Tüm öncelikler</option>
            @for (p of pris; track p) { <option [value]="p">{{ p }} · {{ lvlLabel[p] }}</option> }
          </select>
          <select class="select sm" aria-label="Durum" [ngModel]="filter()" (ngModelChange)="filter.set($event)">
            @for (f of filters; track f.key) { <option [value]="f.key">{{ f.label }} ({{ cnt(f.key) }})</option> }
          </select>
          <select class="select sm" aria-label="Sırala" [ngModel]="sort()" (ngModelChange)="sort.set($event)">
            <option value="pri">Önceliğe göre</option><option value="sla">Kalan süreye göre</option><option value="cnt">Tekrar sayısına göre</option>
          </select>
          <span class="grow"></span>
          <label class="search"><ui-icon name="search" [size]="14" /><input class="input sm" placeholder="Müşteri, SID, olay ara…" aria-label="Ara" [ngModel]="q()" (ngModelChange)="q.set($event)"></label>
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
                  @for (i of g.rows; track i.incident_id) {
                    @let wait = i.status === 'AI_TRIAGED';
                    <tr class="rw" tabindex="0" [class.on]="sel() === i.incident_id" [class.off]="done(i)" (click)="openInc(i.incident_id)" (keydown.enter)="openInc(i.incident_id)">
                      <td><span class="lvl" [title]="lvlLabel[i.severity]"><span [class]="'dot ' + lvlTone[i.severity]"></span>{{ i.severity }}</span></td>
                      <td><span class="t1">{{ title(i) }}</span><span class="t2 mono">{{ solmanFor(i).length ? solmanFor(i)[0].id + ' · ' : '' }}{{ i.incident_id }}</span></td>
                      <td><span class="t0">{{ short(i) }}</span><span class="t2 mono">{{ sid(i.tenant_id) }} / PRD</span></td>
                      <td>{{ i.source_type }}<span class="t2">{{ i.module }} · {{ i.tcode }}</span></td>
                      <td><span [class]="'tag sm ' + (done(i) ? 'green' : wait ? 'amber' : 'blue')">{{ st(i) }}</span></td>
                      <td (click)="$event.stopPropagation()" (keydown.enter)="$event.stopPropagation()">
                        @if (done(i)) { {{ i.assigned_consultant.name }} } @else {
                          <label class="ow" [class.none]="wait" [title]="wait ? 'Önerilen: ' + recommended(i) : 'Yeniden ata'">{{ wait ? 'Atanmadı' : i.assigned_consultant.name }} <ui-icon name="chevronDown" [size]="12" />
                            <select [ngModel]="wait ? '' : i.assigned_consultant.name" (ngModelChange)="assign(i, $event)" aria-label="Danışman ata">
                              <option value="" disabled>Danışman seçin</option>
                              @for (c of candidates(i); track c.name) { <option [value]="c.name">{{ c.name }} ({{ c.active_tickets }}/{{ c.capacity }} iş){{ c.name === recommended(i) ? ' · önerilen' : '' }}</option> }
                            </select>
                          </label>
                        }
                      </td>
                      <td>{{ i.occurrence_count }}@if (solmanFor(i).length) { <span class="faint"> · {{ solmanFor(i).length }} bağlı</span> }</td>
                      <td>@if (done(i)) { <span class="faint">—</span> } @else { <span [class]="'tag sm ' + slaTone(i.sla_remaining_minutes)">{{ fmt(i.sla_remaining_minutes) }}</span> }</td>
                    </tr>
                  }
                }
              }
              @if (!rows().length) { <tr><td colspan="8" class="empty-s">Bu filtrede olay yok.</td></tr> }
            </tbody>
          </table>
        </div>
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
            <h4><ui-icon name="activity" [size]="15" /> Akış <span class="grow"></span><span class="small muted">Yalnızca BTC ekibi görür</span></h4>
            <ui-flow [steps]="flow(i)" />
          </section>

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
                  <li><a routerLink="/merkez/alarmlar" [queryParams]="{ alarm: a.id }"><ui-icon name="siren" [size]="16" /><span class="grow"><span class="xs faint">{{ a.name }} · {{ smCount(a) }}</span><b>{{ smTitle(a) }}</b></span><ui-icon name="arrowRight" [size]="15" /></a></li>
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
    .chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 14px; }
    .chip { display: inline-flex; align-items: center; gap: 6px; height: 26px; padding: 0 11px; border-radius: var(--pill); background: var(--surface); font-size: 12.5px; }
    .chip .k { color: var(--text-3); }
    .chip.mono { font-size: 12px; color: var(--c-violet-text); }
    .pbtn .faint { font-weight: 500; }
  `],
})
export class TriagePage {
  data = inject(SentinelDataService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private location = inject(Location);

  title = plainTitle;
  smTitle = solmanTitle;
  smCount = solmanCount;
  fmt = fmtMin;
  st = (i: Incident) => statusInfo(i.status).label;
  lvlLabel: Record<string, string> = { P1: 'Acil', P2: 'Yüksek', P3: 'Orta', P4: 'Düşük' };
  lvlTone: Record<string, string> = { P1: 'red', P2: 'amber', P3: 'gray', P4: 'gray' };

  filters: { key: F; label: string }[] = [
    { key: 'open', label: 'Açık kayıtlar' }, { key: 'new', label: 'Atama bekleyen' }, { key: 'active', label: 'Süren' }, { key: 'done', label: 'Çözülen' }, { key: 'all', label: 'Tümü' },
  ];
  private qp = this.route.snapshot.queryParamMap;
  filter = signal<F>(this.qp.get('durum') === 'new' ? 'new' : 'open');
  tenant = signal(this.qp.get('firma') ?? this.qp.get('musteri') ?? '');
  env = signal(this.qp.get('ortam') ?? '');
  pri = signal(this.qp.get('oncelik') ?? '');
  sort = signal<Sort>('pri');
  envs = ENVS;
  pris = ['P1', 'P2', 'P3', 'P4'];
  sid = prdSid;
  slaTone = slaTone;
  groupOpts = [{ key: 'customer', label: 'Müşteri' }, { key: 'record', label: 'Kayıt adı' }];
  q = signal('');
  sel = signal<string | null>(this.qp.get('olay'));
  /** Olayın akışı, geçmiş kayıtlarından çıkarılır */
  flow(i: Incident): FlowStep[] {
    const t = i.timeline, isAssign = (a: string) => /atandı|yönlendirildi/i.test(a), done = this.done(i), free = i.status === 'AI_TRIAGED';
    const ai = t.find(e => e.kind === 'ai'), given = [...t].reverse().find(e => isAssign(e.action)), msg = t.filter(e => e.kind === 'customer');
    const end = done ? t.at(-1) : undefined, work = [...t].reverse().find(e => e.kind === 'consultant' && !isAssign(e.action) && e !== end);
    return [
      { icon: 'zap', label: 'Algılandı', note: i.source_type, time: t[0]?.time, state: 'done' },
      { icon: 'sparkles', label: 'Önceliklendirildi', note: this.lvlLabel[i.severity], time: ai?.time, state: 'done' },
      free ? { icon: 'userCheck', label: 'Atama', state: 'wait' } : { icon: 'userCheck', label: 'Atandı', note: i.assigned_consultant.name, time: given?.time, state: 'done' },
      work ? { icon: 'edit', label: free ? 'Not eklendi' : 'İşlem yapıldı', note: work.actor, time: work.time, state: 'done' } : { icon: 'edit', label: 'İşlem', state: done ? 'skip' : 'wait' },
      ...(msg.length ? [{ icon: 'message', label: 'Müşteri yazdı', note: `${msg.length} mesaj`, time: msg.at(-1)!.time, state: 'done' } as FlowStep] : []),
      { icon: 'check', label: done ? 'Sorun çözüldü' : 'Çözüm', time: end?.time, state: done ? 'done' : 'wait' },
    ];
  }
  noteFor = signal<string | null>(null);
  draft = '';

  private shortNames = computed(() => new Map(this.data.tenants().map(t => [t.tenant_id, t.short_name])));
  short = (i: Incident) => this.shortNames().get(i.tenant_id) ?? i.tenant_name;
  done = (i: Incident) => i.status === 'RESOLVED' || i.status === 'CLOSED';
  suggestion = (i: Incident) => i.ai_analysis.key_user_self_service[0] ?? i.ai_analysis.root_cause_summary;

  private match(i: Incident, f: F) {
    if (f === 'open') return !this.done(i);
    if (f === 'new') return i.status === 'AI_TRIAGED';
    if (f === 'active') return i.status !== 'AI_TRIAGED' && !this.done(i);
    if (f === 'done') return this.done(i);
    return true;
  }
  /** Durum dışındaki filtrelere uyan olaylar; sayaçlar bunlardan hesaplanır. Olaylar yalnızca canlı sistemden (PRD) toplanır */
  private base = computed(() => {
    const q = this.q().trim().toLocaleLowerCase('tr');
    return this.data.incidents().filter(i => (this.data.inTenant(this.tenant(), i.tenant_id)) && (!this.env() || this.env() === 'PRD')
      && (!this.pri() || i.severity === this.pri())
      && (!q || `${plainTitle(i)} ${i.tenant_name} ${i.incident_id} ${i.itsm_ticket} ${prdSid(i.tenant_id)}`.toLocaleLowerCase('tr').includes(q)));
  });
  cnt(f: F) { return this.base().filter(i => this.match(i, f)).length; }
  rows = computed(() => {
    const by = this.sort();
    return this.base().filter(i => this.match(i, this.filter())).sort((a, b) =>
      Number(this.done(a)) - Number(this.done(b))
      || (by === 'cnt' ? b.occurrence_count - a.occurrence_count : by === 'sla' ? 0 : a.severity.localeCompare(b.severity))
      || a.sla_remaining_minutes - b.sla_remaining_minutes);
  });
  groups = computed(() => {
    const by = this.group();
    return groupRows(this.rows(), by === 'customer' ? (i: Incident) => this.short(i) : by === 'record' ? plainTitle : null, this.desc());
  });
  p1(rows: Incident[]) { return rows.filter(r => r.severity === 'P1').length; }
  onKpi(k: KpiKey) { this.q.set(''); this.pri.set(k === 'critical' ? 'P1' : ''); this.filter.set(k === 'unassigned' ? 'new' : 'open'); }

  /* ---- Gruplama ---- */
  group = signal('customer');
  desc = signal(false);
  shut = signal<Set<string>>(new Set());
  groupLabel = computed(() => this.groupOpts.find(o => o.key === this.group())?.label ?? '');
  setGroup(k: string) { this.group.set(k); this.shut.set(new Set()); }
  toggleAll() { const k = this.groups().map(g => g.key); this.shut.set(new Set(this.shut().size >= k.length ? [] : k)); }
  toggle(k: string) { this.shut.update(s => toggled(s, k)); }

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

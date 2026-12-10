import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Incident } from '../data/models';
import { CUSTOMER_STATE_LABEL, customerState, plainTitle } from '../data/plain';
import { SolmanAlert, solmanSeverity, solmanTitle } from '../data/solman';
import { SentinelDataService } from '../data/sentinel-data.service';
import { fmtMin, slaTone, statusInfo } from './format';
import { BandComponent } from './band.component';
import { IconComponent } from './icon.component';

const LVL_LABEL: Record<string, string> = { P1: 'Acil', P2: 'Yüksek', P3: 'Orta', P4: 'Düşük' };
const LVL_TONE: Record<string, string> = { P1: 'red', P2: 'amber', P3: 'gray', P4: 'gray' };
const BAND_TONE: Record<string, string> = { P1: 'red', P2: 'amber' };

/**
 * Olay detayı (ortak kalıp): koyu üst bant (geri + haplar + başlık), altında bilgi kutucukları + karar kartı,
 * altında iki sütun: solda analiz/adımlar/teknik, sağda benzer vakalar/alarmlar/zaman çizelgesi.
 * mode = 'ekip' (BTC) | 'musteri' (portal).
 */
@Component({
  selector: 'app-incident-detail',
  standalone: true,
  imports: [FormsModule, RouterLink, IconComponent, BandComponent],
  template: `
    @let i = incident();
    @let ai = i.ai_analysis;
    @let open = i.status !== 'RESOLVED' && i.status !== 'CLOSED';
    @let ekip = mode() === 'ekip';

    <!-- Üst bant -->
    <ui-band solo [tone]="bandTone[i.severity] || 'green'" [title]="title(i)" [text]="i.friendly_description">
      @if (back()) {
        <a band-top class="back" [routerLink]="back()"><ui-icon name="chevronLeft" [size]="16" /> {{ backLabel() }}</a>
      }
      <div band-pills class="glass-pills">
        <span class="glass-pill"><span [class]="'dot ' + lvlTone[i.severity]"></span><b>{{ lvlLabel[i.severity] }}</b></span>
        @if (ekip) { <span class="glass-pill">{{ stWord(i) }}</span> }
        @else { <span class="glass-pill" [class.hot]="cState(i) === 'you'">{{ custWord(i) }}</span> }
        <span class="glass-pill"><ui-icon name="building" [size]="14" /> {{ i.tenant_name }}</span>
        <span class="glass-pill mono">{{ i.incident_id }}</span>
      </div>
    </ui-band>

    <!-- Bilgi kutucukları + karar -->
    <section class="card dfacts">
      <div class="tiles">
        <div class="tile t-blue">
          <span class="ti"><ui-icon name="users" [size]="18" /></span>
          <span class="tl">Etkilenen</span><b>{{ i.affected_users }} kullanıcı</b>
        </div>
        <div class="tile" [class.t-red]="open && slaT(i.sla_remaining_minutes) === 'red'" [class.t-peach]="!open || slaT(i.sla_remaining_minutes) !== 'red'">
          <span class="ti"><ui-icon name="timer" [size]="18" /></span>
          <span class="tl">Hedef süre</span><b>{{ open ? fmt(i.sla_remaining_minutes) + ' kaldı' : 'Çözüldü' }}</b>
        </div>
        @if (ekip) {
          <div class="tile t-violet">
            <span class="ti"><ui-icon name="refresh" [size]="18" /></span>
            <span class="tl">Tekrar</span><b>{{ i.occurrence_count }} kayıt</b>
          </div>
          <div class="tile t-teal">
            <span class="ti"><ui-icon name="terminal" [size]="18" /></span>
            <span class="tl">Kaynak · işlem</span><b class="mono">{{ i.source_type }} · {{ i.tcode }}</b>
          </div>
        } @else {
          <div class="tile t-violet">
            <span class="ti"><ui-icon name="user" [size]="18" /></span>
            <span class="tl">İlgilenen</span><b>{{ i.assigned_consultant.name }}</b>
          </div>
          <div class="tile t-teal">
            <span class="ti"><ui-icon name="layers" [size]="18" /></span>
            <span class="tl">Modül</span><b>{{ i.module }}</b>
          </div>
        }
      </div>

      @if (open) {
        @if (ekip) {
          @let unassigned = i.status === 'AI_TRIAGED';
          @let who = unassigned ? recommended(i) : i.assigned_consultant.name;
          @let c = cons(who);
          <div class="person">
            <span class="av lg navy">{{ initials(who) }}</span>
            <div class="col grow">
              <span class="xs faint">{{ unassigned ? 'Önerilen danışman' : 'İlgilenen danışman' }}</span>
              <b>{{ who }}</b>
              @if (c) {
                <span class="load"><span class="bar" [class.amber]="c.active_tickets / c.capacity > .7"><i [style.width.%]="c.active_tickets / c.capacity * 100"></i></span>{{ c.active_tickets }}/{{ c.capacity }} iş · {{ c.modules.join(', ') }}</span>
              }
            </div>
            <div class="acts">
              @if (picking()) {
                <select class="select" aria-label="Atanacak danışman" [ngModel]="pick()" (ngModelChange)="pick.set($event)">
                  @for (x of candidates(i); track x.name) { <option [value]="x.name">{{ x.name }} ({{ x.active_tickets }}/{{ x.capacity }} iş)</option> }
                </select>
                <button class="btn primary" (click)="assignTo(i, pick())">Ata</button>
                <button class="btn ghost" (click)="picking.set(false)">Vazgeç</button>
              } @else if (unassigned) {
                <button class="btn primary" (click)="assignTo(i, who)"><ui-icon name="userCheck" [size]="16" /> Ata</button>
                <button class="btn" (click)="picking.set(true)">Başka danışman</button>
              } @else {
                <button class="btn primary" (click)="resolve(i)"><ui-icon name="check" [size]="16" /> Çözüldü olarak kapat</button>
                <button class="btn" (click)="picking.set(true)">Yeniden ata</button>
              }
            </div>
          </div>
          @if (!unassigned && !picking()) {
            <label class="kb"><input type="checkbox" [(ngModel)]="toKb"> Kapatırken çözümü bilgi bankasına ekle</label>
          }
        } @else {
          <div class="person">
            <span class="av lg navy">{{ initials(i.assigned_consultant.name) }}</span>
            <div class="col grow">
              <span class="xs faint">Danışmanınız</span>
              <b>{{ i.assigned_consultant.name }}</b>
              <span class="small muted">{{ i.assigned_consultant.role }}</span>
            </div>
            <div class="acts">
              @if (ai.self_service_possible) { <button class="btn primary" (click)="solved(i)"><ui-icon name="check" [size]="16" /> Uyguladım, çözüldü</button> }
              <a class="btn" routerLink="/portal/asistan" [queryParams]="{ q: title(i) }"><ui-icon name="sparkles" [size]="16" /> Asistana sor</a>
            </div>
          </div>
        }
      }
    </section>

    <div class="cols">
      <!-- Sol sütun -->
      <div class="colw">
        @if (ekip) {
          <section class="card">
            <div class="card-h">
              <h3>Yapay zekâ analizi</h3>
              <span class="grow"></span>
              <span class="conf"><span class="bar green"><i [style.width.%]="ai.confidence_score"></i></span>%{{ ai.confidence_score }} güven</span>
            </div>
            <div class="card-b">
              <p class="txt">{{ ai.root_cause_summary }}</p>
              <div class="chips">
                <span class="chip"><span class="k">Modül</span> {{ ai.predicted_module }}</span>
                <span class="chip"><span class="k">Tür</span> {{ ai.error_type }}</span>
                @for (o of ai.suggested_objects; track o) { <span class="chip mono">{{ o }}</span> }
              </div>
            </div>
          </section>
        } @else {
          <section class="card">
            <div class="card-h"><h3>Ne yapılıyor?</h3></div>
            <div class="card-b"><p class="txt">{{ doing(i) }}</p></div>
          </section>
        }

        @if (ai.key_user_self_service.length) {
          <section class="card">
            <div class="card-h"><h3>{{ ekip ? 'Önerilen adımlar' : (ai.self_service_possible ? 'Bunu siz çözebilirsiniz' : 'Bu arada yapabilecekleriniz') }}</h3></div>
            <div class="card-b">
              <ol class="steps">@for (x of ai.key_user_self_service; track $index) { <li><b>{{ $index + 1 }}</b><span>{{ x }}</span></li> }</ol>
            </div>
          </section>
        }

        @if (!ekip) {
          <section class="card">
            <div class="card-h"><h3>Mesajlar</h3></div>
            <div class="card-b">
              <ul class="msgs">
                @for (m of msgs(); track $index) {
                  <li [class.me]="m.kind === 'customer'">
                    <span class="av sm">{{ initials(m.actor) }}</span>
                    <div class="bub"><div class="xs faint">{{ m.actor }} · {{ m.time }}</div>{{ m.action }}</div>
                  </li>
                } @empty { <li class="faint small">Henüz mesaj yok.</li> }
              </ul>
              <div class="compose">
                <input class="input grow" [(ngModel)]="draft" (keydown.enter)="send(i)" placeholder="Danışmanınıza bir mesaj yazın…" aria-label="Mesaj">
                <button class="btn primary" [disabled]="!draft.trim()" (click)="send(i)"><ui-icon name="send" [size]="15" /> Gönder</button>
              </div>
            </div>
          </section>
        }

        <section class="card">
          <div class="card-h"><h3>Teknik bilgiler</h3>@if (!ekip) { <span class="sub">IT ekibiniz için</span> }</div>
          <div class="card-b">
            <div class="kv">
              <div><div class="k">Olay no</div><div class="v mono">{{ i.incident_id }}</div></div>
              @if (ekip && i.itsm_ticket) { <div><div class="k">ITSM kaydı</div><div class="v mono">{{ i.itsm_ticket }}</div></div> }
              <div><div class="k">Modül / işlem</div><div class="v mono">{{ i.module }} · {{ i.tcode }}</div></div>
              @if (ekip) { <div><div class="k">Öncelik puanı</div><div class="v">{{ i.priority_score }} / 100</div></div> }
              @for (kv of entries(i.sap_technical); track kv[0]) { <div><div class="k">{{ kv[0] }}</div><div class="v mono">{{ kv[1] }}</div></div> }
            </div>
            @if (i.call_stack.length) {
              <details class="stack"><summary>Çağrı yığını ({{ i.call_stack.length }} satır)</summary><pre class="code mt-1">{{ i.call_stack.join('\n') }}</pre></details>
            }
          </div>
        </section>
      </div>

      <!-- Sağ sütun -->
      <div class="colw">
        @if (ekip && ai.rag_matches.length) {
          <section class="card">
            <div class="card-h"><h3>Benzer geçmiş vakalar</h3></div>
            <ul class="sim">
              @for (r of ai.rag_matches; track r.similar_ticket_id) {
                <li>
                  <span class="pct">%{{ r.similarity_pct }}<small>benzer</small></span>
                  <div class="col grow">
                    <span class="small">{{ r.resolution_note }}</span>
                    <span class="xs faint mono">{{ r.similar_ticket_id }}</span>
                    <button class="lnk" (click)="useSolution(i, r.resolution_note)"><ui-icon name="copy" [size]="13" /> Çözümü nota ekle</button>
                  </div>
                </li>
              }
            </ul>
          </section>
        }

        @if (ekip) {
          @let sms = solmanFor(i);
          @if (sms.length) {
            <section class="card">
              <div class="card-h"><h3>Bağlı sistem alarmı</h3></div>
              <ul class="sim">
                @for (a of sms; track a.id) {
                  <li>
                    <span class="ti sm t-peach"><ui-icon name="siren" [size]="16" /></span>
                    <div class="col grow">
                      <a class="small bold" [routerLink]="['/merkez/alarmlar', a.id]">{{ smTitle(a) }}</a>
                      <span class="xs faint">{{ a.name }} · {{ a.mail_count }} e-posta</span>
                    </div>
                  </li>
                }
              </ul>
            </section>
          }
        }

        <section class="card">
          <div class="card-h"><h3>Zaman çizelgesi</h3></div>
          <ol class="tline">
            @for (e of i.timeline; track $index) {
              <li [attr.data-k]="e.kind">
                <span class="tdot"></span>
                <div class="col">
                  <span class="small">{{ e.action }}</span>
                  <span class="xs faint">{{ e.time }} · {{ e.actor }}</span>
                </div>
              </li>
            }
          </ol>
        </section>
      </div>
    </div>
  `,
  styles: [`
    :host { display: flex; flex-direction: column; gap: 16px; min-width: 0; }

    ui-band { margin-bottom: 0; }
    ui-band .back { display: flex; width: fit-content; }
    .glass-pill.hot { background: rgba(251,146,60,.28); border-color: rgba(253,186,116,.55); color: #fff; }
    .glass-pill.mono { font-size: 12px; }

    .dfacts { padding: 20px 24px; }
    .tiles { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
    .tile { display: grid; grid-template-columns: 40px minmax(0, 1fr); grid-template-rows: auto auto; column-gap: 12px; align-items: center; padding: 12px 14px; border-radius: var(--r-md); background: var(--tile-soft, var(--surface-2)); }
    .tile .ti { grid-row: 1 / 3; }
    .tile .tl { font-size: 12px; color: var(--text-2); }
    .tile b { font-size: 15px; font-weight: 600; color: var(--tile-text, var(--text)); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .tile b.mono { font-size: 13.5px; }
    .ti { width: 40px; height: 40px; border-radius: 50%; display: grid; place-items: center; background: #fff; color: var(--tile-c, var(--text-2)); }
    .ti.sm { width: 34px; height: 34px; flex-shrink: 0; }
    .t-blue { --tile-soft: var(--c-blue-soft); --tile-c: var(--c-blue); --tile-text: var(--c-blue-text); }
    .t-teal { --tile-soft: var(--c-teal-soft); --tile-c: var(--c-teal); --tile-text: var(--c-teal-text); }
    .t-violet { --tile-soft: var(--c-violet-soft); --tile-c: var(--c-violet); --tile-text: var(--c-violet-text); }
    .t-peach { --tile-soft: var(--c-peach-soft); --tile-c: var(--c-peach); --tile-text: var(--c-peach); }
    .t-red { --tile-soft: var(--red-soft); --tile-c: var(--red); --tile-text: var(--red-text); }
    .ti.t-peach { background: var(--c-peach-soft); }

    .person { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; margin-top: 16px; padding: 14px 16px; border: 1px solid var(--line); border-radius: var(--r-md); background: #fff; }
    .person b { font-size: 15px; }
    .load { display: inline-flex; align-items: center; gap: 8px; font-size: 12.5px; color: var(--text-2); margin-top: 2px; }
    .load .bar { width: 80px; }
    .acts { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
    .acts .select { max-width: 240px; }
    .kb { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; color: var(--text-2); cursor: pointer; margin-top: 10px; }

    .cols { display: grid; grid-template-columns: minmax(0, 1.55fr) minmax(0, 1fr); gap: 16px; align-items: start; }
    .colw { display: flex; flex-direction: column; gap: 16px; min-width: 0; }
    .card-h .sub { margin-left: 8px; }
    .txt { font-size: 14px; line-height: 1.65; }
    .conf { display: inline-flex; align-items: center; gap: 8px; font-size: 12.5px; font-weight: 600; color: var(--green-text); }
    .conf .bar { width: 70px; }
    .chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 14px; }
    .chip { display: inline-flex; align-items: center; gap: 6px; height: 26px; padding: 0 11px; border-radius: var(--pill); background: var(--surface-2); border: 1px solid var(--line); font-size: 12.5px; }
    .chip .k { color: var(--text-3); }
    .chip.mono { font-size: 12px; background: var(--c-violet-soft); border-color: transparent; color: var(--c-violet-text); }
    .stack { margin-top: 14px; }
    .stack summary { cursor: pointer; font-size: 13px; color: var(--text-2); }

    .sim { list-style: none; margin: 0; padding: 6px 22px 12px; }
    .sim li { display: flex; gap: 14px; align-items: flex-start; padding: 12px 0; }
    .pct { display: flex; flex-direction: column; align-items: center; justify-content: center; width: 56px; height: 56px; flex-shrink: 0; border-radius: var(--r-md); background: var(--c-teal-soft); color: var(--c-teal-text); font-weight: 700; font-size: 17px; line-height: 1; }
    .pct small { font-size: 10.5px; font-weight: 500; margin-top: 3px; }
    .lnk { align-self: flex-start; display: inline-flex; align-items: center; gap: 5px; border: 0; background: none; padding: 0; margin-top: 6px; font: inherit; font-size: 12.5px; font-weight: 600; color: var(--c-blue); cursor: pointer; }
    .lnk:hover { text-decoration: underline; }
    .sim a { color: var(--text); } .sim a:hover { color: var(--c-blue); text-decoration: underline; }

    .tline { list-style: none; margin: 0; padding: 10px 22px 16px; }
    .tline li { position: relative; display: flex; gap: 12px; padding: 0 0 14px 0; }
    .tline li:not(:last-child)::before { content: ''; position: absolute; left: 5px; top: 14px; bottom: 0; width: 2px; background: var(--line); }
    .tdot { width: 12px; height: 12px; border-radius: 50%; margin-top: 4px; flex-shrink: 0; background: var(--c-blue); box-shadow: 0 0 0 3px var(--c-blue-soft); }
    .tline li[data-k=consultant] .tdot { background: var(--c-violet); box-shadow: 0 0 0 3px var(--c-violet-soft); }
    .tline li[data-k=customer] .tdot { background: var(--c-peach); box-shadow: 0 0 0 3px var(--c-peach-soft); }
    .tline li[data-k=resolve] .tdot, .tline li[data-k=resolved] .tdot { background: var(--green); box-shadow: 0 0 0 3px var(--green-soft); }

    .msgs { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 12px; }
    .msgs li { display: flex; gap: 10px; align-items: flex-start; }
    .msgs li.me { flex-direction: row-reverse; }
    .bub { background: var(--surface-2); border-radius: 14px; padding: 9px 13px; font-size: 13.5px; line-height: 1.5; max-width: 80%; }
    .msgs li.me .bub { background: var(--c-blue-soft); }
    .compose { display: flex; gap: 8px; margin-top: 14px; }

    @media (max-width: 1350px) { .cols { grid-template-columns: minmax(0, 1fr); } }
    @media (max-width: 900px) { .tiles { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  `],
})
export class IncidentDetailComponent {
  data = inject(SentinelDataService);

  incident = input.required<Incident>();
  mode = input<'musteri' | 'ekip'>('ekip');
  /** Bant içindeki geri bağlantısı (sayfa verir) */
  back = input<string>('');
  backLabel = input<string>('Geri');

  lvlLabel = LVL_LABEL;
  lvlTone = LVL_TONE;
  bandTone = BAND_TONE;
  title = plainTitle;
  fmt = fmtMin;
  slaT = slaTone;
  smSev = solmanSeverity;
  smTitle = solmanTitle;
  cState = customerState;
  stWord = (i: Incident) => statusInfo(i.status).label;
  custWord = (i: Incident) => CUSTOMER_STATE_LABEL[customerState(i)];

  pick = signal('');
  picking = signal(false);
  toKb = true;
  draft = '';
  msgs = computed(() => this.incident().timeline.filter(e => e.kind === 'consultant' || e.kind === 'customer'));

  constructor() {
    effect(() => { if (this.mode() === 'ekip') this.pick.set(this.recommended(this.incident())); });
  }

  entries(o: Record<string, string>) { return Object.entries(o); }
  initials(n: string) { return n.split(/\s+/).filter(w => /^\p{L}/u.test(w)).slice(0, 2).map(w => w[0]).join('').toLocaleUpperCase('tr'); }
  cons(name: string) { return this.data.consultants().find(x => x.name === name) ?? null; }
  doing(i: Incident) {
    const s = customerState(i);
    if (s === 'done') return 'Bu olay çözüldü. Tekrar yaşarsanız danışmanınıza mesaj yazabilirsiniz.';
    if (s === 'you') return `Çözüm hazır. Aşağıdaki adımları uyguladığınızda sorun giderilecek; takılırsanız ${i.assigned_consultant.name} yardımcı olur.`;
    return `${i.assigned_consultant.name} (${i.assigned_consultant.role}) sorunu inceliyor. Sizden bir şey gerekmiyor; gelişmeler burada görünür.`;
  }

  /** Bu olaya bağlı SolMan alarmları: doğrudan bağlı olanlar ve onların sonucu olan alarmlar */
  solmanFor(i: Incident): SolmanAlert[] {
    const all = this.data.solman();
    const direct = all.filter(a => a.incident_id === i.incident_id);
    return [...direct, ...all.filter(a => a.parent_id && direct.some(d => d.id === a.parent_id))];
  }
  candidates(i: Incident) {
    const all = this.data.consultants();
    const fit = all.filter(c => c.modules.includes(i.module) || c.name === i.assigned_consultant.name)
      .sort((a, b) => a.active_tickets - b.active_tickets);
    return fit.length ? fit.slice(0, 4) : all.slice(0, 4);
  }
  recommended(i: Incident) {
    const fit = this.data.consultants().filter(c => c.modules.includes(i.module)).sort((a, b) => a.active_tickets - b.active_tickets);
    return fit[0]?.name ?? i.assigned_consultant.name;
  }

  assignTo(i: Incident, name: string) {
    this.picking.set(false);
    this.data.reassign(i.incident_id, name);
    this.data.notify(`${name} atandı ve Teams'ten bilgilendirildi.`, 'success', 'Atandı');
  }
  useSolution(i: Incident, note: string) {
    this.data.addComment(i.incident_id, 'Operasyon', 'Önerilen çözüm: ' + note, 'consultant');
    this.data.notify('Çözüm vakaya not olarak eklendi.');
  }
  resolve(i: Incident) {
    this.data.setStatus(i.incident_id, 'RESOLVED', 'Çözüldü', i.assigned_consultant.name, 'Çözüldü.' + (this.toKb ? ' Bilgi bankasına eklendi.' : ''));
    this.data.notify('Olay kapatıldı.' + (this.toKb ? ' Çözüm bilgi bankasına eklendi.' : ''), 'success', 'Kapatıldı');
  }
  send(i: Incident) {
    if (!this.draft.trim()) return;
    this.data.addComment(i.incident_id, 'Siz', this.draft.trim(), 'customer');
    this.draft = '';
    this.data.notify('Mesajınız danışmanınıza iletildi.', 'success', 'Gönderildi');
  }
  solved(i: Incident) {
    this.data.setStatus(i.incident_id, 'RESOLVED', 'Çözüldü', 'Siz (Key User)', 'Sorunun çözüldüğünü bildirdi.');
    this.data.notify('Olay çözüldü olarak kapatıldı. Teşekkürler!', 'success', 'Harika');
  }
}

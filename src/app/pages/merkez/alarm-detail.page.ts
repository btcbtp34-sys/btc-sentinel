import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { SentinelDataService } from '../../data/sentinel-data.service';
import {
  CATEGORY_LABEL, SOLMAN_CATALOG, SolmanAlert, normalizeTime, parseManagedObject, ratingDotTone, solmanInsight, solmanSeverity, solmanTitle,
} from '../../data/solman';
import { BandComponent } from '../../shared/band.component';
import { IconComponent } from '../../shared/icon.component';

const LVL_LABEL: Record<string, string> = { P1: 'Acil', P2: 'Yüksek', P3: 'Orta', P4: 'Düşük' };
const LVL_TONE: Record<string, string> = { P1: 'red', P2: 'amber', P3: 'gray', P4: 'gray' };
const BAND_TONE: Record<string, string> = { P1: 'red', P2: 'amber' };

/** Sistem alarmı detayı (merkez/alarmlar/:id): ortak detay kalıbı (koyu bant + bilgi kartı + iki sütun). */
@Component({
  selector: 'app-alarm-detail',
  standalone: true,
  imports: [RouterLink, IconComponent, BandComponent],
  template: `
    <div class="page">
      @if (alarm(); as a) {
        @let sv = sev(a);
        @let mo = moOf(a);
        @let par = parent();
        @let kids = children();

        <!-- Üst bant -->
        <ui-band solo [tone]="bandTone[sv] || 'green'" [title]="title(a)" [text]="insight(a)">
          <a band-top class="back" routerLink="/merkez/alarmlar"><ui-icon name="chevronLeft" [size]="16" /> Sistem alarmları</a>
          <div band-pills class="glass-pills">
            <span class="glass-pill"><span [class]="'dot ' + lvlTone[sv]"></span><b>{{ lvlLabel[sv] }}</b></span>
            <span class="glass-pill" [class.hot]="!a.acknowledged_by">{{ a.acknowledged_by ? 'Üstlenildi' : 'Açık' }}</span>
            <span class="glass-pill"><ui-icon name="building" [size]="14" /> {{ a.tenant_name }}</span>
            <span class="glass-pill mono">{{ a.id }}</span>
          </div>
        </ui-band>

        <!-- Bilgi kutucukları + karar -->
        <section class="card dfacts">
          <div class="tiles">
            <div class="tile t-blue">
              <span class="ti"><ui-icon name="server" [size]="18" /></span>
              <span class="tl">Sistem · sunucu</span><b class="mono">{{ moText(a) }}</b>
            </div>
            <div class="tile" [class.t-red]="sv === 'P1' && !a.acknowledged_by" [class.t-peach]="sv !== 'P1' || !!a.acknowledged_by">
              <span class="ti"><ui-icon name="clock" [size]="18" /></span>
              <span class="tl">Başlangıç → son e-posta</span><b>{{ time(a.start_time_raw) }} → {{ a.last_mail }}</b>
            </div>
            <div class="tile t-violet">
              <span class="ti"><ui-icon name="mail" [size]="18" /></span>
              <span class="tl">E-posta</span><b>{{ a.mail_count }} e-posta</b>
            </div>
            <div class="tile t-teal">
              <span class="ti"><ui-icon name="layers" [size]="18" /></span>
              <span class="tl">Kategori</span><b>{{ catLabel[a.category] }}</b>
            </div>
          </div>

          <div class="person">
            <span class="ti sm t-peach"><ui-icon name="siren" [size]="16" /></span>
            <div class="col grow">
              <span class="xs faint">{{ a.acknowledged_by ? 'Üstlenen' : (par ? 'Bağlı alarm · kök neden: ' + title(par) : 'Henüz kimse üstlenmedi') }}</span>
              <b>{{ a.acknowledged_by ? a.acknowledged_by + ' üstlendi' : (kids.length ? 'Kök alarm + ' + kids.length + ' bağlı alarm' : 'Açık alarm') }}</b>
            </div>
            <div class="acts">
              @if (!a.acknowledged_by) { <button class="btn primary" (click)="ack(a)"><ui-icon name="check" [size]="16" /> Üstlen</button> }
              <button class="btn" (click)="data.notify(a.tenant_name + ' Basis ekibine e-posta gönderildi.', 'info', 'Gönderildi')"><ui-icon name="mail" [size]="16" /> Müşteriye haber ver</button>
              @if (a.incident_id) { <a class="btn" [routerLink]="['/merkez/triage', a.incident_id]"><ui-icon name="inbox" [size]="16" /> Bağlı olay</a> }
            </div>
          </div>
        </section>

        <div class="cols">
          <!-- Sol sütun -->
          <div class="colw">
            <section class="card">
              <div class="card-h"><h3>Ne oldu</h3></div>
              <div class="card-b">
                <p class="txt">{{ insight(a) }}</p>
                @if (mo.host || mo.sid) {
                  <p class="txt mt-1">Etkilenen: {{ mo.sid ? mo.sid + ' sistemi' : '' }}{{ mo.sid && mo.host ? ', ' : '' }}{{ mo.host ? mo.host + ' sunucusu' : '' }}.</p>
                }
                @if (par) {
                  <p class="cause">Bu alarm başka bir sorunun sonucu. Kök neden: <a [routerLink]="['/merkez/alarmlar', par.id]">{{ title(par) }}</a>@if (a.correlation_reason) { <span class="faint"> · {{ a.correlation_reason }}</span> }</p>
                } @else if (kids.length) {
                  <p class="note">Bu alarm kök neden; {{ kids.length }} bağlı alarm bunun sonucu olarak geldi. Üstlenildiğinde hepsi birlikte üstlenilir.</p>
                }
              </div>
            </section>

            @if (steps(a).length) {
              <section class="card">
                <div class="card-h"><h3>Önerilen adımlar</h3></div>
                <div class="card-b">
                  <ol class="steps">@for (s of steps(a); track $index) { <li><b>{{ $index + 1 }}</b><span>{{ s }}</span></li> }</ol>
                </div>
              </section>
            }

            <section class="card">
              <div class="card-h"><h3>Teknik bilgiler</h3></div>
              <div class="card-b">
                <div class="kv">
                  <div><div class="k">SolMan alarmı</div><div class="v">{{ a.name }}</div></div>
                  <div><div class="k">Managed object</div><div class="v mono">{{ a.managed_object }}</div></div>
                  <div><div class="k">Tür</div><div class="v">{{ a.managed_object_type }} · {{ mo.kind }}</div></div>
                  @if (mo.instance) { <div><div class="k">Örnek no</div><div class="v mono">{{ mo.instance }}</div></div> }
                  <div><div class="k">Rating</div><div class="v"><span [class]="'dot ' + dot(a.rating)"></span> {{ a.rating }}</div></div>
                  <div><div class="k">Kategori</div><div class="v">{{ a.category }} · {{ catLabel[a.category] }}</div></div>
                  <div><div class="k">Gönderen</div><div class="v mono">{{ a.sender }}</div></div>
                  <div><div class="k">Başlangıç (ham)</div><div class="v mono">{{ a.start_time_raw }}</div></div>
                  @if (a.incident_id) { <div><div class="k">Bağlı olay</div><div class="v mono">{{ a.incident_id }}</div></div> }
                </div>
                @if (a.metrics?.length) {
                  <div class="tbl-wrap mt-2">
                    <table class="tbl">
                      <thead><tr><th>Dizin</th><th>Sunucu</th><th>İlk</th><th>Son</th></tr></thead>
                      <tbody>
                        @for (m of a.metrics; track m.metric) {
                          <tr [class.red]="m.last === 'Red'">
                            <td class="mono">{{ m.metric }}</td><td class="mono faint">{{ m.object }}</td>
                            <td><span [class]="'dot ' + dot(m.first)"></span> {{ m.first }}</td>
                            <td><span [class]="'dot ' + dot(m.last)"></span> {{ m.last }}</td>
                          </tr>
                        }
                      </tbody>
                    </table>
                  </div>
                }
                @if (a.text_value) {
                  <details class="stack"><summary>Ham e-posta metni</summary><pre class="code mt-1">{{ a.text_value }}</pre></details>
                }
              </div>
            </section>
          </div>

          <!-- Sağ sütun -->
          <div class="colw">
            @if (par || kids.length) {
              <section class="card">
                <div class="card-h"><h3>Bağlı alarmlar</h3></div>
                <ul class="sim">
                  @if (par) {
                    <li>
                      <span class="ti sm t-peach"><ui-icon name="siren" [size]="16" /></span>
                      <div class="col grow">
                        <span class="xs faint">Kök neden</span>
                        <a class="small bold" [routerLink]="['/merkez/alarmlar', par.id]">{{ title(par) }}</a>
                        <span class="xs faint">{{ par.name }} · {{ par.mail_count }} e-posta</span>
                      </div>
                    </li>
                  }
                  @for (c of kids; track c.id) {
                    <li>
                      <span class="ti sm t-violet"><ui-icon name="siren" [size]="16" /></span>
                      <div class="col grow">
                        <span class="xs faint">Bağlı alarm</span>
                        <a class="small bold" [routerLink]="['/merkez/alarmlar', c.id]">{{ title(c) }}</a>
                        <span class="xs faint">{{ c.correlation_reason || c.name }}</span>
                      </div>
                    </li>
                  }
                </ul>
              </section>
            }

            @if (others().length) {
              <section class="card">
                <div class="card-h"><h3>Benzer ve aynı müşterideki açık alarmlar</h3></div>
                <ul class="sim">
                  @for (o of others(); track o.id) {
                    @let osv = sev(o);
                    <li>
                      <span class="lvl"><span [class]="'dot ' + lvlTone[osv]"></span></span>
                      <div class="col grow">
                        <a class="small bold" [routerLink]="['/merkez/alarmlar', o.id]">{{ title(o) }}</a>
                        <span class="xs faint">{{ o.name === a.name ? 'Aynı alarm' : 'Aynı müşteri' }} · {{ o.tenant_name }} · {{ o.last_mail }}</span>
                      </div>
                    </li>
                  }
                </ul>
              </section>
            }

            <section class="card">
              <div class="card-h"><h3>Zaman çizelgesi</h3></div>
              <ol class="tline">
                <li data-k="start">
                  <span class="tdot"></span>
                  <div class="col"><span class="small">Alarm başladı</span><span class="xs faint">{{ time(a.start_time_raw) }} · SolMan</span></div>
                </li>
                <li>
                  <span class="tdot"></span>
                  <div class="col"><span class="small">Son e-posta geldi ({{ a.mail_count }} e-posta toplam)</span><span class="xs faint">{{ a.last_mail }} · {{ a.sender }}</span></div>
                </li>
                @if (a.acknowledged_by) {
                  <li data-k="ack">
                    <span class="tdot"></span>
                    <div class="col"><span class="small">Üstlenildi</span><span class="xs faint">{{ a.acknowledged_by }}</span></div>
                  </li>
                }
              </ol>
            </section>
          </div>
        </div>
      } @else {
        <section class="card empty-s">Alarm bulunamadı.</section>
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
    .tile b.mono { font-size: 13.5px; }
    .ti { width: 40px; height: 40px; border-radius: 50%; display: grid; place-items: center; background: #fff; color: var(--tile-c, var(--text-2)); }
    .ti.sm { width: 34px; height: 34px; flex-shrink: 0; }
    .t-blue { --tile-soft: var(--c-blue-soft); --tile-c: var(--c-blue); --tile-text: var(--c-blue-text); }
    .t-teal { --tile-soft: var(--c-teal-soft); --tile-c: var(--c-teal); --tile-text: var(--c-teal-text); }
    .t-violet { --tile-soft: var(--c-violet-soft); --tile-c: var(--c-violet); --tile-text: var(--c-violet-text); }
    .t-peach { --tile-soft: var(--c-peach-soft); --tile-c: var(--c-peach); --tile-text: var(--c-peach); }
    .t-red { --tile-soft: var(--red-soft); --tile-c: var(--red); --tile-text: var(--red-text); }
    .ti.t-peach { background: var(--c-peach-soft); }
    .ti.t-violet { background: var(--c-violet-soft); }

    .person { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; margin-top: 16px; padding: 14px 16px; border: 1px solid var(--line); border-radius: var(--r-md); background: #fff; }
    .person b { font-size: 15px; }
    .acts { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }

    .cols { display: grid; grid-template-columns: minmax(0, 1.55fr) minmax(0, 1fr); gap: 16px; align-items: start; }
    .colw { display: flex; flex-direction: column; gap: 16px; min-width: 0; }
    .txt { font-size: 14px; line-height: 1.65; }
    .note { margin-top: 12px; padding: 10px 14px; border-radius: var(--r-md); background: var(--surface-2); font-size: 13.5px; line-height: 1.55; }
    .note a { font-weight: 600; color: var(--c-blue); }
    .note a:hover { text-decoration: underline; }
    .stack { margin-top: 14px; }
    .stack summary { cursor: pointer; font-size: 13px; color: var(--text-2); }
    .tbl-wrap { border: 1px solid var(--line); border-radius: var(--r-md); }
    .tbl tr.red td { background: var(--red-soft); color: var(--red-text); }
    .tbl tr.red td.faint { color: var(--red-text); opacity: .8; }

    .sim { list-style: none; margin: 0; padding: 6px 22px 12px; }
    .sim li { display: flex; gap: 14px; align-items: flex-start; padding: 12px 0; }
    .sim .lvl { padding-top: 5px; }
    .sim a { color: var(--text); } .sim a:hover { color: var(--c-blue); text-decoration: underline; }

    .tline { list-style: none; margin: 0; padding: 10px 22px 16px; }
    .tline li { position: relative; display: flex; gap: 12px; padding: 0 0 14px 0; }
    .tline li:not(:last-child)::before { content: ''; position: absolute; left: 5px; top: 14px; bottom: 0; width: 2px; background: var(--line); }
    .tdot { width: 12px; height: 12px; border-radius: 50%; margin-top: 4px; flex-shrink: 0; background: var(--c-blue); box-shadow: 0 0 0 3px var(--c-blue-soft); }
    .tline li[data-k=start] .tdot { background: var(--c-peach); box-shadow: 0 0 0 3px var(--c-peach-soft); }
    .tline li[data-k=ack] .tdot { background: var(--green); box-shadow: 0 0 0 3px var(--green-soft); }

    @media (max-width: 1350px) { .cols { grid-template-columns: minmax(0, 1fr); } }
    @media (max-width: 900px) { .tiles { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  `],
})
export class AlarmDetailPage {
  data = inject(SentinelDataService);
  private id = toSignal(inject(ActivatedRoute).paramMap.pipe(map(p => p.get('id'))));

  lvlLabel = LVL_LABEL;
  lvlTone = LVL_TONE;
  bandTone = BAND_TONE;
  catLabel = CATEGORY_LABEL;
  sev = solmanSeverity;
  title = solmanTitle;
  insight = solmanInsight;
  time = normalizeTime;
  dot = ratingDotTone;
  moOf = (a: SolmanAlert) => parseManagedObject(a.managed_object, a.managed_object_type);
  steps = (a: SolmanAlert) => SOLMAN_CATALOG[a.name]?.steps ?? [];
  moText(a: SolmanAlert) {
    const mo = this.moOf(a);
    return [mo.sid, mo.host].filter(Boolean).join(' · ') || a.managed_object;
  }

  alarm = computed(() => this.data.solman().find(a => a.id === this.id()) ?? null);
  parent = computed(() => {
    const a = this.alarm();
    return a?.parent_id ? this.data.solman().find(p => p.id === a.parent_id) ?? null : null;
  });
  children = computed(() => {
    const a = this.alarm();
    return a ? this.data.solman().filter(c => c.parent_id === a.id) : [];
  });
  /** Aynı türden alarmlar ya da aynı müşterinin diğer açık alarmları (bağlı olanlar hariç) */
  others = computed(() => {
    const a = this.alarm();
    if (!a) return [];
    const linked = new Set([a.id, a.parent_id, ...this.children().map(c => c.id)]);
    return this.data.solman()
      .filter(o => !linked.has(o.id) && !o.acknowledged_by && (o.name === a.name || o.tenant_id === a.tenant_id))
      .sort((x, y) => (x.name === a.name ? 0 : 1) - (y.name === a.name ? 0 : 1))
      .slice(0, 6);
  });

  ack(a: SolmanAlert) {
    this.data.acknowledgeSolman(a.parent_id ?? a.id, 'Deniz Koç');
    this.data.notify('Alarm ve bağlı alarmlar üstlenildi.');
  }
}

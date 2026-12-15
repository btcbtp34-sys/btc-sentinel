import { Location } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { CriticalService } from '../../data/critical.service';
import { components, uptime } from '../../data/metrics';
import { SystemRow } from '../../data/systems';
import { LiveToggleComponent } from '../../shared/live-toggle.component';
import { SystemCardComponent } from '../../shared/system-card.component';
import { SystemPick } from '../../shared/system-pick.component';
import { CUSTOMER_STATE_LABEL, customerState, plainTitle, tenantHealth, urgencyLabel } from '../../data/plain';
import { Incident } from '../../data/models';
import { SentinelDataService } from '../../data/sentinel-data.service';
import { ChartComponent } from '../../shared/chart.component';
import { axis, chartOpts, fmtMin } from '../../shared/format';
import { IconComponent } from '../../shared/icon.component';
import { CountComponent } from '../../shared/count.component';
import { BandComponent } from '../../shared/band.component';
import { DrawerComponent } from '../../shared/drawer.component';

/**
 * Müşteri portalı > Canlı İzleme: durum bandı, SAP sistemleri ve bileşen sağlığı, açık/kapanan kayıtlar.
 * Kayda basınca sağ panelde durum, danışman ve mesajlar açılır. Müşteriye çözüm önerisi
 * gösterilmez (çözümü BTC ekibi uygular; müşteri yalnızca takip eder ve mesaj yazar).
 */
@Component({
  selector: 'app-overview',
  standalone: true,
  imports: [FormsModule, RouterLink, IconComponent, SystemCardComponent, LiveToggleComponent, ChartComponent, CountComponent, BandComponent, DrawerComponent],
  template: `
    @let t = data.currentTenant();
    @let k = t.kpi_summary;
    @let a = t.agent_health;
    <div class="page">
      <ui-band [tone]="tone()" live="Canlı · 7/24 izleniyor" [title]="statusTitle()" [text]="statusText()">
        <div band-pills class="glass-pills">
          <span class="glass-pill"><span class="d" [class.bad]="a.sap_rfc_ping !== 'OK'"></span>SAP sistemi <b>{{ a.sap_rfc_ping === 'OK' ? 'Çalışıyor' : 'Yanıt yok' }}</b></span>
          <span class="glass-pill"><span class="d" [class.warn]="a.status === 'WARNING'" [class.bad]="a.status !== 'ONLINE' && a.status !== 'WARNING'"></span>İzleme <b>{{ a.status === 'ONLINE' ? 'Aktif' : a.status === 'WARNING' ? 'Gecikmeli' : 'Kopuk' }}</b></span>
          <span class="glass-pill"><ui-icon name="shield" [size]="14" /> {{ t.sla_tier }}</span>
        </div>
        <div band-side class="kstrip">
          <button class="ks" type="button" (click)="view.set('open'); scrollTo('kayitlar')">
            <span class="ks-l">Açık kayıt</span>
            <span class="ks-v"><ui-count [value]="open().length" /></span>
            <span class="ks-f"><i [attr.data-s]="mine() ? 'warn' : 'ok'"></i>@if (mine()) { {{ mine() }}'i sizden bilgi bekliyor } @else { Hepsi BTC'de }</span>
          </button>
          <div class="ks">
            <span class="ks-l">Zamanında çözüm</span>
            <span class="ks-v"><ui-count [value]="k.sla_compliance_pct" [decimals]="1" prefix="%" /></span>
            <span class="ks-f"><i [attr.data-s]="k.sla_compliance_pct >= 97 ? 'ok' : 'warn'"></i>Hedef %97 {{ k.sla_compliance_pct >= 97 ? '· aşıldı' : '· altında' }}</span>
          </div>
          <div class="ks">
            <span class="ks-l">Ortalama çözüm</span>
            <span class="ks-v"><ui-count [value]="k.avg_resolution_min" /><small>dk</small></span>
            <span class="ks-f">Son 30 günde</span>
          </div>
        </div>
      </ui-band>

      <div class="fcards">
        <div class="fc still" data-tone="violet"><span class="fc-l"><i></i>SAP sistemi</span><span class="fc-n">{{ systems().length }}</span></div>
        <div class="fc still" data-tone="green"><span class="fc-l"><i></i>Sağlıklı sistem</span><span class="fc-n">{{ healthy() }}</span></div>
        <a class="fc" [attr.data-tone]="critical() ? 'red' : 'green'" routerLink="/portal/kritik"><span class="fc-l"><i></i>Kritik olay</span><span class="fc-n">{{ critical() }}</span><span class="fc-go"></span></a>
        <div class="fc still" [attr.data-tone]="connected() === systems().length ? 'teal' : 'amber'"><span class="fc-l"><i></i>Agent bağlantısı</span><span class="fc-n">{{ connected() }}<small> / {{ systems().length }}</small></span></div>
      </div>

      <section>
        <header class="sh"><h3>SAP sistemleriniz</h3><span class="phs">Ayrıntı için karta basın</span><span class="grow"></span><span class="xs faint">Örnek veri</span><ui-live-toggle /></header>
        <div class="scs" [attr.data-n]="systems().length">
          @for (r of systems(); track r.sid) { <ui-system-card [r]="r" [on]="sysSel() === r.sid" (pick)="sysSel.set(r.sid)" /> }
          @empty { <p class="pcard empty-s">Henüz izlenen SAP sisteminiz yok.</p> }
        </div>
      </section>

      <div class="duo">
        <!-- Kayıtlar -->
        <section class="pcard" id="kayitlar">
          <header class="ph">
            <div><h3>Kayıtlarınız</h3><span class="phs">Basın, durumunu ve mesajları görün</span></div>
            <div class="vt" role="group" aria-label="Kayıt filtresi">
              <button type="button" [class.on]="view() === 'open'" (click)="view.set('open')">Açık <b>{{ open().length }}</b></button>
              <button type="button" [class.on]="view() === 'done'" (click)="view.set('done')">Kapanan <b>{{ closed().length }}</b></button>
            </div>
          </header>
          @if (list().length) {
            <ul class="rows">
              @for (i of list(); track i.incident_id; let n = $index) {
                <li [style.--i]="n">
                  <button type="button" class="row-a" [class.on]="sel() === i.incident_id" (click)="openRec(i.incident_id)">
                    <span class="sev" [attr.data-s]="i.severity"><ui-icon [name]="i.severity === 'P1' ? 'zap' : i.severity === 'P2' ? 'alert' : 'info'" [size]="16" /></span>
                    <span class="rb">
                      <span class="rt">{{ title(i) }}</span>
                      <span class="rm">
                        <span class="av xs-av">{{ initials(i.assigned_consultant.name) }}</span>
                        {{ stateLabel(i) }} · <span class="mono">{{ i.incident_id }}</span>
                      </span>
                    </span>
                    @if (view() === 'open') {
                      <span class="sla">
                        <span class="sla-t" [attr.data-t]="slaTone(i)">{{ fmt(i.sla_remaining_minutes) }}</span>
                        <span class="sla-b"><i [style.width.%]="slaPct(i)" [attr.data-t]="slaTone(i)"></i></span>
                      </span>
                    } @else {
                      <span class="ok-t"><ui-icon name="checkCircle" [size]="15" /> Çözüldü</span>
                    }
                  </button>
                </li>
              }
            </ul>
          } @else {
            <div class="empty-p">
              <span class="ok-ic"><ui-icon name="check" [size]="22" /></span>
              <b>{{ view() === 'open' ? 'Her şey yolunda' : 'Henüz kapanan kayıt yok' }}</b>
              <span class="faint small">{{ view() === 'open' ? 'Açık kaydınız yok. BTC sisteminizi izlemeye devam ediyor.' : 'Çözülen kayıtlar burada listelenir.' }}</span>
            </div>
          }
        </section>

        <!-- Destek bilgileri -->
        <section class="pcard">
          <header class="ph"><div><h3>Destek bilgileriniz</h3><span class="phs">{{ t.company_name }}</span></div></header>
          <ul class="sys">
            <li><span class="si"><ui-icon name="shield" [size]="16" /></span><span class="sk">Destek paketi</span><b>{{ t.sla_tier }}</b></li>
            <li><span class="si"><ui-icon name="clock" [size]="16" /></span><span class="sk">Mesai saatleri</span><b>{{ t.business_hours }}</b></li>
          </ul>
          <div class="team">
            <span class="phs">Danışmanlarınız</span>
            <ul>
              @for (c of consultants(); track c[0]) {
                <li><span class="av xs-av">{{ initials(c[1].primary) }}</span><span class="grow">{{ c[1].primary }}</span><span class="tag">{{ c[0] }}</span></li>
              }
            </ul>
          </div>
        </section>
      </div>

      <div class="duo">
      <!-- Grafik -->
      <section class="pcard">
        <header class="ph">
          <div><h3>Son 7 günde olaylar</h3><span class="phs">Tekrarlar birleştirildikten sonra</span></div>
          <div class="tot"><b><ui-count [value]="weekTotal()" /></b><span>olay bu hafta</span></div>
        </header>
        <div class="chart-b"><ui-chart type="bar" [data]="trend()" [options]="trendOpts" height="230px" /></div>
      </section>

      <!-- Son yaptıklarımız -->
      <section class="pcard">
        <header class="ph"><div><h3>Son yaptıklarımız</h3><span class="phs">BTC ekibinin son hareketleri</span></div></header>
        <ol class="feed">
          @for (e of activity(); track $index; let n = $index) {
            <li [style.--i]="n" [attr.data-k]="e.kind">
              <span class="fdot"><ui-icon [name]="kindIcon(e.kind)" [size]="13" /></span>
              <button type="button" class="fb" (click)="openRec(e.id)">
                <span class="ft2">{{ e.action }}</span>
                <span class="fm">{{ e.time }} · {{ e.title }}</span>
              </button>
            </li>
          }
        </ol>
      </section>
      </div>
    </div>

    <!-- Sistem paneli -->
    <ui-drawer [open]="!!sysCur() && !cur()" label="SAP sistemi" (closed)="sysSel.set(null)">
      @if (sysCur(); as r) {
        @let up = upOf(r);
        <header class="dw-head" [class.red]="r.sap === 'down'">
          <div class="glass-pills"><span class="glass-pill">{{ r.env }}</span><span class="glass-pill">{{ r.product }}</span></div>
          <h2 class="mono-h">{{ r.sid }}</h2><p>{{ r.sap === 'up' ? 'Sistem çalışıyor.' : r.sap === 'down' ? 'Uygulama sunucuları yanıt vermiyor, BTC ekibi ilgileniyor.' : 'Agent bağlantısı olmadığı için durum bilinmiyor.' }}</p>
        </header>
        <div class="dw-b">
          <section class="dw-sec"><h4><ui-icon name="server" [size]="15" /> Bileşenler</h4>
            <ul class="comps">@for (c of comps(r); track c.key) { <li [attr.data-s]="c.state"><span class="grow"><b>{{ c.key }}</b><span class="small muted">{{ c.name }}</span><span class="xs faint">{{ c.note }}</span></span><span class="lvl"><span [class]="'dot ' + cTone[c.state]"></span>{{ cWord[c.state] }}</span></li> }</ul>
          </section>
          <section class="dw-sec"><h4><ui-icon name="clock" [size]="15" /> Son 24 saat <span class="grow"></span> <span>%{{ up.pct.toLocaleString('tr-TR') }} erişilebilir</span></h4>
            <div class="upt" role="img" [attr.aria-label]="'Son 24 saatte yüzde ' + up.pct + ' erişilebilir'">@for (c of up.cells; track $index) { <i [attr.data-s]="c.state" [title]="hm(c.from) + ' ' + cWord[c.state]"></i> }</div>
            <div class="row xs faint mt-1"><span>24 saat önce</span><span class="grow"></span><span>Şimdi</span></div>
            @if (up.lost) { <p class="small muted mt-1">{{ r.sap === 'down' ? 'Yaklaşık ' + up.lost + ' dakikadır yanıt yok.' : 'Yaklaşık ' + up.lost + ' dakikadır ölçüm gelmiyor.' }}</p> }
          </section>
          <ul class="dw-links">
            <li><a routerLink="/portal/kaynak" (click)="pick.pick(r.sid)"><ui-icon name="cpu" [size]="16" /><span class="grow">Kaynak kullanımı</span><ui-icon name="arrowRight" [size]="15" /></a></li>
            <li><a routerLink="/portal/performans" (click)="pick.pick(r.sid)"><ui-icon name="gauge" [size]="16" /><span class="grow">Performans</span><ui-icon name="arrowRight" [size]="15" /></a></li>
          </ul>
        </div>
      }
    </ui-drawer>

    <!-- Kayıt paneli (müşteri görünümü: çözüm önerisi yok) -->
    <ui-drawer [open]="!!cur()" label="Kayıt detayı" (closed)="openRec(null)">
      @if (cur(); as i) {
        @let st = cState(i);
        <header class="dw-head" [class.red]="i.severity === 'P1' && st !== 'done'" [class.amber]="i.severity === 'P2' && st !== 'done'">
          <div class="glass-pills">
            <span class="glass-pill"><b>{{ urgency(i.severity) }}</b></span>
            <span class="glass-pill" [class.hot]="st === 'you'">{{ stateWord[st] }}</span>
            <span class="glass-pill mono">{{ i.incident_id }}</span>
          </div>
          <h2>{{ title(i) }}</h2>
          <p>{{ i.friendly_description }}</p>
        </header>
        <div class="dw-b">
          <section class="dw-sec">
            <h4><ui-icon name="activity" [size]="15" /> Durum</h4>
            <div class="who">
              <span class="av lg navy">{{ initials(i.assigned_consultant.name) }}</span>
              <span class="col grow"><span class="xs faint">İlgilenen danışman</span><b>{{ i.assigned_consultant.name }}</b><span class="small muted">{{ i.assigned_consultant.role }}</span></span>
              @if (st !== 'done') { <span class="tag">{{ fmt(i.sla_remaining_minutes) }} içinde</span> }
            </div>
            <p class="dw-txt mt-2">{{ doing(i) }}</p>
          </section>

          <section class="dw-sec">
            <h4><ui-icon name="messages" [size]="15" /> Mesajlar</h4>
            <ul class="msgs">
              @for (m of msgs(); track $index) {
                <li [class.me]="m.kind === 'customer'">
                  <span class="av sm">{{ initials(m.actor) }}</span>
                  <div class="bub"><div class="xs faint">{{ m.actor }} · {{ m.time }}</div>{{ m.action }}</div>
                </li>
              } @empty { <li class="faint small">Henüz mesaj yok.</li> }
            </ul>
            @if (st !== 'done') {
              <div class="compose">
                <input class="input grow" [(ngModel)]="draft" (keydown.enter)="send(i)" placeholder="Danışmanınıza bir mesaj yazın…" aria-label="Mesaj">
                <button class="btn primary" [disabled]="!draft.trim()" (click)="send(i)"><ui-icon name="send" [size]="15" /> Gönder</button>
              </div>
            }
          </section>

          <section class="dw-sec">
            <h4><ui-icon name="file" [size]="15" /> Kayıt bilgileri</h4>
            <div class="kv">
              <div><div class="k">Kayıt no</div><div class="v mono">{{ i.incident_id }}</div></div>
              <div><div class="k">Modül · işlem</div><div class="v mono">{{ i.module }} · {{ i.tcode }}</div></div>
              <div><div class="k">Etkilenen</div><div class="v">{{ i.affected_users }} kullanıcı</div></div>
              <div><div class="k">İlk görülme</div><div class="v">{{ when(i.first_seen_at) }}</div></div>
            </div>
          </section>
        </div>
      }
    </ui-drawer>
  `,
  styles: [`
    :host { --shadow-p: 0 1px 1px rgba(15,23,41,.03), 0 4px 10px -4px rgba(15,23,41,.08), 0 18px 36px -24px rgba(15,23,41,.22); }
    .page { display: flex; flex-direction: column; gap: 18px; }

    ui-band, .fcards { margin-bottom: 0; } .fc-n small { font-size: 18px; color: var(--text-3); }
    .sh { display: flex; align-items: center; flex-wrap: wrap; gap: 12px; padding: 4px 6px 12px; } .sh h3 { font-family: var(--display); font-size: 17px; font-weight: 700; } .sh .grow, .sc .grow { flex: 1; }
    button.ks { border: 0; font: inherit; color: inherit; text-align: left; cursor: pointer; background: none; }
    .mono-h { font-family: var(--mono) !important; }
    .comps { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
    .comps li { display: flex; align-items: center; gap: 12px; padding: 12px 16px; border-radius: 18px; background: var(--surface-2); } .comps li[data-s=down] { background: var(--red-soft); }
    .comps .grow { flex: 1; display: flex; flex-direction: column; } .comps b { font-weight: 600; }
    .upt { display: flex; gap: 2px; } .upt i { flex: 1; height: 30px; border-radius: 4px; background: var(--green); } .upt i[data-s=down] { background: var(--red); } .upt i[data-s=unknown] { background: var(--line-2); }
    .b-kpis { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }

    /* ---- Premium kart ---- */
    .pcard { position: relative; background: var(--surface); border-radius: 24px; box-shadow: var(--shadow-p); border: 1px solid rgba(15,23,41,.05); overflow: hidden; }
    .pcard::before { content: ''; position: absolute; inset: 0 0 auto; height: 1px; background: linear-gradient(90deg, transparent, rgba(109,139,255,.5), transparent); }
    .ph { display: flex; align-items: flex-end; justify-content: space-between; gap: 12px; padding: 20px 24px 12px; }
    .ph h3 { font-family: var(--display); font-size: 17px; font-weight: 700; letter-spacing: -.015em; }
    .ph h3::before { display: none; }
    .phs { display: block; font-size: 12.5px; color: var(--text-3); margin-top: 2px; }
    .more { display: inline-flex; align-items: center; gap: 4px; font-size: 13px; font-weight: 600; color: var(--acc-text); }
    .more:hover { gap: 7px; }
    .duo { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr); gap: 18px; align-items: stretch; }

    /* Sıralı beliriş */
    .rows li, .feed li { animation: rise .45s cubic-bezier(.2,.7,.2,1) both; animation-delay: calc(var(--i) * 60ms + 120ms); }
    @keyframes rise { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }

    .rows { list-style: none; margin: 0; padding: 0 12px 12px; }
    .row-a { display: flex; align-items: center; gap: 14px; padding: 12px; border-radius: 16px; color: inherit; transition: background .15s; }
    .row-a:hover { background: var(--tint); }
    .row-a:hover .rt { color: var(--acc-text); }
    .sev { width: 40px; height: 40px; border-radius: 14px; display: grid; place-items: center; flex-shrink: 0; }
    .sev[data-s=P1] { background: var(--red-soft); color: var(--red); }
    .sev[data-s=P2] { background: var(--amber-soft); color: var(--amber); }
    .sev[data-s=P3], .sev[data-s=P4] { background: var(--c-blue-soft); color: var(--c-blue); }
    .rb { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px; }
    .rt { font-weight: 600; font-size: 14.5px; transition: color .15s; }
    .rm { display: inline-flex; align-items: center; gap: 7px; font-size: 12.5px; color: var(--text-2); }
    .xs-av { width: 20px; height: 20px; font-size: 9px; background: var(--c-violet-soft); color: var(--c-violet-text); }
    .sla { width: 110px; flex-shrink: 0; display: flex; flex-direction: column; align-items: flex-end; gap: 6px; }
    .sla-t { font-size: 12.5px; font-weight: 600; font-variant-numeric: tabular-nums; }
    .sla-b { width: 100%; height: 5px; border-radius: 99px; background: var(--gray-soft); overflow: hidden; }
    .sla-b i { display: block; height: 100%; border-radius: 99px; transition: width .8s cubic-bezier(.2,.7,.2,1); }
    [data-t=green] { color: var(--green-text); } i[data-t=green] { background: linear-gradient(90deg, #34d399, var(--green)); }
    [data-t=amber] { color: var(--amber-text); } i[data-t=amber] { background: linear-gradient(90deg, #fbbf24, var(--amber)); }
    [data-t=red] { color: var(--red-text); } i[data-t=red] { background: linear-gradient(90deg, #fb7185, var(--red)); }

    .empty-p { display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 34px 20px 40px; text-align: center; }
    .ok-ic { width: 52px; height: 52px; border-radius: 50%; display: grid; place-items: center; background: var(--green-soft); color: var(--green); margin-bottom: 6px; }

    /* Akış */
    .feed { list-style: none; margin: 0; padding: 4px 24px 18px; }
    .feed li { position: relative; display: flex; gap: 12px; padding-bottom: 16px; }
    .feed li:not(:last-child)::after { content: ''; position: absolute; left: 13px; top: 30px; bottom: 2px; width: 2px; background: linear-gradient(var(--line), transparent); }
    .fdot { width: 28px; height: 28px; border-radius: 50%; flex-shrink: 0; display: grid; place-items: center; background: var(--c-blue-soft); color: var(--c-blue); }
    .feed li[data-k=consultant] .fdot { background: var(--c-violet-soft); color: var(--c-violet); }
    .feed li[data-k=customer] .fdot { background: var(--c-peach-soft); color: var(--c-peach); }
    .feed li[data-k=ai] .fdot { background: var(--c-teal-soft); color: var(--c-teal); }
    .fb { display: flex; flex-direction: column; gap: 3px; min-width: 0; color: inherit; padding-top: 4px; }
    .fb:hover .ft2 { color: var(--acc-text); }
    .ft2 { font-size: 13.5px; font-weight: 600; line-height: 1.45; }
    .fm { font-size: 12px; color: var(--text-3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

    .row-a { width: 100%; border: 0; background: none; font: inherit; text-align: left; cursor: pointer; }
    .row-a.on { background: var(--acc-soft); }
    .ok-t { display: inline-flex; align-items: center; gap: 5px; font-size: 12.5px; font-weight: 600; color: var(--green-text); }
    .fb { border: 0; background: none; font: inherit; text-align: left; cursor: pointer; }
    .vt { display: inline-flex; padding: 4px; gap: 2px; border-radius: var(--pill); background: var(--navy-soft); }
    .vt button { height: 30px; padding: 0 14px; border: 0; border-radius: var(--pill); background: none; font: inherit; font-size: 13px; font-weight: 600; color: var(--text-2); cursor: pointer; display: inline-flex; align-items: center; gap: 6px; }
    .vt button b { font-size: 12px; opacity: .7; }
    .vt button.on { background: var(--surface); color: var(--navy-t); box-shadow: 0 1px 3px rgba(11,31,75,.15); }

    .sys { list-style: none; margin: 0; padding: 0 24px 6px; }
    .sys li { display: grid; grid-template-columns: 34px 120px minmax(0, 1fr); align-items: center; gap: 10px; padding: 9px 0; border-bottom: 1px dashed var(--line); font-size: 13.5px; }
    .sys li:last-child { border-bottom: 0; }
    .si { width: 34px; height: 34px; border-radius: 12px; display: grid; place-items: center; background: var(--acc-soft); color: var(--acc-text); }
    .si[data-s=ok] { background: var(--green-soft); color: var(--green); }
    .si[data-s=warn] { background: var(--amber-soft); color: var(--amber); }
    .si[data-s=bad] { background: var(--red-soft); color: var(--red); }
    .sk { color: var(--text-3); font-size: 12.5px; }
    .sys b { font-weight: 600; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .sys b .faint { font-weight: 500; }
    .team { margin: 8px 16px 16px; padding: 14px 16px; border-radius: 18px; background: var(--surface-2); }
    .team ul { list-style: none; margin: 8px 0 0; padding: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px 14px; }
    .team li { display: flex; align-items: center; gap: 8px; font-size: 13px; min-width: 0; }
    .team .grow { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

    .who { display: flex; align-items: center; gap: 12px; padding: 12px 14px; border: 1px solid var(--line); border-radius: 18px; }
    .who b { font-size: 15px; }
    .msgs { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 12px; }
    .msgs li { display: flex; gap: 10px; align-items: flex-start; }
    .msgs li.me { flex-direction: row-reverse; }
    .bub { background: var(--surface-2); border-radius: 14px; padding: 9px 13px; font-size: 13.5px; line-height: 1.5; max-width: 80%; }
    .msgs li.me .bub { background: var(--acc-soft); }
    .compose { display: flex; gap: 8px; margin-top: 14px; }

    .tot { display: flex; align-items: baseline; gap: 6px; }
    .tot b { font-family: var(--display); font-size: 26px; font-weight: 700; letter-spacing: -.02em; color: var(--text); }
    .tot span { font-size: 12.5px; color: var(--text-3); }
    .chart-b { padding: 4px 20px 18px; }

    @media (max-width: 1200px) { .band-in { grid-template-columns: minmax(0, 1fr); } .duo { grid-template-columns: minmax(0, 1fr); } }
    @media (max-width: 640px) { .b-kpis { grid-template-columns: minmax(0, 1fr); } .band-in { padding: 24px 20px; } .band h1 { font-size: 24px; } .sla { width: 80px; } }
    @media (prefers-reduced-motion: reduce) { .pulse, .rows li, .feed li { animation: none; } .gk, .row-a, .sla-b i { transition: none; } }
  `],
})
export class OverviewPage {
  data = inject(SentinelDataService);
  pick = inject(SystemPick);
  private crit = inject(CriticalService);

  systems = this.pick.systems;
  sysSel = signal<string | null>(null);
  sysCur = computed(() => this.systems().find(s => s.sid === this.sysSel()) ?? null);
  healthy = computed(() => this.systems().filter(s => s.level === 'ok').length);
  connected = computed(() => this.systems().filter(s => s.agent !== 'OFFLINE').length);
  critical = computed(() => this.crit.all().filter(t => t.customerId === this.data.currentTenant().tenant_id && t.status !== 'COZULDU').length);
  comps = components;
  cTone = { up: 'green', down: 'red', unknown: 'gray' };
  cWord = { up: 'Çalışıyor', down: 'Yanıt yok', unknown: 'Bilinmiyor' };
  upOf(r: SystemRow) { return uptime(r, this.pick.now()); }
  hm(t: number) { return new Date(t).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }); }
  private router = inject(Router);
  private location = inject(Location);

  view = signal<'open' | 'done'>('open');
  private route = inject(ActivatedRoute);
  sel = signal<string | null>(this.route.snapshot.queryParamMap.get('kayit'));
  draft = '';
  urgency = urgencyLabel;
  cState = customerState;
  stateWord = CUSTOMER_STATE_LABEL;

  closed = computed(() => this.data.tenantIncidents().filter(i => customerState(i) === 'done'));
  list = computed(() => (this.view() === 'open' ? this.open() : this.closed()));
  cur = computed(() => this.data.tenantIncidents().find(i => i.incident_id === this.sel()) ?? null);
  msgs = computed(() => (this.cur()?.timeline ?? []).filter(e => e.kind === 'consultant' || e.kind === 'customer'));
  consultants = computed(() => Object.entries(this.data.currentTenant().consultants));

  openRec(id: string | null) {
    this.sel.set(id);
    this.location.replaceState(this.router.serializeUrl(this.router.createUrlTree([], { relativeTo: this.route, queryParams: { kayit: id }, queryParamsHandling: 'merge' })));
  }
  scrollTo(id: string) { document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  when(iso: string) { const d = new Date(iso); return isNaN(+d) ? iso : d.toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); }
  doing(i: Incident) {
    const s = customerState(i);
    if (s === 'done') return 'Bu kayıt çözüldü. Tekrar yaşarsanız danışmanınıza mesaj yazabilirsiniz.';
    if (s === 'you') return `${i.assigned_consultant.name} çözüm için sizden ek bilgi bekliyor. Aşağıdan mesaj yazabilirsiniz.`;
    return `${i.assigned_consultant.name} sorunu inceliyor. Sizden bir şey gerekmiyor; gelişmeler burada görünür.`;
  }
  send(i: Incident) {
    const t = this.draft.trim();
    if (!t) return;
    this.data.addComment(i.incident_id, 'Siz', t, 'customer');
    this.draft = '';
    this.data.notify('Mesajınız danışmanınıza iletildi.', 'success', 'Gönderildi');
  }

  title = plainTitle;
  fmt = fmtMin;

  health = computed(() => tenantHealth(this.data.currentTenant()));
  tone = computed(() => {
    const t = this.data.currentTenant();
    if (t.agent_health.sap_rfc_ping === 'FAIL') return 'red';
    if (this.health().level !== 'ok' || this.data.tenantIncidents().some(i => i.severity === 'P1' && i.status !== 'RESOLVED')) return 'amber';
    return 'green';
  });
  open = computed(() => this.data.tenantIncidents()
    .filter(i => customerState(i) !== 'done')
    .sort((a, b) => a.severity.localeCompare(b.severity)));
  mine = computed(() => this.data.tenantIncidents().filter(i => customerState(i) === 'you').length);

  statusTitle = computed(() => {
    const t = this.data.currentTenant();
    if (t.agent_health.sap_rfc_ping === 'FAIL') return 'SAP sisteminize şu an ulaşılamıyor';
    const p1 = this.data.tenantIncidents().filter(i => i.severity === 'P1' && i.status !== 'RESOLVED').length;
    if (p1) return `SAP sisteminiz çalışıyor, ${p1} acil olay takipte`;
    return 'SAP sisteminiz sorunsuz çalışıyor';
  });
  statusText = computed(() => {
    const h = this.health();
    const a = this.data.currentTenant().agent_health;
    if (a.sap_rfc_ping === 'FAIL') return 'BTC ekibine haber verildi. Gelişmeleri Kritik Hatalar ekranından izleyebilirsiniz.';
    if (a.silence_alert) return 'SAP çalışıyor, ancak izleme verisi gelmiyor. BTC ekibi kontrol ediyor.';
    if (h.level !== 'ok') return h.detail;
    const p1 = this.data.tenantIncidents().filter(i => i.severity === 'P1' && i.status !== 'RESOLVED');
    if (p1.length) return `${p1[0].assigned_consultant.name} ilgileniyor, hedef çözüm süresine ${fmtMin(p1[0].sla_remaining_minutes)} var.`;
    return 'BTC ekibi sisteminizi 7/24 izliyor.';
  });

  weekTotal = computed(() => this.data.currentTenant().trend_7d.reduce((n, p) => n + p.unique, 0));
  trend = computed(() => {
    const tr = this.data.currentTenant().trend_7d;
    const last = tr.length - 1;
    return {
      labels: tr.map(p => p.day),
      datasets: [{
        label: 'Olay',
        data: tr.map(p => p.unique),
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

  activity = computed(() =>
    this.data.tenantIncidents()
      .flatMap(i => i.timeline.map(e => ({ ...e, id: i.incident_id, title: plainTitle(i) })))
      // Müşteriye iç işleyiş (YZ / self-servis) gösterilmez; yalnızca ekip ve müşteri hareketleri
      .filter(e => e.kind !== 'ai' && !/self-servis/i.test(e.action))
      .sort((a, b) => b.time.localeCompare(a.time))
      .slice(0, 5),
  );

  initials(n: string) { return n.split(/\s+/).filter(w => /^\p{L}/u.test(w)).slice(0, 2).map(w => w[0]).join('').toLocaleUpperCase('tr'); }
  kindIcon(k?: string) { return k === 'consultant' ? 'user' : k === 'customer' ? 'message' : k === 'ai' ? 'sparkles' : 'activity'; }
  slaTone(i: Incident) { const m = i.sla_remaining_minutes; return m <= 60 ? 'red' : m <= 240 ? 'amber' : 'green'; }
  /** Kalan süre çubuğu: 8 saatlik pencereye göre doluluk (prototip) */
  slaPct(i: Incident) { return Math.max(6, Math.min(100, (i.sla_remaining_minutes / 480) * 100)); }

  stateLabel(i: Incident) {
    const s = customerState(i);
    return s === 'btc' ? `${i.assigned_consultant.name} ilgileniyor` : CUSTOMER_STATE_LABEL[s];
  }
}

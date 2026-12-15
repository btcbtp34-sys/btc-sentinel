import { Location } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { CALL_LABEL, CRIT_STATUS, CallStep, CritStatus, CriticalService, CriticalTicket, ago, isRinging, isUnreached } from '../../data/critical.service';
import { OrgService } from '../../data/org.service';
import { SentinelDataService } from '../../data/sentinel-data.service';
import { DrawerComponent } from '../../shared/drawer.component';
import { FlowComponent, FlowStep } from '../../shared/flow.component';
import { IconComponent } from '../../shared/icon.component';
import { initials } from '../../shared/format';

type F = 'open' | 'free' | 'calling' | 'mine' | 'unreached' | 'done';

/**
 * Kritik hatalar: kural motorundan geçen kayıtlar, çağrı sırası ve müşteri bilgilendirmesi.
 * Üzerine alınca arama durur ve müşteriye e-posta gider; işlem girilince müşteriye güncelleme gider.
 */
@Component({
  selector: 'app-critical',
  standalone: true,
  imports: [FormsModule, RouterLink, IconComponent, DrawerComponent, FlowComponent],
  template: `
    <div class="page dense">
      <div class="fcards" role="group" aria-label="Kayıt filtresi">
        @for (f of cards; track f.key) {
          <button class="fc" [attr.data-tone]="f.tone" [class.on]="filter() === f.key" (click)="filter.set(filter() === f.key ? 'open' : f.key)" [attr.aria-pressed]="filter() === f.key">
            <span class="fc-l"><i></i>{{ f.label }}</span><span class="fc-n">{{ cnt(f.key) }}</span><span class="fc-go"></span>
          </button>
        }
      </div>

      <section class="card">
        <div class="toolbar dt-bar">
          <select class="select sm" aria-label="Müşteri" [ngModel]="tenant()" (ngModelChange)="tenant.set($event)">
            <option value="">Tüm müşteriler</option>
            @if (data.canFocus()) {
              <option value="@ekip">Sadece ekibim</option>
              @if (data.scope().direct.size) { <option value="@ozel">Özel yetkililerim</option> }
            }
            @for (t of data.tenants(); track t.tenant_id) { <option [value]="t.tenant_id">{{ t.short_name }}</option> }
          </select>
          <select class="select sm" aria-label="Durum" [ngModel]="filter()" (ngModelChange)="filter.set($event)">
            <option value="open">Açık kayıtlar ({{ cnt('open') }})</option>
            @for (f of cards; track f.key) { <option [value]="f.key">{{ f.label }} ({{ cnt(f.key) }})</option> }
          </select>
          <span class="grow"></span>
          <label class="search"><ui-icon name="search" [size]="14" /><input class="input sm" placeholder="Kayıt, müşteri, SID ara…" aria-label="Ara" [ngModel]="q()" (ngModelChange)="q.set($event)"></label>
        </div>
        <div class="tbl-wrap">
          <table class="dt">
            <thead><tr><th>Kayıt</th><th>Müşteri / SID</th><th>Eşleşen key</th><th>Çağrı durumu</th><th>Sorumlu</th><th>Durum</th><th>Geçen süre</th><th></th></tr></thead>
            <tbody>
              @for (t of rows(); track t.id) {
                <tr class="rw" tabindex="0" [class.on]="sel() === t.id" [class.off]="t.status === 'COZULDU'" [class.pin]="unreached(t)" (click)="openT(t.id)" (keydown.enter)="openT(t.id)">
                  <td><span class="t1">{{ t.summary }}</span><span class="t2 mono">{{ t.id }}{{ t.count > 1 ? ' · ' + t.count + ' kez' : '' }}</span></td>
                  <td><span class="t0">{{ crit.customerName(t.customerId) }}</span><span class="t2 mono">{{ t.sid }} / {{ t.env }}</span></td>
                  <td><span class="mono key" [title]="t.key">{{ t.key }}</span><span class="t2">{{ t.source }}</span></td>
                  <td><span [class]="'tag sm ' + call[t.call].tone">@if (ringing(t)) { <ui-icon name="phoneCall" [size]="11" /> }{{ call[t.call].label }}</span></td>
                  <td>@if (ownerName(t); as n) { {{ n }} } @else { <span class="none">Atanmadı</span> }</td>
                  <td><span [class]="'tag sm ' + status[t.status].tone">{{ status[t.status].label }}</span></td>
                  <td>{{ elapsed(t) }}</td>
                  <td class="act" (click)="$event.stopPropagation()" (keydown.enter)="$event.stopPropagation()">
                    @if (!t.ownerId && t.status !== 'COZULDU') { <button class="btn sm primary" type="button" (click)="crit.claim(t.id)">Üzerine al</button> }
                  </td>
                </tr>
              }
              @if (!rows().length) { <tr><td colspan="8" class="empty-s">{{ filter() === 'open' ? 'Açık kritik hata yok.' : 'Bu filtrede kayıt yok.' }}</td></tr> }
            </tbody>
          </table>
        </div>
      </section>
    </div>

    <ui-drawer [open]="!!cur()" label="Kritik hata detayı" (closed)="openT(null)">
      @if (cur(); as t) {
        @let open = t.status !== 'COZULDU';
        @let mine = t.ownerId === data.session()?.consultantId;
        <header class="dw-head" [class.red]="open && !t.ownerId" [class.amber]="open && !!t.ownerId">
          <div class="glass-pills">
            <span class="glass-pill"><b>{{ status[t.status].label }}</b></span>
            <span class="glass-pill"><ui-icon name="building" [size]="14" /> {{ crit.customerName(t.customerId) }}</span>
            <span class="glass-pill mono">{{ t.sid }} / {{ t.env }}</span>
            <span class="glass-pill"><ui-icon name="timer" [size]="14" /> {{ elapsed(t) }}</span>
            <span class="glass-pill mono">{{ t.id }}</span>
          </div>
          <h2>{{ t.summary }}</h2>
          <p>{{ t.activities[0].text }}</p>
        </header>

        @if (open) {
          <div class="dw-acts">
            @if (!mine) { <button class="pbtn pri" type="button" (click)="crit.claim(t.id)"><ui-icon name="userCheck" [size]="14" /> Üzerine al</button> }
            @if (ownerName(t); as n) { <span class="pbtn who still"><span class="av navy">{{ ini(n) }}</span> {{ mine ? 'Sizde' : n }}</span> }
            <label class="pbtn"><ui-icon name="arrowLR" [size]="14" /> {{ t.ownerId ? 'Devret' : 'Ata' }} <ui-icon name="chevronDown" [size]="13" />
              <select ngModel="" #dv (change)="hand(t, dv)" aria-label="Danışman seç">
                <option value="">Danışman seçin</option>
                @for (c of crit.eligible(t); track c.id) { <option [value]="c.id">{{ c.name }} ({{ org.viaOf(c.id, t.customerId) }})</option> }
              </select>
            </label>
            @if (!data.scope().has(t.customerId)) { <span class="faint small">Bu müşteriye yetkiniz bitti; kayıt kapanana kadar sizde kalır.</span> }
          </div>
        }

        <div class="dw-b">
          <section class="dw-sec">
            <h4><ui-icon name="activity" [size]="15" /> Akış <span class="grow"></span><span class="small muted">Yalnızca BTC ekibi görür</span></h4>
            <ui-flow [steps]="flow(t)" />
          </section>

          @if (open) {
            <section class="dw-sec">
              <h4><ui-icon name="edit" [size]="15" /> İşlem gir</h4>
              @if (!t.ownerId) { <p class="small muted">İşlem girmek için önce kaydı üzerinize alın. Müşteriye müdahalenin başladığı e-posta ile bildirilir.</p> }
              @else {
                <div class="work">
                  <div class="seg" role="group" aria-label="Kime görünsün?">
                    <button type="button" [class.on]="toCustomer()" (click)="toCustomer.set(true)"><ui-icon name="mail" [size]="14" /> Müşteriye bildir</button>
                    <button type="button" [class.on]="!toCustomer()" (click)="toCustomer.set(false)"><ui-icon name="lock" [size]="14" /> Ekip içi not</button>
                  </div>
                  <textarea class="textarea mt-1" rows="3" [(ngModel)]="draft" aria-label="Açıklama" [placeholder]="toCustomer() ? 'Yapılan işlemi müşterinin anlayacağı dille yazın…' : 'Yalnızca BTC ekibinin göreceği not…'"></textarea>
                  <div class="row wrap mt-1">
                    @if (toCustomer()) {
                      <select class="select" aria-label="Yeni durum" [(ngModel)]="next">
                        <option value="ISLEMDE">İşlemde</option><option value="MUSTERI">Müşteri bekleniyor</option><option value="COZULDU">Çözüldü</option>
                      </select>
                    }
                    <span class="grow"></span>
                    <button class="btn primary" type="button" [disabled]="!draft.trim()" (click)="save(t)">{{ toCustomer() ? 'Kaydet ve müşteriye gönder' : 'Notu kaydet' }}</button>
                  </div>
                </div>
              }
            </section>
          }

          <section class="dw-sec">
            <h4><ui-icon name="phone" [size]="15" /> Çağrı sırası <span class="grow"></span><span [class]="'tag sm ' + call[t.call].tone">{{ call[t.call].label }}</span></h4>
            @if (t.call === 'LISTE_YOK') { <p class="note red">Bu şirketin çağrı listesi tanımlı değil, kimse aranmadı.</p> }
            <ol class="calls">
              @for (s of t.callLog; track $index) {
                <li [attr.data-t]="s.tone">
                  <span class="cs"><ui-icon [name]="callIcon[s.tone]" [size]="15" /></span>
                  <span class="col grow"><b>Danışman {{ s.step }}{{ nameOf(s.consultantId) ? ': ' + nameOf(s.consultantId) : '' }}</b><span class="small muted">{{ s.result }}</span></span>
                  <span class="col ra"><span class="mono">{{ s.phone }}</span><span class="xs faint">{{ clock(s.at) }}</span></span>
                </li>
              }
              @if (waiting(t); as w) { <li data-t="next"><span class="cs"><ui-icon name="phone" [size]="15" /></span><span class="col grow"><b>Danışman 2: {{ w }}</b><span class="small muted">Danışman 1'e ulaşılamazsa aranacak</span></span></li> }
            </ol>
            @if (ringing(t)) {
              <div class="sim">
                <span class="xs faint">Demo: aramanın sonucunu seçin</span>
                <div class="row wrap">
                  <button class="pbtn ok" type="button" (click)="crit.callAck(t.id)"><ui-icon name="check" [size]="14" /> 1'e bastı, onayladı</button>
                  <button class="pbtn" type="button" (click)="crit.callFail(t.id, 'Yanıt vermedi')"><ui-icon name="phoneOff" [size]="14" /> Ulaşılamadı{{ t.call === 'ARANIYOR_1' ? ' (2. danışmana geç)' : '' }}</button>
                  <button class="pbtn" type="button" (click)="crit.callFail(t.id, 'Telesekreter: onay tuşuna basılmadı')">Telesekreter açtı</button>
                </div>
              </div>
            }
          </section>

          <section class="dw-sec">
            <h4><ui-icon name="history" [size]="15" /> Geçmiş</h4>
            <ol class="tl2">
              @for (a of t.activities; track $index) {
                <li [attr.data-k]="kind[a.kind]"><span class="td"></span><span class="col"><span>{{ a.text }}</span>
                  <span class="xs faint">{{ clock(a.at) }} · {{ a.who }}@if (a.via && a.via !== 'Ekip') { · {{ a.via }} }</span>
                  @if (!a.visible) { <span class="tag sm amber lockt"><ui-icon name="lock" [size]="11" /> Müşteri görmez</span> }
                </span></li>
              }
            </ol>
          </section>

          <section class="dw-sec">
            <h4><ui-icon name="mail" [size]="15" /> Gönderilen e-postalar <span class="grow"></span><span class="small muted">{{ t.mails.length }}</span></h4>
            @for (m of mailsOf(t); track m.at) {
              <details class="ml">
                <summary><span class="grow"><b>{{ m.subject }}</b><span class="xs faint">{{ clock(m.at) }} · {{ m.ok ? m.to.join(', ') : 'Alıcı tanımlı değil' }}</span></span><span [class]="'tag sm ' + (m.ok ? 'green' : 'red')">{{ m.ok ? 'Gönderildi' : 'Gönderilemedi' }}</span></summary>
                <div class="mb-in">@if (m.cc.length) { <p class="xs faint">Bilgi: {{ m.cc.join(', ') }}</p> }<pre>{{ m.body }}</pre></div>
              </details>
            } @empty { <p class="faint small">Kayıt üzerine alınınca müşteriye ilk e-posta gider.</p> }
          </section>

          @if (t.alarmId) {
            <section class="dw-sec">
              <h4><ui-icon name="bell" [size]="15" /> Bağlı sistem alarmı</h4>
              <ul class="dw-links"><li><a routerLink="/merkez/alarmlar" [queryParams]="{ alarm: t.alarmId }"><ui-icon name="bell" [size]="16" /><span class="grow mono">{{ t.alarmId }}</span><ui-icon name="arrowRight" [size]="15" /></a></li></ul>
            </section>
          }
        </div>
      }
    </ui-drawer>
  `,
  styles: [`
    .key { display: inline-block; max-width: 210px; overflow: hidden; text-overflow: ellipsis; vertical-align: bottom; }
    .none { color: var(--amber-text); font-weight: 600; }
    .act { text-align: right; }
    .rw.pin { background: var(--red-soft); } .rw.pin:hover { background: var(--red-soft); }
    .still { cursor: default; }
    .dw-acts select { width: 100%; }
    .work { padding: 14px; border-radius: 18px; background: var(--surface-2); }
    .work .seg button { height: 32px; padding: 0 14px; font-size: 13px; }
    .calls { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
    .calls li { display: flex; align-items: center; gap: 12px; padding: 10px 14px; border-radius: 16px; background: var(--surface-2); font-size: 13.5px; }
    .calls b { font-weight: 600; } .ra { text-align: right; align-items: flex-end; }
    .cs { width: 32px; height: 32px; border-radius: 50%; display: grid; place-items: center; flex: none; background: var(--gray-soft); color: var(--gray-text); }
    [data-t=ok] .cs { background: var(--green-soft); color: var(--green-text); } [data-t=bad] .cs { background: var(--red-soft); color: var(--red-text); } [data-t=wait] .cs { background: var(--amber-soft); color: var(--amber-text); }
    .calls li[data-t=next] { background: none; border: 1px dashed var(--line-2); }
    .sim { margin-top: 10px; padding: 12px 14px; border-radius: 16px; border: 1px dashed var(--line-2); display: flex; flex-direction: column; gap: 8px; }
    .lockt { align-self: flex-start; margin-top: 2px; }
    .ml { border: 1px solid var(--line); border-radius: 16px; margin-bottom: 6px; }
    .ml summary { display: flex; align-items: center; gap: 10px; padding: 10px 14px; list-style: none; color: var(--text) !important; }
    .ml summary b { display: block; font-weight: 600; font-size: 13px; }
    .mb-in { padding: 4px 14px 14px; } .mb-in pre { margin: 6px 0 0; font: inherit; font-size: 13px; line-height: 1.55; white-space: pre-wrap; color: var(--text-2); }
  `],
})
export class CriticalPage {
  data = inject(SentinelDataService);
  org = inject(OrgService);
  crit = inject(CriticalService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private location = inject(Location);

  status = CRIT_STATUS;
  call = CALL_LABEL;
  ringing = isRinging;
  unreached = isUnreached;
  ini = initials;
  callIcon: Record<CallStep['tone'], string> = { wait: 'phoneCall', ok: 'check', bad: 'phoneOff', skip: 'minus' };
  kind: Record<string, string> = { SISTEM: 'start', USTLENDI: 'system', ISLEM: 'system', COZULDU: 'done', IC_NOT: 'note', DEVIR: 'system', MUSTERI: 'customer' };

  cards: { key: F; label: string; tone: string }[] = [
    { key: 'free', label: 'Atama bekleyen', tone: 'amber' }, { key: 'calling', label: 'Çağrı sürecinde', tone: 'blue' }, { key: 'mine', label: 'Üzerimde', tone: 'violet' },
    { key: 'unreached', label: 'Ulaşılamayan', tone: 'red' }, { key: 'done', label: 'Çözülen', tone: 'green' },
  ];
  filter = signal<F>('open');
  tenant = signal('');
  q = signal('');
  sel = signal<string | null>(this.route.snapshot.queryParamMap.get('kayit'));
  toCustomer = signal(true);
  draft = '';
  next: CritStatus = 'ISLEMDE';

  constructor() { this.route.queryParamMap.subscribe(p => { const id = p.get('kayit'); if (id) this.sel.set(id); }); }

  private match(t: CriticalTicket, f: F) {
    if (f === 'done') return t.status === 'COZULDU';
    if (t.status === 'COZULDU') return false;
    if (f === 'free') return !t.ownerId;
    if (f === 'calling') return isRinging(t);
    if (f === 'mine') return t.ownerId === this.data.session()?.consultantId;
    if (f === 'unreached') return isUnreached(t);
    return true;
  }
  private base = computed(() => {
    const q = this.q().trim().toLocaleLowerCase('tr');
    return this.crit.visible().filter(t => this.data.inTenant(this.tenant(), t.customerId)
      && (!q || `${t.id} ${t.summary} ${t.key} ${t.sid} ${this.crit.customerName(t.customerId)}`.toLocaleLowerCase('tr').includes(q)));
  });
  cnt(f: F) { return this.base().filter(t => this.match(t, f)).length; }
  /** Ulaşılamayanlar en üstte, sonra sahipsizler, sonra en eski açık kayıt */
  rows = computed(() => this.base().filter(t => this.match(t, this.filter())).sort((a, b) =>
    Number(isUnreached(b)) - Number(isUnreached(a)) || Number(!!a.ownerId) - Number(!!b.ownerId) || (a.status === 'COZULDU' ? b.createdAt - a.createdAt : a.createdAt - b.createdAt)));
  cur = computed(() => this.crit.visible().find(t => t.id === this.sel()) ?? null);

  nameOf(id: string | null) { return this.org.consultant(id)?.name ?? ''; }
  ownerName(t: CriticalTicket) { return this.nameOf(t.ownerId); }
  waiting(t: CriticalTicket) { return t.call === 'ARANIYOR_1' ? this.nameOf(this.org.callOf(t.customerId).c2) : ''; }
  elapsed(t: CriticalTicket) { return ago((t.resolvedAt ?? Math.max(this.org.realNow(), t.createdAt)) - t.createdAt); }
  /** Kaydın akışı: algılandı → arama → üzerine alma → e-posta → işlem → çözüm */
  flow(t: CriticalTicket): FlowStep[] {
    const last = (...k: string[]) => [...t.activities].reverse().find(a => k.includes(a.kind)), time = (at?: number) => (at ? this.clock(at) : undefined);
    const ring = t.callLog.at(-1), took = last('USTLENDI', 'DEVIR'), work = last('ISLEM'), mail = t.mails.at(-1), done = t.status === 'COZULDU', who = this.nameOf(ring?.consultantId ?? null);
    const call: FlowStep = { icon: 'phone', label: 'Arama yapıldı', time: time(ring?.at), note: who, state: 'done' };
    if (isRinging(t)) Object.assign(call, { icon: 'phoneCall', label: 'Aranıyor', state: 'now' });
    else if (t.call === 'ULASILAMADI' || t.call === 'LISTE_YOK') Object.assign(call, { icon: 'phoneOff', note: t.call === 'LISTE_YOK' ? 'Liste tanımlı değil' : 'Ulaşılamadı', label: t.call === 'LISTE_YOK' ? 'Aranamadı' : 'Arama yapıldı', state: 'bad' });
    else if (t.call === 'DURDURULDU') Object.assign(call, { label: 'Arama durdu', note: 'Ekrandan alındı', state: 'skip' });
    return [
      { icon: 'zap', label: 'Hata algılandı', note: t.source, time: time(t.createdAt), state: 'done' },
      call,
      t.ownerId ? { icon: 'userCheck', label: 'Üzerine alındı', note: this.ownerName(t), time: time(took?.at), state: 'done' } : { icon: 'userCheck', label: 'Üzerine alma', state: 'wait' },
      mail ? { icon: 'mail', label: mail.ok ? 'E-posta atıldı' : 'E-posta gitmedi', note: mail.ok ? `${t.mails.length} e-posta` : 'Alıcı tanımlı değil', time: time(mail.at), state: mail.ok ? 'done' : 'bad' } : { icon: 'mail', label: 'Müşteriye e-posta', state: 'wait' },
      t.status === 'MUSTERI' ? { icon: 'clock', label: 'Müşteri bekleniyor', note: 'Yanıt gelmedi', time: time(work?.at), state: 'now' }
        : work ? { icon: 'edit', label: 'İşlem yapıldı', note: work.who, time: time(work.at), state: 'done' } : { icon: 'edit', label: 'İşlem', state: done ? 'skip' : 'wait' },
      { icon: 'check', label: done ? 'Sorun çözüldü' : 'Çözüm', note: done ? last('COZULDU')?.who : undefined, time: time(t.resolvedAt), state: done ? 'done' : 'wait' },
    ];
  }
  mailsOf(t: CriticalTicket) { return [...t.mails].reverse(); }
  clock(at: number) {
    const d = new Date(at), o = { hour: '2-digit', minute: '2-digit' } as const;
    return d.toDateString() === new Date().toDateString() ? d.toLocaleTimeString('tr-TR', o) : d.toLocaleString('tr-TR', { day: 'numeric', month: 'short', ...o });
  }

  openT(id: string | null) {
    this.sel.set(id);
    this.draft = ''; this.next = 'ISLEMDE'; this.toCustomer.set(true);
    this.location.replaceState(this.router.serializeUrl(this.router.createUrlTree([], { relativeTo: this.route, queryParams: { kayit: id } })));
  }
  hand(t: CriticalTicket, el: HTMLSelectElement) { const id = el.value; el.value = ''; if (id) this.crit.reassign(t.id, id); }
  save(t: CriticalTicket) {
    const x = this.draft.trim();
    if (!x) return;
    this.crit.addAction(t.id, x, this.next, this.toCustomer());
    this.draft = '';
  }
}

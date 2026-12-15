import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { CRIT_STATUS, CritStatus, CriticalService, CriticalTicket } from '../../data/critical.service';
import { OrgService } from '../../data/org.service';
import { SentinelDataService } from '../../data/sentinel-data.service';
import { DrawerComponent } from '../../shared/drawer.component';
import { IconComponent } from '../../shared/icon.component';
import { initials } from '../../shared/format';

type F = '' | 'open' | 'work' | 'done';
const GROUP: Record<CritStatus, F> = { ACIK: 'open', USTLENILDI: 'work', ISLEMDE: 'work', MUSTERI: 'work', COZULDU: 'done' };

/** Müşteriye giden görünüm. Çağrı adımları, telefonlar, iç notlar ve e-posta günlüğü buraya hiç alınmaz. */
interface View { id: string; sid: string; env: string; summary: string; at: number; status: CritStatus; who: string; mail: string; log: { at: number; who: string; kind: string; text: string }[]; }

/** Müşteri portalı > Kritik Hatalar */
@Component({
  selector: 'app-portal-critical',
  standalone: true,
  imports: [FormsModule, IconComponent, DrawerComponent],
  template: `
    <div class="page">
      <div class="fcards" role="group" aria-label="Durum filtresi">
        @for (c of cards; track c.key) {
          <button class="fc" [attr.data-tone]="c.tone" [class.on]="f() === c.key" [attr.aria-pressed]="f() === c.key" (click)="f.set(f() === c.key ? '' : c.key)"><span class="fc-l"><i></i>{{ c.label }}</span><span class="fc-n">{{ count(c.key) }}</span><span class="fc-go"></span></button>
        }
      </div>
      <section class="card">
        <div class="toolbar dt-bar">
          <select class="select sm" aria-label="SAP sistemi" [ngModel]="sid()" (ngModelChange)="sid.set($event)"><option value="">Tüm sistemler</option>@for (s of sids(); track s) { <option>{{ s }}</option> }</select>
          <select class="select sm" aria-label="Tarih" [ngModel]="days()" (ngModelChange)="days.set($event)"><option [ngValue]="0">Tüm tarihler</option><option [ngValue]="1">Son 24 saat</option><option [ngValue]="7">Son 7 gün</option><option [ngValue]="30">Son 30 gün</option></select>
        </div>
        <div class="tbl-wrap">
          <table class="dt">
            <thead><tr><th>Hata</th><th>Sistem</th><th>Tespit</th><th>Durum</th><th>İlgilenen danışman</th></tr></thead>
            <tbody>
              @for (t of rows(); track t.id) {
                <tr class="rw" tabindex="0" [class.on]="sel() === t.id" (click)="sel.set(t.id)" (keydown.enter)="sel.set(t.id)">
                  <td><span class="t1">{{ t.summary }}</span><span class="t2 mono">{{ t.id }}</span></td>
                  <td class="mono">{{ t.sid }} / {{ t.env }}</td>
                  <td>{{ when(t.at) }}</td>
                  <td><span [class]="'tag sm ' + st[t.status].tone">{{ st[t.status].customer }}</span></td>
                  <td>@if (t.who) { {{ t.who }}<span class="t2">{{ t.mail }}</span> } @else { <span class="muted">Danışman atanıyor</span> }</td>
                </tr>
              } @empty { <tr><td colspan="5" class="empty-s">{{ all().length ? 'Bu filtrede kayıt yok.' : 'Kritik hata yok. Sistemleriniz izlenmeye devam ediyor.' }}</td></tr> }
            </tbody>
          </table>
        </div>
      </section>
    </div>

    <ui-drawer [open]="!!cur()" label="Kritik hata" (closed)="sel.set(null)">
      @if (cur(); as t) {
        <header class="dw-head" [class.red]="t.status === 'ACIK'">
          <div class="glass-pills"><span class="glass-pill"><b>{{ st[t.status].customer }}</b></span><span class="glass-pill mono">{{ t.sid }} / {{ t.env }}</span><span class="glass-pill mono">{{ t.id }}</span></div>
          <h2>{{ t.summary }}</h2><p>{{ when(t.at) }} tarihinde tespit edildi.</p>
        </header>
        <div class="dw-b">
          @if (t.who) {
            <div class="who"><span class="av lg navy">{{ ini(t.who) }}</span><span class="col grow"><span class="xs faint">İlgilenen danışman</span><b>{{ t.who }}</b><a [href]="'mailto:' + t.mail" class="small">{{ t.mail }}</a></span></div>
          } @else { <p class="note blue">Hata BTC ekibine iletildi. Bir danışman kaydı üzerine aldığında adını burada göreceksiniz.</p> }
          <section class="dw-sec">
            <h4><ui-icon name="activity" [size]="15" /> Neler yapıldı</h4>
            <ol class="tl2">@for (a of t.log; track $index) { <li [attr.data-k]="a.kind === 'COZULDU' ? 'done' : a.kind === 'MUSTERI' ? 'customer' : 'system'"><span class="td"></span><span class="col"><span>{{ a.text }}</span><span class="xs faint">{{ a.who }} · {{ when(a.at) }}</span></span></li> }</ol>
          </section>
          @if (t.status !== 'COZULDU') {
            @if (data.tenantLocked()) {
              <div class="compose"><input class="input grow" [(ngModel)]="draft" (keydown.enter)="send(t.id)" [placeholder]="t.status === 'MUSTERI' ? 'Danışmanınız yanıtınızı bekliyor…' : 'BTC ekibine mesaj yazın…'" aria-label="Mesaj"><button class="btn primary" type="button" [disabled]="!draft.trim()" (click)="send(t.id)"><ui-icon name="send" [size]="15" /> Gönder</button></div>
            } @else { <p class="small muted">Müşteri gözüyle bakıyorsunuz. Buradan yalnızca müşteri mesaj yazabilir.</p> }
          }
        </div>
      }
    </ui-drawer>
  `,
  styles: [`
    .who { display: flex; align-items: center; gap: 12px; padding: 12px 14px; border: 1px solid var(--line); border-radius: 18px; } .who b { font-size: 15px; font-weight: 600; }
    .compose { display: flex; gap: 8px; }
  `],
})
export class PortalCriticalPage {
  data = inject(SentinelDataService);
  private org = inject(OrgService);
  private crit = inject(CriticalService);
  st = CRIT_STATUS;
  ini = initials;
  cards: { key: F; label: string; tone: string }[] = [{ key: 'open', label: 'Açık', tone: 'red' }, { key: 'work', label: 'Müdahale edilen', tone: 'blue' }, { key: 'done', label: 'Çözülen', tone: 'green' }];

  f = signal<F>('');
  sid = signal('');
  days = signal(0);
  sel = signal<string | null>(inject(ActivatedRoute).snapshot.queryParamMap.get('kayit'));
  draft = '';

  private view = (t: CriticalTicket): View => {
    const c = this.org.consultant(t.ownerId);
    return { id: t.id, sid: t.sid, env: t.env, summary: t.summary, at: t.createdAt, status: t.status, who: c?.name ?? '', mail: c?.email ?? '', log: t.activities.filter(a => a.visible).map(({ at, who, kind, text }) => ({ at, who, kind, text })).reverse() };
  };
  all = computed(() => this.crit.all().filter(t => t.customerId === this.data.currentTenant().tenant_id).sort((a, b) => b.createdAt - a.createdAt).map(this.view));
  sids = computed(() => [...new Set([...this.data.systems().filter(s => s.tenant_id === this.data.currentTenant().tenant_id).map(s => s.sid), ...this.all().map(t => t.sid)])]);
  private base = computed(() => this.all().filter(t => (!this.sid() || t.sid === this.sid()) && (!this.days() || t.at > this.org.realNow() - this.days() * 86400000)));
  rows = computed(() => this.base().filter(t => !this.f() || GROUP[t.status] === this.f()));
  cur = computed(() => this.all().find(t => t.id === this.sel()) ?? null);
  count(k: F) { return this.base().filter(t => GROUP[t.status] === k).length; }
  when(t: number) { return new Date(t).toLocaleString('tr-TR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }); }
  send(id: string) {
    const text = this.draft.trim();
    if (!text) return;
    this.crit.customerMessage(id, this.data.me(), text);
    this.draft = '';
    this.data.notify('Mesajınız BTC ekibine iletildi.', 'success', 'Gönderildi');
  }
}

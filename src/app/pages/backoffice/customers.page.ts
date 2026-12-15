import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { OrgService } from '../../data/org.service';
import { CustomerUser, fromIso, isoDay } from '../../data/org-seed';
import { SentinelDataService } from '../../data/sentinel-data.service';
import { ENVS, Env } from '../../data/systems';
import { DrawerComponent } from '../../shared/drawer.component';
import { IconComponent } from '../../shared/icon.component';

/** Backoffice > Müşteriler: şirket, SAP sistemleri, sorumlu ekipler, portal/bildirim kullanıcıları ve kişiye özel yetkiler */
@Component({
  selector: 'app-bo-customers',
  standalone: true,
  imports: [FormsModule, RouterLink, IconComponent, DrawerComponent],
  template: `
    <div class="page">
      <div class="seg tabs" role="group" aria-label="Görünüm">
        <button type="button" [class.on]="tab() === 'list'" (click)="tab.set('list')">Müşteriler <span class="n">{{ org.tenants().length }}</span></button>
        <button type="button" [class.on]="tab() === 'access'" (click)="tab.set('access')">Kişiye özel yetkiler <span class="n">{{ org.access().length }}</span></button>
      </div>

      @if (tab() === 'list') {
        @if (org.unassigned().length && teamF() !== '-') {
          <button type="button" class="warnb" (click)="teamF.set('-')"><ui-icon name="alert" [size]="16" /><span><b>{{ org.unassigned().length }} müşteriye ekip atanmamış.</b> Kayıtlarını yalnızca backoffice görüyor.</span><span class="go">Göster</span></button>
        }
        <section class="card">
          <div class="toolbar dt-bar">
            <select class="select sm" aria-label="Ekip" [ngModel]="teamF()" (ngModelChange)="teamF.set($event)"><option value="">Tüm ekipler</option><option value="-">Ekip atanmamış</option>@for (t of org.teams(); track t.id) { <option [value]="t.id">{{ t.name }}</option> }</select>
            <span class="grow"></span>
            <label class="search"><ui-icon name="search" [size]="14" /><input class="input sm" placeholder="Müşteri, SID ara…" aria-label="Ara" [ngModel]="q()" (ngModelChange)="q.set($event)"></label>
            <button class="btn sm primary" type="button" (click)="adding.set(true)"><ui-icon name="plus" [size]="14" /> Müşteri</button>
          </div>
          <div class="tbl-wrap">
            <table class="dt">
              <thead><tr><th>Müşteri</th><th>Sorumlu ekip</th><th>SAP sistemleri</th><th>Bildirim alıcısı</th><th>Çağrı listesi</th></tr></thead>
              <tbody>
                @for (t of rows(); track t.tenant_id) {
                  <tr class="rw" tabindex="0" [class.on]="sel() === t.tenant_id" (click)="sel.set(t.tenant_id)" (keydown.enter)="sel.set(t.tenant_id)">
                    <td><span class="t1">{{ t.short_name }}</span><span class="t2">{{ t.sla_tier }}</span></td>
                    <td>@for (n of teamNames(t.tenant_id); track n) { <span class="tag sm blue mr">{{ n }}</span> } @empty { <span class="tag sm red">Atanmadı</span> }</td>
                    <td><span class="mono">{{ sids(t.tenant_id) || 'Tanımlanmadı' }}</span></td>
                    <td>@if (mailCount(t.tenant_id); as n) { {{ n }} kişi } @else { <span class="tag sm red">Yok</span> }</td>
                    <td><span [class]="'tag sm ' + (org.callState(t.tenant_id) === 'ok' ? 'green' : 'amber')">{{ org.callState(t.tenant_id) === 'ok' ? 'Tamam' : 'Eksik' }}</span></td>
                  </tr>
                } @empty { <tr><td colspan="5" class="empty-s">Bu filtrede müşteri yok.</td></tr> }
              </tbody>
            </table>
          </div>
        </section>
      } @else {
        <section class="card">
          <div class="card-h"><h3>Yeni özel yetki</h3></div>
          <div class="card-b grant">
            <div class="field"><label for="gc">Danışman</label><select id="gc" class="select" [(ngModel)]="g.consultantId"><option value="">Seçin</option>@for (c of staff(); track c.id) { <option [value]="c.id">{{ c.name }}</option> }</select></div>
            <div class="field"><label for="gt">Müşteri</label><select id="gt" class="select" [(ngModel)]="g.customerId"><option value="">Seçin</option>@for (t of org.tenants(); track t.tenant_id) { <option [value]="t.tenant_id">{{ t.short_name }}</option> }</select></div>
            <div class="field"><label for="ge">Bitiş günü (isteğe bağlı)</label><input id="ge" class="input" type="date" [min]="today" [(ngModel)]="g.until"></div>
            <button class="btn primary" type="button" [disabled]="!g.consultantId || !g.customerId || already()" (click)="grant()">Yetki ver</button>
          </div>
          @if (g.consultantId && g.customerId && already()) { <p class="hint">Bu danışman müşteriyi zaten ekibi üzerinden görüyor.</p> }
          <div class="tbl-wrap">
            <table class="dt">
              <thead><tr><th>Danışman</th><th>Müşteri</th><th>Geçerlilik</th><th></th></tr></thead>
              <tbody>
                @for (a of org.access(); track a.id) {
                  <tr [class.off]="org.expired(a)">
                    <td><b class="t0">{{ org.consultant(a.consultantId)?.name }}</b></td>
                    <td>{{ data.tenantById(a.customerId)?.short_name }}</td>
                    <td>@if (!a.expiresAt) { <span class="tag sm blue">Süresiz</span> } @else { <span [class]="'tag sm ' + (org.expired(a) ? 'gray' : 'amber')">{{ day(a.expiresAt) }}{{ org.expired(a) ? ' günü bitti' : ' gününe kadar' }}</span> }</td>
                    <td class="r"><button class="btn sm ghost" type="button" (click)="revoke(a.id)">{{ org.expired(a) ? 'Listeden sil' : 'Yetkiyi kaldır' }}</button></td>
                  </tr>
                } @empty { <tr><td colspan="4" class="empty-s">Kişiye özel yetki yok.</td></tr> }
              </tbody>
            </table>
          </div>
        </section>
      }
    </div>

    <!-- Yeni müşteri -->
    <ui-drawer [open]="adding()" label="Yeni müşteri" (closed)="adding.set(false)">
      <header class="dw-head"><h2>Yeni müşteri</h2><p>Kaydettikten sonra ekip, SAP sistemi ve bildirim alıcıları eklenir.</p></header>
      <div class="dw-b form">
        <div class="field"><label for="nn">Kısa ad</label><input id="nn" class="input" [(ngModel)]="n.name"></div>
        <div class="field"><label for="nc">Şirket unvanı</label><input id="nc" class="input" [(ngModel)]="n.company"></div>
        <div class="field"><label for="ns">Hizmet paketi</label><select id="ns" class="select" [(ngModel)]="n.tier"><option>7/24 Kritik Destek</option><option>Mesai İçi + Kritik P1</option><option>Mesai İçi Standart</option></select></div>
        <div class="row"><button class="btn primary" type="button" [disabled]="!n.name.trim()" (click)="create()">Müşteriyi kaydet</button><button class="btn ghost" type="button" (click)="adding.set(false)">Vazgeç</button></div>
      </div>
    </ui-drawer>

    <!-- Müşteri -->
    <ui-drawer [open]="!!cur() && !adding()" label="Müşteri" (closed)="sel.set(null)">
      @if (cur(); as t) {
        <header class="dw-head">
          <div class="glass-pills"><span class="glass-pill">{{ t.sla_tier }}</span><span class="glass-pill mono">{{ t.tenant_id }}</span></div>
          <h2>{{ t.company_name }}</h2><p>Değişiklikler hemen kaydedilir.</p>
        </header>
        <div class="dw-b">
          <section class="dw-sec">
            <h4><ui-icon name="users" [size]="15" /> Sorumlu ekipler</h4>
            <div class="picks">@for (x of org.teams(); track x.id) { <button type="button" class="pick" [class.on]="has(t.tenant_id, x.id)" [attr.aria-pressed]="has(t.tenant_id, x.id)" (click)="flipTeam(t.tenant_id, x.id)">{{ x.name }}</button> }</div>
            @if (!teamNames(t.tenant_id).length) { <p class="note amber mt-1">Ekip atanmazsa bu müşterinin kayıtlarını danışmanlar görmez.</p> }
          </section>

          <section class="dw-sec">
            <h4><ui-icon name="server" [size]="15" /> SAP sistemleri</h4>
            <ul class="lines">
              @for (s of systems(t.tenant_id); track s.sid) { <li><b class="mono">{{ s.sid }}</b><span class="tag sm outline">{{ s.env }}</span><span class="grow small muted">{{ s.product }}</span><button class="btn icon ghost sm" type="button" (click)="org.removeSystem(t.tenant_id, s.sid)" [attr.aria-label]="s.sid + ' sistemini çıkar'"><ui-icon name="trash" [size]="14" /></button></li> }
              @empty { <li class="faint small">Henüz sistem yok.</li> }
            </ul>
            <div class="addr">
              <input class="input sm sid" placeholder="SID" maxlength="3" aria-label="SID" [(ngModel)]="s.sid">
              <select class="select sm" aria-label="Ortam" [(ngModel)]="s.env">@for (e of envs; track e) { <option>{{ e }}</option> }</select>
              <select class="select sm" aria-label="Sürüm" [(ngModel)]="s.product"><option>S/4HANA 2023</option><option>S/4HANA 2022</option><option>S/4HANA 2021</option><option>ECC 6.0</option></select>
              <button class="btn sm" type="button" [disabled]="!sidOk(t.tenant_id)" (click)="addSystem(t.tenant_id)"><ui-icon name="plus" [size]="13" /> Sistem ekle</button>
            </div>
          </section>

          <section class="dw-sec">
            <h4><ui-icon name="mail" [size]="15" /> Portal ve bildirim kullanıcıları</h4>
            <ul class="lines">
              @for (u of org.usersOf(t.tenant_id); track u.id) {
                <li class="us">
                  <span class="col grow"><b>{{ u.name }}</b><span class="small muted">{{ u.email }}</span></span>
                  <label class="sw"><span class="toggle"><input type="checkbox" [checked]="u.portal" (change)="setU(u, { portal: !u.portal })"><span></span></span>Portal</label>
                  <label class="sw"><span class="toggle"><input type="checkbox" [checked]="u.mails" (change)="setU(u, { mails: !u.mails })"><span></span></span>E-posta</label>
                  <select class="select sm" [attr.aria-label]="u.name + ' alıcı türü'" [ngModel]="u.type" (ngModelChange)="setU(u, { type: $event })" [disabled]="!u.mails"><option value="TO">Alıcı</option><option value="CC">Bilgi</option></select>
                  <button class="btn icon ghost sm" type="button" (click)="org.removeUser(u.id)" [attr.aria-label]="u.name + ' kullanıcısını sil'"><ui-icon name="trash" [size]="14" /></button>
                </li>
              } @empty { <li class="faint small">Kullanıcı yok. Kritik hata e-postası gönderilemez.</li> }
            </ul>
            <div class="addr">
              <input class="input sm grow" placeholder="Ad soyad" aria-label="Ad soyad" [(ngModel)]="u.name">
              <input class="input sm grow" type="email" placeholder="E-posta" aria-label="E-posta" [(ngModel)]="u.email">
              <button class="btn sm" type="button" [disabled]="!userOk()" (click)="addUser(t.tenant_id)"><ui-icon name="plus" [size]="13" /> Kişi ekle</button>
            </div>
          </section>
          <ul class="dw-links"><li><a [routerLink]="['/backoffice/musteriler', t.tenant_id]"><ui-icon name="settings" [size]="16" /><span class="grow">Teknik ayarlar ve bildirim kanalları</span><ui-icon name="arrowRight" [size]="15" /></a></li></ul>
        </div>
      }
    </ui-drawer>
  `,
  styles: [`
    .tabs { margin-bottom: 14px; } .mr { margin-right: 4px; } .r { text-align: right; }
    .warnb { display: flex; align-items: center; gap: 12px; width: 100%; margin-bottom: 14px; padding: 12px 20px; border: 0; border-radius: var(--pill); background: var(--amber-soft); color: var(--amber-text); font: inherit; font-size: 13.5px; text-align: left; cursor: pointer; }
    .warnb .go { margin-left: auto; font-weight: 600; text-decoration: underline; }
    .grant { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)) auto; gap: 12px; align-items: end; }
    .hint { padding: 0 22px 16px; margin-top: -8px; font-size: 13px; color: var(--amber-text); }
    @media (max-width: 800px) { .grant { grid-template-columns: minmax(0, 1fr); } }
    .lines { list-style: none; margin: 0 0 10px; padding: 0; display: flex; flex-direction: column; gap: 6px; }
    .lines li { display: flex; align-items: center; gap: 10px; padding: 8px 8px 8px 14px; border-radius: 14px; background: var(--surface-2); } .lines b { font-weight: 600; }
    .us { flex-wrap: wrap; } .us .col { min-width: 170px; } .sw { display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px; color: var(--text-2); cursor: pointer; }
    .addr { display: flex; gap: 8px; flex-wrap: wrap; } .sid { width: 78px; text-transform: uppercase; } .addr .grow { min-width: 150px; }
  `],
})
export class CustomersPage {
  data = inject(SentinelDataService);
  org = inject(OrgService);
  private qp = inject(ActivatedRoute).snapshot.queryParamMap;
  envs = ENVS;
  today = isoDay(new Date());

  tab = signal<'list' | 'access'>(this.qp.get('sekme') === 'yetki' ? 'access' : 'list');
  teamF = signal(this.qp.get('ekip') ?? '');
  q = signal('');
  sel = signal<string | null>(this.qp.get('musteri'));
  adding = signal(false);
  n = { name: '', company: '', tier: '7/24 Kritik Destek' };
  s: { sid: string; env: Env; product: string } = { sid: '', env: 'PRD', product: 'S/4HANA 2023' };
  u = { name: '', email: '' };
  g = { consultantId: '', customerId: '', until: '' };

  private teamIds(id: string) { return this.org.customerTeams()[id] ?? []; }
  rows = computed(() => {
    const q = this.q().trim().toLocaleLowerCase('tr'), f = this.teamF();
    return this.org.tenants().filter(t => (!f || (f === '-' ? !this.teamIds(t.tenant_id).length : this.teamIds(t.tenant_id).includes(f)))
      && (!q || `${t.short_name} ${t.company_name} ${this.sids(t.tenant_id)}`.toLocaleLowerCase('tr').includes(q))).sort((a, b) => a.short_name.localeCompare(b.short_name, 'tr'));
  });
  cur = computed(() => this.org.tenants().find(t => t.tenant_id === this.sel()) ?? null);
  teamNames(id: string) { return this.teamIds(id).flatMap(i => this.org.team(i)?.name ?? []); }
  systems(id: string) { return this.org.systems().filter(s => s.tenant_id === id); }
  sids(id: string) { return this.systems(id).map(s => s.sid).join(', '); }
  mailCount(id: string) { return this.org.usersOf(id).filter(u => u.active && u.mails).length; }
  has(id: string, team: string) { return this.teamIds(id).includes(team); }
  flipTeam(id: string, team: string) {
    const l = this.teamIds(id), on = l.includes(team);
    this.org.setCustomerTeams(id, on ? l.filter(x => x !== team) : [...l, team]);
    this.org.log(this.data.me(), `${this.data.tenantById(id)?.short_name}: ${this.org.team(team)?.name} ${on ? 'çıkarıldı' : 'atandı'}.`);
  }

  create() {
    const id = this.org.addCustomer(this.n.name.trim(), this.n.company.trim(), this.n.tier);
    this.org.log(this.data.me(), `${this.n.name.trim()} müşterisi eklendi.`);
    this.data.notify('Şimdi ekip, sistem ve bildirim alıcılarını ekleyin.', 'success', 'Müşteri eklendi');
    this.n = { name: '', company: '', tier: '7/24 Kritik Destek' };
    this.adding.set(false);
    this.sel.set(id);
  }
  sidOk(id: string) { const s = this.s.sid.trim().toUpperCase(); return /^[A-Z][A-Z0-9]{2}$/.test(s) && !this.systems(id).some(x => x.sid === s); }
  addSystem(id: string) {
    this.org.addSystem({ tenant_id: id, sid: this.s.sid.trim().toUpperCase(), env: this.s.env, product: this.s.product, cpu: 22, mem: 38, disk: 31 });
    this.s = { ...this.s, sid: '' };
  }
  setU(u: CustomerUser, p: Partial<CustomerUser>) { this.org.saveUser({ ...u, ...p }); }
  userOk() { return !!this.u.name.trim() && /^\S+@\S+\.\S+$/.test(this.u.email.trim()); }
  addUser(id: string) {
    this.org.saveUser({ id: this.org.nextId('U-N', this.org.users().map(x => x.id)), customerId: id, name: this.u.name.trim(), email: this.u.email.trim(), portal: false, mails: true, type: 'TO', active: true });
    this.u = { name: '', email: '' };
  }

  /* ---- Kişiye özel yetki ---- */
  staff = computed(() => this.org.consultants().filter(c => c.active && c.orgRole !== 'ADMIN'));
  already() { return !!this.g.consultantId && this.org.scopeOf(this.g.consultantId).team.has(this.g.customerId); }
  day(d: string) { return fromIso(d).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }); }
  grant() {
    this.org.addAccess({ consultantId: this.g.consultantId, customerId: this.g.customerId, expiresAt: this.g.until || null });
    const text = `${this.org.consultant(this.g.consultantId)?.name} artık ${this.data.tenantById(this.g.customerId)?.short_name} müşterisini görebilir.`;
    this.org.log(this.data.me(), text);
    this.data.notify(text, 'success', 'Yetki verildi');
    this.g = { consultantId: '', customerId: '', until: '' };
  }
  revoke(id: string) {
    const a = this.org.access().find(x => x.id === id)!;
    this.org.removeAccess(id);
    this.org.log(this.data.me(), `${this.org.consultant(a.consultantId)?.name} için ${this.data.tenantById(a.customerId)?.short_name} özel yetkisi kaldırıldı.`);
  }
}

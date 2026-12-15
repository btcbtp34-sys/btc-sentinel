import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CriticalService } from '../../data/critical.service';
import { OrgService } from '../../data/org.service';
import { OrgConsultant, OrgRole, Team, addDays, fromIso } from '../../data/org-seed';
import { SentinelDataService } from '../../data/sentinel-data.service';
import { DrawerComponent } from '../../shared/drawer.component';
import { IconComponent } from '../../shared/icon.component';
import { initials } from '../../shared/format';

export const ORG_ROLE_LABEL: Record<OrgRole, string> = { ADMIN: 'Backoffice', LIDER: 'Takım lideri', DANISMAN: 'Danışman' };

/** Backoffice > Ekipler: solda ekipler, sağda danışmanlar. Pasife alma, bağlı kayıtlar gösterilip yerine kişi seçilerek yapılır. */
@Component({
  selector: 'app-bo-teams',
  standalone: true,
  imports: [FormsModule, IconComponent, DrawerComponent],
  template: `
    <div class="page two">
      <section class="side">
        <div class="row sh"><h2>Ekipler</h2><span class="grow"></span><button class="btn sm" type="button" (click)="newTeam()"><ui-icon name="plus" [size]="14" /> Ekip</button></div>
        @for (t of org.teams(); track t.id) {
          <div class="tm" [class.on]="teamF() === t.id">
            <button class="tb" type="button" (click)="teamF.set(teamF() === t.id ? '' : t.id)" [attr.aria-pressed]="teamF() === t.id">
              <b>{{ t.name }}</b><span>{{ t.desc }}</span>
              <span class="tags"><span class="tag sm blue">{{ t.memberIds.length }} danışman</span><span class="tag sm blue">{{ org.customersOfTeam(t.id).length }} müşteri</span></span>
              <span class="ldr">Lider: {{ org.consultant(t.leadId)?.name ?? 'Atanmadı' }}</span>
            </button>
            <button class="btn icon ghost sm ed" type="button" (click)="editTeam(t)" [attr.aria-label]="t.name + ' düzenle'"><ui-icon name="edit" [size]="15" /></button>
          </div>
        }
      </section>

      <section class="card">
        <div class="toolbar dt-bar">
          <h2 class="ct">{{ teamF() ? org.team(teamF())?.name : 'Tüm danışmanlar' }}</h2>
          <span class="grow"></span>
          <select class="select sm" aria-label="Durum" [ngModel]="state()" (ngModelChange)="state.set($event)"><option value="on">Aktif</option><option value="off">Pasif</option><option value="">Tümü</option></select>
          <label class="search"><ui-icon name="search" [size]="14" /><input class="input sm" placeholder="Ad, e-posta, telefon…" aria-label="Ara" [ngModel]="q()" (ngModelChange)="q.set($event)"></label>
          <button class="btn sm primary" type="button" (click)="newC()"><ui-icon name="plus" [size]="14" /> Danışman</button>
        </div>
        <div class="tbl-wrap">
          <table class="dt">
            <thead><tr><th>Danışman</th><th>Telefon / e-posta</th><th>Giriş</th><th>Ekip</th><th>Durum</th></tr></thead>
            <tbody>
              @for (c of rows(); track c.id) {
                <tr class="rw" tabindex="0" [class.off]="!c.active" (click)="editC(c)" (keydown.enter)="editC(c)">
                  <td><span class="t1">{{ c.name }}</span><span class="t2">{{ c.role }}</span></td>
                  <td><span class="mono">{{ c.phone || 'Telefon yok' }}</span><span class="t2">{{ c.email }}</span></td>
                  <td>{{ roleLabel[c.orgRole] }}</td>
                  <td>{{ teamText(c) || '—' }}</td>
                  <td><span [class]="'tag sm ' + (c.active ? 'green' : 'gray')">{{ c.active ? 'Aktif' : 'Pasif' }}</span></td>
                </tr>
              } @empty { <tr><td colspan="5" class="empty-s">Bu filtrede danışman yok.</td></tr> }
            </tbody>
          </table>
        </div>
      </section>
    </div>

    <!-- Ekip -->
    <ui-drawer [open]="!!team()" label="Ekip" (closed)="team.set(null)">
      @if (team(); as t) {
        <header class="dw-head"><h2>{{ t.id ? t.name : 'Yeni ekip' }}</h2><p>Ekibe atanan müşterileri ekipteki herkes görür.</p></header>
        <div class="dw-b form">
          <div class="field"><label for="tn">Ekip adı</label><input id="tn" class="input" [(ngModel)]="t.name"></div>
          <div class="field"><label for="td">Açıklama</label><input id="td" class="input" [(ngModel)]="t.desc"></div>
          <div class="field"><label for="tk">Tür</label><select id="tk" class="select" [(ngModel)]="t.kind"><option value="BASIS">Basis ekibi (hafta sonu nöbetine girer)</option><option value="UYGULAMA">Uygulama ekibi</option></select></div>
          <div class="field"><label for="tl">Takım lideri</label><select id="tl" class="select" [(ngModel)]="t.leadId"><option [ngValue]="null">Atanmadı</option>@for (c of active(); track c.id) { <option [ngValue]="c.id">{{ c.name }}</option> }</select></div>
          <div class="field"><span class="lbl">Danışmanlar</span><div class="picks">@for (c of active(); track c.id) { <button type="button" class="pick" [class.on]="t.memberIds.includes(c.id)" [attr.aria-pressed]="t.memberIds.includes(c.id)" (click)="t.memberIds = flip(t.memberIds, c.id)">{{ c.name }}</button> }</div></div>
          <div class="row"><button class="btn primary" type="button" [disabled]="!t.name.trim()" (click)="saveTeam(t)">Ekibi kaydet</button><button class="btn ghost" type="button" (click)="team.set(null)">Vazgeç</button></div>
        </div>
      }
    </ui-drawer>

    <!-- Danışman -->
    <ui-drawer [open]="!!cons()" label="Danışman" (closed)="closeC()">
      @if (cons(); as c) {
        <header class="dw-head">
          <h2>{{ c.id ? c.name : 'Yeni danışman' }}</h2>
          <p>Çağrı listesi ve e-postalar telefon ile adresi her zaman buradan okur.</p>
        </header>
        <div class="dw-b form">
          @if (!leaving()) {
            <div class="kv2">
              <div class="field"><label for="cn">Ad soyad</label><input id="cn" class="input" [(ngModel)]="c.name" [disabled]="!!c.id"></div>
              <div class="field"><label for="cr">Unvan</label><input id="cr" class="input" [(ngModel)]="c.role"></div>
              <div class="field"><label for="ce">E-posta</label><input id="ce" class="input" type="email" [(ngModel)]="c.email"></div>
              <div class="field"><label for="cp">Telefon</label><input id="cp" class="input" type="tel" placeholder="+90 5XX XXX XX XX" [(ngModel)]="c.phone"></div>
              <div class="field"><label for="co">Giriş ekranı</label><select id="co" class="select" [(ngModel)]="c.orgRole"><option value="DANISMAN">Danışman</option><option value="LIDER">Takım lideri</option><option value="ADMIN">Backoffice</option></select></div>
            </div>
            <div class="field"><span class="lbl">Ekipler</span><div class="picks">@for (t of org.teams(); track t.id) { <button type="button" class="pick" [class.on]="inTeams.includes(t.id)" [attr.aria-pressed]="inTeams.includes(t.id)" (click)="inTeams = flip(inTeams, t.id)">{{ t.name }}</button> }</div></div>
            @if (problem(c); as p) { <p class="note amber">{{ p }}</p> }
            <div class="row wrap">
              <button class="btn primary" type="button" [disabled]="!!problem(c)" (click)="saveC(c)">Danışmanı kaydet</button>
              <button class="btn ghost" type="button" (click)="closeC()">Vazgeç</button>
              <span class="grow"></span>
              @if (c.id && c.active && c.id !== data.session()?.consultantId) { <button class="btn out" type="button" (click)="leave(c)">Pasife al</button> }
              @if (c.id && !c.active) { <button class="btn success" type="button" (click)="revive(c)">Yeniden aktif et</button> }
            </div>

            @if (c.id) {
              <section class="dw-sec">
                <h4><ui-icon name="building" [size]="15" /> Gördüğü müşteriler</h4>
                @let s = org.scopeOf(c.id);
                @if (c.orgRole === 'ADMIN') { <p class="small muted">Backoffice bütün müşterileri görür.</p> } @else {
                  <p class="small muted mb-1">Ekip üzerinden ({{ s.team.size }})</p>
                  <div class="names">@for (n of names(s.team); track n) { <span class="tag">{{ n }}</span> } @empty { <span class="faint small">Yok</span> }</div>
                  <p class="small muted mb-1 mt-2">Kişiye özel ({{ s.direct.size }})</p>
                  <div class="names">@for (n of names(s.direct); track n) { <span class="tag violet">{{ n }}</span> } @empty { <span class="faint small">Yok</span> }</div>
                }
              </section>
            }
          } @else {
            <!-- Pasife alma kontrolü -->
            @let l = org.linksOf(c.id);
            @let n = openCount(c);
            <p>{{ c.name }} silinmez; geçmiş kayıtları durur, ama giriş yapamaz, aranmaz ve atanamaz. Üzerindeki işleri kime bırakalım?</p>
            @if (l.leads.length) {
              <div class="lk"><b>Takım liderliği</b><span class="small muted">{{ join(l.leads) }}</span>
                <select class="select" aria-label="Yeni takım lideri" [(ngModel)]="to.lead"><option [ngValue]="null">Lidersiz bırak</option>@for (x of heirs(c); track x.id) { <option [ngValue]="x.id">{{ x.name }}</option> }</select></div>
            }
            @if (l.calls.length) {
              <div class="lk"><b>Çağrı listesi: {{ l.calls.length }} şirket</b><span class="small muted">{{ shortList(l.calls) }}</span>
                <select class="select" aria-label="Çağrı listesinde yerine" [(ngModel)]="to.call"><option [ngValue]="null">Boş bırak (eksik uyarısı çıkar)</option>@for (x of heirs(c); track x.id) { <option [ngValue]="x.id">{{ x.name }}</option> }</select>
                @if (clash(c, to.call); as k) { <p class="small t-amber mt-1">Bu kişi {{ k }} şirkette zaten diğer sırada. O şirketlerde bir sıra boş kalır.</p> }</div>
            }
            @if (l.shifts.length) {
              <div class="lk"><b>Gelecek nöbetler: {{ l.shifts.length }}</b><span class="small muted">{{ shiftList(l.shifts) }}</span>
                <select class="select" aria-label="Nöbetlerde yerine" [(ngModel)]="to.shift"><option [ngValue]="null">Boş bırak (nöbet planında kırmızı görünür)</option>@for (x of heirs(c); track x.id) { <option [ngValue]="x.id">{{ x.name }}</option> }</select></div>
            }
            @if (n) {
              <div class="lk"><b>Açık kayıtlar: {{ n }}</b><span class="small muted">Kritik hata, olay ve alarmlar</span>
                <select class="select" aria-label="Açık kayıtlarda yerine" [(ngModel)]="to.work"><option [ngValue]="null">Havuza düşür (atama beklesin)</option>@for (x of heirs(c); track x.id) { <option [ngValue]="x.id">{{ x.name }}</option> }</select></div>
            }
            @if (!l.leads.length && !l.calls.length && !l.shifts.length && !n) { <p class="note green">Bağlı çağrı listesi, nöbet ya da açık kayıt yok.</p> }
            <div class="row"><button class="btn danger" type="button" (click)="deactivate(c)">Pasife al</button><button class="btn ghost" type="button" (click)="leaving.set(false)">Vazgeç</button></div>
          }
        </div>
      }
    </ui-drawer>
  `,
  styles: [`
    .two { display: grid; grid-template-columns: 300px minmax(0, 1fr); gap: 18px; align-items: start; }
    @media (max-width: 1000px) { .two { grid-template-columns: minmax(0, 1fr); } }
    .side { display: flex; flex-direction: column; gap: 10px; } .sh { padding: 10px 4px 2px; }
    h2 { font-family: var(--display); font-size: 17px; font-weight: 700; } .ct { font-size: 16px; padding-left: 4px; }
    .tm { position: relative; border-radius: 22px; background: var(--surface); border: 2px solid transparent; box-shadow: var(--shadow-p); }
    .tm:hover { border-color: var(--line-2); } .tm.on { border-color: var(--acc); background: var(--acc-soft); }
    .tb { display: flex; flex-direction: column; gap: 3px; width: 100%; padding: 15px 18px; border: 0; background: none; font: inherit; color: inherit; text-align: left; cursor: pointer; font-size: 13px; }
    .tb b { font-size: 15px; font-weight: 600; } .tb > span { color: var(--text-2); } .tags { display: flex; gap: 6px; margin: 7px 0 4px; } .ldr { font-size: 12.5px; }
    .ed { position: absolute; top: 10px; right: 10px; }
    .names { display: flex; flex-wrap: wrap; gap: 6px; }
    .lk { display: flex; flex-direction: column; gap: 4px; padding: 14px 16px; border-radius: 18px; background: var(--surface-2); } .lk b { font-weight: 600; } .lk .select { margin-top: 6px; }
  `],
})
export class TeamsPage {
  data = inject(SentinelDataService);
  org = inject(OrgService);
  private crit = inject(CriticalService);
  ini = initials;
  roleLabel = ORG_ROLE_LABEL;

  teamF = signal('');
  state = signal<'on' | 'off' | ''>('on');
  q = signal('');
  active = computed(() => this.org.consultants().filter(c => c.active && c.orgRole !== 'ADMIN'));
  rows = computed(() => {
    const q = this.q().trim().toLocaleLowerCase('tr'), t = this.org.team(this.teamF());
    return this.org.consultants().filter(c => (!t || t.memberIds.includes(c.id)) && (!this.state() || c.active === (this.state() === 'on')) && (!q || `${c.name} ${c.email} ${c.phone} ${c.role}`.toLocaleLowerCase('tr').includes(q)))
      .sort((a, b) => a.name.localeCompare(b.name, 'tr'));
  });
  teamText(c: OrgConsultant) { return this.org.teamsOf(c.id).map(t => t.name).join(', '); }
  flip(l: string[], id: string) { return l.includes(id) ? l.filter(x => x !== id) : [...l, id]; }
  join(l: Team[]) { return l.map(t => t.name).join(', '); }
  shortList(l: { short_name: string }[]) { return l.slice(0, 4).map(t => t.short_name).join(', ') + (l.length > 4 ? ` ve ${l.length - 4} şirket daha` : ''); }
  shiftList(l: { weekend: string }[]) { return l.map(s => { const a = fromIso(s.weekend); return `${a.getDate()}–${addDays(a, 1).getDate()} ${a.toLocaleDateString('tr-TR', { month: 'long' })}`; }).join(', '); }
  names(ids: Set<string>) { return [...ids].map(i => this.data.tenantById(i)?.short_name ?? i).sort((a, b) => a.localeCompare(b, 'tr')); }

  /* ---- Ekip ---- */
  team = signal<Team | null>(null);
  newTeam() { this.team.set({ id: '', name: '', desc: '', kind: 'BASIS', leadId: null, memberIds: [] }); }
  editTeam(t: Team) { this.team.set({ ...t, memberIds: [...t.memberIds] }); }
  saveTeam(t: Team) {
    this.org.saveTeam({ ...t, id: t.id || this.org.nextId('T-', this.org.teams().map(x => x.id)) });
    this.org.log(this.data.me(), `${t.name} ekibi ${t.id ? 'güncellendi' : 'oluşturuldu'}.`);
    this.data.notify(`${t.name} kaydedildi.`, 'success', 'Ekip kaydedildi');
    this.team.set(null);
  }

  /* ---- Danışman ---- */
  cons = signal<OrgConsultant | null>(null);
  leaving = signal(false);
  inTeams: string[] = [];
  to: { lead: string | null; call: string | null; shift: string | null; work: string | null } = { lead: null, call: null, shift: null, work: null };

  newC() { this.inTeams = this.teamF() ? [this.teamF()] : []; this.cons.set({ id: '', name: '', role: 'Basis Danışmanı', modules: ['BASIS'], active_tickets: 0, capacity: 5, email: '', phone: '', orgRole: 'DANISMAN', active: true }); }
  editC(c: OrgConsultant) { this.inTeams = this.org.teamsOf(c.id).map(t => t.id); this.leaving.set(false); this.cons.set({ ...c }); }
  closeC() { this.cons.set(null); this.leaving.set(false); }
  problem(c: OrgConsultant): string {
    const others = this.org.consultants().filter(x => x.id !== c.id);
    if (!c.name.trim()) return 'Ad soyad girin.';
    if (!c.id && others.some(x => x.name === c.name.trim())) return 'Bu adda bir danışman var.';
    if (!/^\S+@\S+\.\S+$/.test(c.email)) return 'Geçerli bir e-posta girin.';
    if (others.some(x => x.email.toLowerCase() === c.email.trim().toLowerCase())) return 'Bu e-posta başka bir danışmanda kayıtlı.';
    if (!/^\+\d{10,15}$/.test(c.phone.replace(/\s/g, ''))) return 'Telefonu ülke koduyla girin. Örnek: +90 5XX XXX XX XX';
    return '';
  }
  saveC(c: OrgConsultant) {
    const saved = { ...c, name: c.name.trim(), email: c.email.trim(), id: c.id || this.org.nextId('C-', this.org.consultants().map(x => x.id)) };
    this.org.saveConsultant(saved);
    for (const t of this.org.teams()) {
      const want = this.inTeams.includes(t.id), has = t.memberIds.includes(saved.id);
      if (want !== has) this.org.saveTeam({ ...t, leadId: !want && t.leadId === saved.id ? null : t.leadId, memberIds: this.flip(t.memberIds, saved.id) });
    }
    this.org.log(this.data.me(), `${saved.name} ${c.id ? 'güncellendi' : 'danışman olarak eklendi'}.`);
    this.data.notify(`${saved.name} kaydedildi.`, 'success', 'Danışman kaydedildi');
    this.closeC();
  }
  openCount(c: OrgConsultant) { return this.crit.ownedOpen(c.id).length + this.data.openOf(c.name); }
  /** Yerine geçebilecekler: önce aynı ekipten olanlar */
  heirs(c: OrgConsultant) {
    const mine = this.org.teamsOf(c.id).map(t => t.id), near = (x: OrgConsultant) => Number(this.org.teamsOf(x.id).some(t => mine.includes(t.id)));
    const mod = (x: OrgConsultant) => Number(x.modules.some(m => c.modules.includes(m)));
    return this.active().filter(x => x.id !== c.id).sort((a, b) => near(b) - near(a) || mod(b) - mod(a));
  }
  leave(c: OrgConsultant) {
    const all = this.heirs(c), h = all[0]?.id ?? null;
    // Çağrı listesinde aynı kişi iki kez olamaz: önce o şirketlerde henüz yazılı olmayan biri önerilir
    const call = all.find(x => !this.clash(c, x.id))?.id ?? h;
    this.to = { lead: h, call, shift: h, work: h };
    this.leaving.set(true);
  }
  /** Seçilen kişinin zaten diğer sırada olduğu şirket sayısı */
  clash(c: OrgConsultant, id: string | null) { return id ? this.org.linksOf(c.id).calls.filter(t => { const e = this.org.callOf(t.tenant_id); return e.c1 === id || e.c2 === id; }).length : 0; }
  deactivate(c: OrgConsultant) {
    const work = this.org.consultant(this.to.work);
    this.crit.release(c.id, work?.id ?? null);
    this.data.handover(c.name, work?.name ?? null);
    this.org.deactivate(c.id, this.to);
    this.org.log(this.data.me(), `${c.name} pasife alındı.`);
    this.data.notify(`${c.name} pasife alındı, bağlı kayıtlar güncellendi.`, 'success', 'Pasife alındı');
    this.closeC();
  }
  revive(c: OrgConsultant) {
    this.org.saveConsultant({ ...c, active: true });
    this.org.log(this.data.me(), `${c.name} yeniden aktif edildi.`);
    this.data.notify(`${c.name} yeniden aktif.`, 'success', 'Aktif edildi');
    this.closeC();
  }
}

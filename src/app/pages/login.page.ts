import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { customerSession, staffSession } from '../data/demo-accounts';
import { OrgService } from '../data/org.service';
import { OrgRole } from '../data/org-seed';
import { ROLE_INFO, Role, SentinelDataService } from '../data/sentinel-data.service';
import { IconComponent } from '../shared/icon.component';

const GATES: Record<string, Role> = { musteri: 'customer', danisman: 'consultant', 'takim-lideri': 'lead', backoffice: 'backoffice' };
const ORG_ROLE: Partial<Record<Role, OrgRole>> = { consultant: 'DANISMAN', lead: 'LIDER', backoffice: 'ADMIN' };
/** Her girişin sol paneli kendi kullanıcısına seslenir */
const PITCH: Record<Role, { title: string; items: [string, string][] }> = {
  customer: { title: 'SAP sistemlerinizdeki hataları siz fark etmeden görürüz.', items: [['pulse', 'Canlı İzleme'], ['siren', 'Kritik Hatalar'], ['cpu', 'Kaynak Kullanımı'], ['gauge', 'Performans']] },
  consultant: { title: 'Müşterilerinizin kritik hataları tek ekranda.', items: [['siren', 'Kritik Hatalar'], ['pulse', 'Canlı İzleme'], ['bell', 'Sistem Alarmları'], ['inbox', 'Triage Kuyruğu']] },
  lead: { title: 'Ekibinizin işi, yükü ve nöbeti bir arada.', items: [['users', 'Ekibim'], ['calendar', 'Nöbet planı'], ['siren', 'Kritik Hatalar'], ['pulse', 'Canlı İzleme']] },
  backoffice: { title: 'Kim, hangi müşteriye, ne zaman bakıyor? Hepsi buradan yönetilir.', items: [['users', 'Ekipler ve danışmanlar'], ['building', 'Müşteriler ve yetkiler'], ['calendar', 'Nöbet planı'], ['phone', 'Kritik hata kuralları ve çağrı listesi']] },
};

/** /giris: dört giriş arasından seçim. /giris/:kapi: o rolün kendi giriş ekranı. */
@Component({
  selector: 'app-login',
  standalone: true,
  imports: [FormsModule, RouterLink, IconComponent],
  template: `
    <div class="split" [attr.data-role]="role() ?? 'all'">
      <aside class="brand-panel">
        <a class="brand" routerLink="/giris">
          <span class="logo"><ui-icon name="shield" [size]="20" /></span>
          <span><b>BTC Sentinel</b><small>{{ role() ? info[role()!].app : 'SAP Proaktif Destek' }}</small></span>
        </a>
        <div class="pitch">
          <h2>{{ role() ? pitch[role()!].title : 'SAP sistemlerinizdeki hataları siz fark etmeden görürüz.' }}</h2>
          @if (role(); as r) {
            <ul>@for (x of pitch[r].items; track x[1]) { <li><ui-icon [name]="x[0]" [size]="16" /> {{ x[1] }}</li> }</ul>
          }
        </div>
        <footer>© 2026 BTC</footer>
      </aside>

      <main class="form-side">
        <a class="brand compact" routerLink="/giris">
          <span class="logo"><ui-icon name="shield" [size]="18" /></span>
          <span><b>BTC Sentinel</b><small>{{ role() ? info[role()!].app : 'SAP Proaktif Destek' }}</small></span>
        </a>

        @if (role(); as r) {
          <form class="box" (ngSubmit)="submit()">
            <a class="back" routerLink="/giris"><ui-icon name="chevronLeft" [size]="16" /> Diğer girişler</a>
            <h1>{{ info[r].app }}</h1>
            <p class="muted">{{ info[r].desc }}</p>

            <div class="field mt-3">
              <label for="email">E-posta</label>
              <input id="email" class="input" name="email" [value]="session()?.email ?? ''" readonly autocomplete="username">
            </div>
            <div class="field mt-2">
              <label for="pw">Şifre</label>
              <input id="pw" class="input" type="password" name="pw" [(ngModel)]="password" autocomplete="current-password">
            </div>
            @if (!session()) { <p class="err">Bu şirkette portal girişi açık kullanıcı yok. Backoffice, Müşteriler ekranından açılabilir.</p> }
            <button class="btn primary block lg mt-3" type="submit" [disabled]="!session()">Giriş yap</button>
          </form>

          <div class="demo">
            <label for="demo">Demo hesabı</label>
            <select id="demo" class="select" [ngModel]="account()" (ngModelChange)="picked.set($event)">
              @for (o of accounts(); track o.value) { <option [value]="o.value">{{ o.text }}</option> }
            </select>
            @if (r === 'consultant') { <span class="faint">"Nöbette" seçenekleri demo saatini o kişinin hafta sonu nöbetine alır.</span> }
          </div>
        } @else {
          <div class="box wide">
            <h1>Nereye giriş yapıyorsunuz?</h1>
            <div class="gates">
              @for (g of gates; track g.role) {
                <a class="gate" [attr.data-role]="g.role" [routerLink]="info[g.role].login">
                  <span class="gi"><ui-icon [name]="info[g.role].icon" [size]="20" /></span>
                  <b>{{ info[g.role].label }}</b>
                  <span>{{ info[g.role].desc }}</span>
                </a>
              }
            </div>
          </div>
        }
        <footer class="compact">© 2026 BTC</footer>
      </main>
    </div>
  `,
  styles: [`
    /* Her rolün kendi rengi; üst menüdeki seçili sekme de aynı rengi kullanır */
    .split, .gate { --role: #0b1f4b; --role-2: #1f3fa8; --role-soft: var(--c-blue-soft); --role-text: var(--c-blue-text); }
    [data-role=customer] { --role: #07504c !important; --role-2: #0f8a84 !important; --role-soft: var(--c-teal-soft) !important; --role-text: var(--c-teal-text) !important; }
    [data-role=lead] { --role: #33217a !important; --role-2: #6d4fd6 !important; --role-soft: var(--c-violet-soft) !important; --role-text: var(--c-violet-text) !important; }
    [data-role=backoffice] { --role: #1c2433 !important; --role-2: #475467 !important; --role-soft: var(--gray-soft) !important; --role-text: var(--gray-text) !important; }

    .split { min-height: 100vh; display: grid; grid-template-columns: minmax(380px, 5fr) minmax(0, 7fr); background: var(--surface); }
    .brand-panel { background: linear-gradient(160deg, var(--role) 40%, var(--role-2)); color: #fff; padding: 40px 48px; display: flex; flex-direction: column; justify-content: space-between; gap: 40px; }
    .brand { display: flex; align-items: center; gap: 12px; color: inherit; }
    .logo { width: 40px; height: 40px; border-radius: 50%; display: grid; place-items: center; background: #fff; color: var(--role); flex-shrink: 0; }
    .brand b { display: block; font-size: 16px; font-weight: 600; } .brand small { display: block; font-size: 12.5px; color: rgba(255,255,255,.72); }
    .pitch h2 { font-size: 32px; line-height: 1.2; letter-spacing: -.03em; font-weight: 600; max-width: 460px; }
    .pitch ul { list-style: none; margin: 26px 0 0; padding: 0; display: flex; flex-direction: column; gap: 12px; font-size: 15px; color: rgba(255,255,255,.88); }
    .pitch li { display: flex; align-items: center; gap: 12px; }
    .brand-panel footer { font-size: 12.5px; color: rgba(255,255,255,.65); }

    .form-side { display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 48px 24px; gap: 20px; }
    .box { width: min(400px, 100%); }
    .box.wide { width: min(640px, 100%); }
    .box h1 { font-size: 26px; letter-spacing: -.02em; }
    .box p.muted { margin-top: 6px; }
    .box .btn.primary { background: var(--role-2); border-color: var(--role-2); }
    .err { margin-top: 14px; padding: 10px 14px; border-radius: var(--r-md); background: var(--red-soft); color: var(--red-text); font-size: 13px; }
    .gates { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; margin-top: 24px; }
    .gate { display: flex; flex-direction: column; gap: 4px; padding: 20px; border-radius: 24px; background: var(--role-soft); color: var(--text-2); font-size: 13.5px; line-height: 1.5; border: 2px solid transparent; transition: border-color .15s, transform .15s; }
    .gate:hover { border-color: var(--role-2); transform: translateY(-2px); }
    .gate b { font-family: var(--display); font-size: 17px; color: var(--role-text); margin-top: 10px; }
    .gi { width: 42px; height: 42px; border-radius: 50%; display: grid; place-items: center; background: var(--role-2); color: #fff; }

    .demo { width: min(400px, 100%); display: flex; flex-direction: column; gap: 6px; font-size: 13px; color: var(--text-2); }
    .demo label { font-weight: 500; }
    .demo .select { height: 36px; font-size: 13px; }
    .compact { display: none; }
    footer.compact { font-size: 12px; color: var(--text-3); }

    @media (max-width: 900px) {
      .split { grid-template-columns: minmax(0, 1fr); background: var(--bg); }
      .brand-panel { display: none; }
      .compact { display: flex; }
      .brand.compact b { color: var(--text); } .brand.compact small { color: var(--text-2); }
      .brand.compact .logo { background: var(--role); color: #fff; }
      footer.compact { display: block; }
      .box { background: var(--surface); border: 1px solid var(--line); border-radius: var(--r-lg); padding: 28px 24px; }
    }
    @media (max-width: 520px) { .gates { grid-template-columns: minmax(0, 1fr); } }
    @media (prefers-reduced-motion: reduce) { .gate:hover { transform: none; } }
  `],
})
export class LoginPage {
  private data = inject(SentinelDataService);
  private org = inject(OrgService);
  private router = inject(Router);
  info = ROLE_INFO;
  pitch = PITCH;
  gates = (['customer', 'consultant', 'lead', 'backoffice'] as Role[]).map(role => ({ role }));

  private gate = toSignal(inject(ActivatedRoute).paramMap.pipe(map(p => p.get('kapi') ?? '')), { initialValue: '' });
  role = computed<Role | null>(() => GATES[this.gate()] ?? null);
  password = 'demo1234';

  /** Değer: danışman kimliği (|nobet) ya da müşteri kimliği */
  accounts = computed(() => {
    const r = this.role();
    if (!r) return [];
    if (r === 'customer') return [...this.org.tenants()].sort((a, b) => Number(b.short_name === 'Bereket Tekstil') - Number(a.short_name === 'Bereket Tekstil')).map(t => ({ value: t.tenant_id, text: t.short_name }));
    const people = this.org.consultants().filter(c => c.active && c.orgRole === ORG_ROLE[r]).sort((a, b) => Number(b.name === 'Emre Şahin') - Number(a.name === 'Emre Şahin') || Number(b.modules.includes('BASIS')) - Number(a.modules.includes('BASIS')));
    return [
      ...people.map(c => ({ value: c.id, text: `${c.name}, ${c.role}` })),
      ...(r === 'consultant' ? people.filter(c => this.org.nextShift(c.id)).map(c => ({ value: `${c.id}|nobet`, text: `${c.name}, nöbette` })) : []),
    ];
  });
  picked = signal('');
  account = computed(() => this.accounts().find(a => a.value === this.picked())?.value ?? this.accounts()[0]?.value ?? '');
  session = computed(() => {
    const [id, shift] = this.account().split('|');
    return this.role() === 'customer' ? customerSession(this.org, id) : staffSession(this.org, id, !!shift);
  });

  submit() {
    const s = this.session();
    if (!s) return;
    this.data.login(s);
    this.router.navigateByUrl(ROLE_INFO[s.role].home);
  }
}

import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ROLE_INFO, Role, SentinelDataService } from '../data/sentinel-data.service';
import { initials } from '../shared/format';
import { IconComponent } from '../shared/icon.component';

const PERSONA: Record<Role, { name: string; title: string; user: string }> = {
  customer: { name: 'Ahmet Yılmaz', title: 'Anahtar Kullanıcı', user: 'ahmet.yilmaz' },
  ops: { name: 'Deniz Koç', title: 'BTC Operasyon', user: 'deniz.koc' },
  basis: { name: 'Murat Şen', title: 'Basis Yöneticisi', user: 'murat.sen' },
};

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [FormsModule, IconComponent],
  template: `
    <div class="split">
      <aside class="brand-panel">
        <div class="brand">
          <span class="logo"><ui-icon name="shield" [size]="20" /></span>
          <span><b>BTC Sentinel</b><small>SAP Proaktif Destek</small></span>
        </div>
        <div class="pitch">
          <h2>SAP sistemlerinizdeki hataları siz fark etmeden görürüz.</h2>
        </div>
        <footer>© 2026 BTC</footer>
      </aside>

      <main class="form-side">
        <div class="brand compact">
          <span class="logo"><ui-icon name="shield" [size]="18" /></span>
          <span><b>BTC Sentinel</b><small>SAP Proaktif Destek</small></span>
        </div>

        <form class="box" (ngSubmit)="submit()">
          <h1>Oturum açın</h1>

          <div class="field mt-3">
            <label for="email">E-posta</label>
            <input id="email" class="input" name="email" [ngModel]="email()" (ngModelChange)="emailEdit.set($event)" autocomplete="username">
          </div>
          <div class="field mt-2">
            <label for="pw">Şifre</label>
            <input id="pw" class="input" type="password" name="pw" [(ngModel)]="password" autocomplete="current-password">
          </div>

          <div class="row between mt-2">
            <label class="row small muted"><span class="toggle"><input type="checkbox" name="rem" [(ngModel)]="remember"><span></span></span> Beni hatırla</label>
            <a class="small" (click)="data.notify('Şifre sıfırlama bağlantısı e-posta adresinize gönderildi.', 'info', 'Bilgi')">Şifremi unuttum</a>
          </div>

          <button class="btn primary block lg mt-3" type="submit">Giriş yap</button>
        </form>

        <div class="demo">
          <label for="demo">Demo hesabı</label>
          <select id="demo" class="select" [ngModel]="account()" (ngModelChange)="pickAccount($event)">
            @for (g of groups(); track g.role) {
              <optgroup [label]="g.label">
                @for (o of g.items; track o.value) { <option [value]="o.value">{{ o.text }}</option> }
              </optgroup>
            }
          </select>
        </div>

        <footer class="compact">© 2026 BTC</footer>
      </main>
    </div>
  `,
  styles: [`
    .split { min-height: 100vh; display: grid; grid-template-columns: minmax(380px, 5fr) minmax(0, 7fr); background: #fff; }
    .brand-panel { background: var(--navy); color: #fff; padding: 40px 48px; display: flex; flex-direction: column; justify-content: space-between; gap: 40px; }
    .brand { display: flex; align-items: center; gap: 12px; }
    .logo { width: 40px; height: 40px; border-radius: 50%; display: grid; place-items: center; background: #fff; color: var(--navy); flex-shrink: 0; }
    .brand b { display: block; font-size: 16px; font-weight: 600; } .brand small { display: block; font-size: 12.5px; color: rgba(255,255,255,.6); }
    .pitch h2 { font-size: 32px; line-height: 1.15; letter-spacing: -.03em; font-weight: 600; max-width: 440px; }
    .brand-panel footer { font-size: 12.5px; color: rgba(255,255,255,.5); }

    .form-side { display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 48px 24px; gap: 20px; }
    .box { width: min(400px, 100%); }
    .box h1 { font-size: 26px; letter-spacing: -.02em; }
    .between { justify-content: space-between; }
    .demo { width: min(400px, 100%); display: flex; flex-direction: column; gap: 6px; font-size: 13px; color: var(--text-2); }
    .demo label { font-weight: 500; }
    .demo .select { height: 36px; font-size: 13px; }
    a { cursor: pointer; }
    .compact { display: none; }
    footer.compact { font-size: 12px; color: var(--text-3); }

    @media (max-width: 900px) {
      .split { grid-template-columns: minmax(0, 1fr); background: var(--bg); }
      .brand-panel { display: none; }
      .compact { display: flex; }
      .brand.compact b { color: var(--text); } .brand.compact small { color: var(--text-2); }
      .brand.compact .logo { background: var(--navy); color: #fff; }
      footer.compact { display: block; }
      .box { background: #fff; border: 1px solid var(--line); border-radius: var(--r-lg); padding: 28px 24px; }
    }
  `],
})
export class LoginPage {
  data = inject(SentinelDataService);
  private router = inject(Router);

  /** Demo hesabı: "rol|tenantId" */
  account = signal('customer|TNT-1001');
  role = computed(() => this.account().split('|')[0] as Role);
  tenantId = computed(() => this.account().split('|')[1] || undefined);
  emailEdit = signal<string | null>(null);
  password = 'demo1234';
  remember = true;

  groups = computed(() => (Object.keys(ROLE_INFO) as Role[]).map(role => ({
    role, label: ROLE_INFO[role].label,
    items: role === 'ops'
      ? [{ value: 'ops|', text: `${ROLE_INFO.ops.label} · ${PERSONA.ops.name}` }]
      : this.data.tenants().map(t => ({ value: `${role}|${t.tenant_id}`, text: `${ROLE_INFO[role].label} · ${t.short_name}` })),
  })));

  private domain = computed(() => {
    const id = this.tenantId();
    if (!id) return 'btc.com.tr';
    const slug = (this.data.tenantById(id)?.short_name ?? 'musteri').toLocaleLowerCase('tr').split(' ')[0]
      .replace(/ı/g, 'i').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ş/g, 's').replace(/ö/g, 'o').replace(/ç/g, 'c');
    return `${slug}.com.tr`;
  });
  email = computed(() => this.emailEdit() ?? `${PERSONA[this.role()].user}@${this.domain()}`);

  pickAccount(v: string) { this.account.set(v); this.emailEdit.set(null); }

  submit() {
    const r = this.role();
    const p = PERSONA[r];
    const tid = this.tenantId();
    this.data.login({ role: r, name: p.name, title: p.title, initials: initials(p.name), email: this.email(), tenantId: tid });
    const t = tid ? ' · ' + this.data.tenantById(tid)?.short_name : '';
    this.data.notify(`${p.name} olarak giriş yapıldı${t}.`, 'success', 'Hoş geldiniz');
    this.router.navigateByUrl(ROLE_INFO[r].home);
  }
}

import { Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { CriticalService } from './data/critical.service';
import { quickAccounts } from './data/demo-accounts';
import { OrgService } from './data/org.service';
import { fromIso } from './data/org-seed';
import { ROLE_INFO, SentinelDataService, Session } from './data/sentinel-data.service';
import { tenantHealth } from './data/plain';
import { openCriticalRoots } from './data/solman';
import { IconComponent } from './shared/icon.component';

interface NavItem { path: string; label: string; icon: string; exact?: boolean; area?: string; badge?: () => number; }

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, FormsModule, IconComponent],
  template: `
    @if (area() === 'login') {
      <router-outlet />
    } @else {
    <div class="shell" [attr.data-role]="data.session()?.role">
      <header class="top">
        <a class="brand" [routerLink]="homeLink()" (click)="menuOpen.set(false)">
          <span class="logo"><ui-icon name="shield" [size]="18" /></span>
          <span class="brand-t"><b>BTC Sentinel</b><small>{{ appLabel() }}</small></span>
        </a>

        <button class="btn icon ghost mobile-only" (click)="menuOpen.set(!menuOpen())" title="Menü"><ui-icon [name]="menuOpen() ? 'x' : 'menu'" /></button>

        <nav class="tnav" [class.open]="menuOpen()">
          @for (it of nav(); track it.path) {
            <a class="nav" [routerLink]="it.path" routerLinkActive="on" [routerLinkActiveOptions]="{ exact: !!it.exact }" (click)="menuOpen.set(false)">
              <ui-icon [name]="it.icon" [size]="15" /><span>{{ it.label }}</span>
              @if (it.badge && it.badge() > 0) { <span class="nb">{{ it.badge() }}</span> }
            </a>
          }
        </nav>

        <span class="grow"></span>

        @if (area() === 'portal' && !data.tenantLocked()) {
          <label class="chip tenant-pick" title="Müşteri gözüyle bak: hangi müşterinin portalını görmek istiyorsunuz?">
            <span class="xs faint">Müşteri</span>
            <select class="select sm tenant" [ngModel]="data.currentTenantId()" (ngModelChange)="data.currentTenantId.set($event)">
              @for (t of data.tenants(); track t.tenant_id) { <option [value]="t.tenant_id">{{ t.company_name }}</option> }
            </select>
          </label>
        }
        @if (data.session()?.role === 'backoffice' && area() !== 'portal' && area() !== 'backoffice') {
          <a class="btn swap" routerLink="/backoffice"><ui-icon name="chevronLeft" [size]="15" /> <span class="swap-t">Backoffice'e dön</span></a>
        }
        @if (area() === 'portal' && !data.tenantLocked()) {
          <a class="btn swap" routerLink="/merkez/izleme"><ui-icon name="chevronLeft" [size]="15" /> <span class="swap-t">Canlı izlemeye dön</span></a>
        }
        @if (data.scope().onCall) {
          <span class="chip shift" [title]="shiftText()"><ui-icon name="phoneCall" [size]="14" /> Nöbetçi modu <span class="shift-t">· {{ data.tenants().length }} müşteri</span></span>
        }
        <span class="chip live" [title]="liveText()"><span class="sd" [class]="'sd ' + liveTone()"></span><span class="live-t">{{ liveText() }}</span></span>

        <button class="btn theme" type="button" (click)="dark.set(!dark())" [title]="dark() ? 'Açık temaya geç' : 'Koyu temaya geç'" [attr.aria-pressed]="dark()"><ui-icon [name]="dark() ? 'sun' : 'moon'" [size]="16" /><span class="live-t">Tema</span></button>

        <div class="bell-wrap">
          <button class="btn icon ghost" (click)="bellOpen.set(!bellOpen()); meOpen.set(false)" title="Bildirimler"><ui-icon name="bell" [size]="18" /></button>
          @if (bell().length) { <span class="bub">{{ bell().length }}</span> }
          @if (bellOpen()) {
            <div class="pop card">
              <div class="pop-h"><b>Bildirimler</b><span class="small muted">{{ bell().length }} yeni</span></div>
              @for (a of bell(); track a.id) {
                <a class="pop-i" [routerLink]="a.link" [queryParams]="a.q" (click)="bellOpen.set(false)">
                  <span class="sd" [class]="'sd ' + a.tone"></span>
                  <span class="col"><b>{{ a.title }}</b><span class="small muted">{{ a.text }}</span></span>
                </a>
              } @empty { <div class="empty small">Yeni bildirim yok</div> }
            </div>
          }
        </div>

        <div class="me-wrap">
          <button class="me" aria-label="Profil menüsü" (click)="meOpen.set(!meOpen()); bellOpen.set(false)" [title]="persona().name">
            <span class="av sm">{{ persona().initials }}</span>
            <ui-icon name="chevronDown" [size]="15" class="faint" />
          </button>
          @if (meOpen()) {
            <div class="pop card me-pop">
              <div class="me-h">
                <span class="av">{{ persona().initials }}</span>
                <span class="col"><b>{{ persona().name }}</b><span class="xs muted">{{ data.session()?.email }}</span></span>
              </div>
              <div class="me-r"><span class="xs faint">Rol</span><b class="small">{{ roleLabel() }}</b></div>
              @if (data.session()?.tenantId) { <div class="me-r"><span class="xs faint">Şirket</span><b class="small">{{ data.currentTenant().company_name }}</b></div> }
              @if (data.scope().onCall) { <div class="me-r"><span class="xs faint">Nöbet</span><b class="small">{{ shiftText() }}</b></div> }
              <div class="quick">
                <span class="xs faint">Demo: başka profille bak</span>
                @for (p of quick(); track p.label) {
                  <button type="button" [class.on]="p.session.email === data.session()?.email" (click)="enter(p.session)"><ui-icon [name]="p.icon" [size]="15" /><span><b>{{ p.label }}</b><small>{{ p.session.name }} · {{ p.note }}</small></span></button>
                }
              </div>
              <button class="btn block mt-1" (click)="logout()"><ui-icon name="logout" [size]="15" /> Çıkış yap</button>
              <button class="btn ghost sm block mt-1" (click)="resetDemo()"><ui-icon name="reset" [size]="13" /> Demo verisini sıfırla</button>
            </div>
          }
        </div>
      </header>
      @if (menuOpen()) { <div class="scrim mobile-only" (click)="menuOpen.set(false)"></div> }

      <div class="main">
        <main (click)="bellOpen.set(false); meOpen.set(false)"><router-outlet /></main>
      </div>
    </div>
    }

    <div class="toasts">
      @for (t of data.toasts(); track t.id) {
        <div class="toast" [class]="'toast ' + t.type">
          <div><b>{{ t.title }}</b><span>{{ t.text }}</span></div>
        </div>
      }
    </div>
  `,
  styles: [`
    /* Seçili sekme ve logo, girişteki rol rengini taşır */
    .shell { min-height: 100vh; display: flex; flex-direction: column; --role: var(--navy); --role-2: var(--acc-2); }
    .shell[data-role=customer] { --role: #0b6b66; --role-2: #16a39b; }
    .shell[data-role=lead] { --role: #4c35a8; --role-2: #8468e8; }
    .shell[data-role=backoffice] { --role: #344054; --role-2: #667085; }

    /* Üst menü: tek satır, ortada hap şeklinde sekmeler */
    .top { position: sticky; top: 0; z-index: 80; display: flex; align-items: center; gap: 10px; padding: 12px 28px; background: var(--top-bg); backdrop-filter: blur(14px); }
    .brand { display: flex; align-items: center; gap: 10px; color: var(--text); margin-right: 8px; flex: none; }
    .logo { width: 36px; height: 36px; border-radius: 12px; display: grid; place-items: center; background: linear-gradient(135deg, var(--role-2), var(--role)); color: #fff; flex-shrink: 0; }
    .brand-t b { display: block; font-family: var(--display); font-size: 15px; font-weight: 700; letter-spacing: -.01em; line-height: 1.15; }
    .brand-t small { display: block; font-size: 11.5px; color: var(--text-3); }
    .tnav { display: flex; align-items: center; gap: 2px; padding: 4px; background: var(--surface); border: 1px solid var(--line); border-radius: var(--pill); box-shadow: 0 1px 2px rgba(15,23,41,.04); min-width: 0; overflow-x: auto; scrollbar-width: none; }
    .nav { display: inline-flex; align-items: center; gap: 7px; height: 36px; padding: 0 14px; border-radius: var(--pill); color: var(--text-2); font-weight: 500; font-size: 13.5px; white-space: nowrap; transition: background .15s, color .15s; }
    .nav:hover { background: var(--surface-2); color: var(--text); }
    .nav.on { background: var(--role); color: #fff; font-weight: 600; }
    .nav ui-icon { opacity: .75; } .nav.on ui-icon { opacity: 1; }
    .sep { width: 1px; height: 20px; background: var(--line); margin: 0 6px; flex: none; }
    .tnav > .sep:first-child { display: none; }
    .group { display: none; }
    .nb { font-size: 11px; font-weight: 600; min-width: 19px; height: 19px; padding: 0 6px; border-radius: var(--pill); background: var(--red); color: #fff; display: inline-grid; place-items: center; }

    .main { min-width: 0; flex: 1; display: flex; flex-direction: column; }
    main { view-transition-name: page; }
    .sub { display: flex; align-items: center; justify-content: flex-end; gap: 10px; flex-wrap: wrap; padding: 4px 28px 8px; }
    main { padding-top: 14px; }
    .crumb { display: inline-flex; align-items: center; gap: 8px; font-size: 13.5px; white-space: nowrap; }
    .crumb b { font-size: 13.5px; font-weight: 600; color: var(--text); }
    .c-area { color: var(--text-3); }
    .chip { display: inline-flex; align-items: center; gap: 8px; height: 38px; padding: 0 16px; background: var(--surface); border: 1px solid var(--line); border-radius: var(--pill); font-size: 13px; white-space: nowrap; }
    .tenant-pick { padding: 0 4px 0 14px; background: var(--surface); }
    @media (max-width: 1560px) { .tenant-pick .xs { display: none; } .tenant-pick { padding-left: 4px; } .tenant-pick .tenant { max-width: 220px; } }
    .tenant-pick .tenant { height: 30px; border: 0; background-color: var(--surface-2); font-weight: 600; max-width: 290px; }
    .company { font-weight: 600; margin-left: auto; }
    .live { font-weight: 500; color: var(--text-2); }
    .sd { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; display: inline-block; }
    .sd.green { background: var(--green); box-shadow: 0 0 0 3px var(--green-soft); }
    .sd.amber { background: var(--amber); box-shadow: 0 0 0 3px var(--amber-soft); }
    .sd.red { background: var(--red); box-shadow: 0 0 0 3px var(--red-soft); }
    .bell-wrap { position: relative; }
    .bell-wrap > .btn { background: var(--surface); border-color: var(--line); }
    .bub { position: absolute; top: -3px; right: -3px; min-width: 18px; height: 18px; padding: 0 5px; border-radius: var(--pill); background: var(--red); color: #fff; font-size: 10.5px; font-weight: 600; display: grid; place-items: center; border: 2px solid var(--bg); }
    .theme { padding: 0 14px; border-color: var(--line); }
    .pop { max-height: 70vh; overflow-y: auto; position: absolute; right: 0; top: 48px; width: min(380px, calc(100vw - 40px)); z-index: 60; padding: 8px; box-shadow: var(--shadow-lg); }
    .pop-h { display: flex; justify-content: space-between; align-items: center; padding: 8px 10px 10px; }
    .pop-i { display: flex; gap: 12px; align-items: baseline; padding: 10px; border-radius: var(--r-md); color: var(--text); line-height: 1.4; }
    .pop-i:hover { background: var(--surface-2); }
    .me { display: flex; align-items: center; gap: 6px; height: 38px; padding: 0 10px 0 3px; background: var(--surface); border-radius: var(--pill); border: 1px solid var(--line); cursor: pointer; font: inherit; color: inherit; }
    .me:hover { border-color: var(--line-2); }
    .me-wrap { position: relative; }
    .swap { flex: none; padding: 0 14px; }
    .shift { flex: none; background: var(--amber-soft); border-color: transparent; color: var(--amber-text); font-weight: 600; }
    .me-pop { width: 310px; padding: 14px; }
    .quick { display: flex; flex-direction: column; gap: 2px; margin: 8px 0 12px; padding-top: 10px; border-top: 1px solid var(--line); }
    .quick > .xs { padding: 0 2px 4px; }
    .quick button { display: flex; align-items: center; gap: 12px; padding: 7px 10px; border: 0; border-radius: 14px; background: none; font: inherit; color: inherit; text-align: left; cursor: pointer; }
    .quick button:hover { background: var(--surface-2); } .quick button.on { background: var(--acc-soft); }
    .quick b { display: block; font-size: 13.5px; font-weight: 600; } .quick small { display: block; font-size: 12px; color: var(--text-3); }
    .me-h { display: flex; gap: 12px; align-items: center; padding-bottom: 12px; border-bottom: 1px solid var(--line); margin-bottom: 8px; }
    .me-r { display: flex; justify-content: space-between; align-items: center; padding: 6px 2px; gap: 12px; }
    .me-r b { text-align: right; }
    .me .av { width: 30px; height: 30px; background: var(--role); color: #fff; }
    .mobile-only { display: none; }
    @media (max-width: 1560px) { .live-t { display: none; } .live { padding: 0 14px; } .nav > ui-icon { display: none; } .nav { padding: 0 13px; } }
    @media (max-width: 1300px) {
      .mobile-only { display: inline-flex; }
      .tnav { display: none; position: absolute; left: 16px; right: 16px; top: 62px; flex-direction: column; align-items: stretch; border-radius: 24px; padding: 10px; box-shadow: var(--shadow-lg); overflow: visible; }
      .tnav.open { display: flex; }
      .tnav .sep { display: none; }
      .tnav .group.mobile-only { display: block; margin: 10px 12px 4px; font-size: 12px; color: var(--text-3); }
      .nav { height: 42px; }
      .nav .nb { margin-left: auto; }
      .scrim { position: fixed; inset: 0; z-index: 70; background: rgba(15,23,41,.18); }
      .top, .sub { padding-left: 16px; padding-right: 16px; }
    }
    @media (max-width: 1420px) { .shift-t { display: none; } }
    @media (max-width: 640px) { .top .live, .swap-t { display: none; } .shift { font-size: 0; gap: 0; padding: 0 11px; } .top { gap: 6px; } .brand { margin-right: 0; } .swap, .theme { padding: 0 11px; } }
  `],
})
export class AppComponent {
  data = inject(SentinelDataService);
  private org = inject(OrgService);
  private crit = inject(CriticalService);
  private router = inject(Router);
  private url = signal(this.router.url);
  menuOpen = signal(false);
  meOpen = signal(false);
  bellOpen = signal(false);
  dark = signal(localStorage.getItem('btc-sentinel-theme') === 'dark');

  constructor() {
    effect(() => {
      document.documentElement.dataset['theme'] = this.dark() ? 'dark' : 'light';
      localStorage.setItem('btc-sentinel-theme', this.dark() ? 'dark' : 'light');
    });
    this.router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe(e => { this.url.set((e as NavigationEnd).urlAfterRedirects); this.bellOpen.set(false); this.meOpen.set(false); });
  }

  private ops: NavItem[] = [
    { path: '/', label: 'Genel Bakış', icon: 'dashboard', exact: true },
    { path: '/merkez/kritik', label: 'Kritik Hatalar', icon: 'siren', badge: () => this.crit.open().filter(t => !t.ownerId).length },
    { path: '/merkez/izleme', label: 'Canlı İzleme', icon: 'pulse', badge: () => this.data.tenants().filter(t => tenantHealth(t).level === 'crit').length },
    { path: '/merkez/alarmlar', label: 'Sistem Alarmları', icon: 'bell', badge: () => openCriticalRoots(this.data.solman()).length },
    { path: '/merkez/triage', label: 'Triage Kuyruğu', icon: 'inbox', badge: () => this.data.incidents().filter(i => i.status === 'AI_TRIAGED').length },
    { path: '/merkez/ekibim', label: 'Ekibim', icon: 'users', area: 'ekip' },
  ];
  private portal: NavItem[] = [
    { path: '/portal/izleme', label: 'Canlı İzleme', icon: 'pulse' },
    { path: '/portal/kritik', label: 'Kritik Hatalar', icon: 'siren', badge: () => this.crit.open().filter(t => t.customerId === this.data.currentTenant().tenant_id).length },
    { path: '/portal/kaynak', label: 'Kaynak Kullanımı', icon: 'cpu' },
    { path: '/portal/performans', label: 'Performans', icon: 'gauge' },
  ];
  private office: NavItem[] = [
    { path: '/backoffice', label: 'Özet', icon: 'dashboard', exact: true },
    { path: '/backoffice/ekipler', label: 'Ekipler', icon: 'users' },
    { path: '/backoffice/musteriler', label: 'Müşteriler', icon: 'building', badge: () => this.org.unassigned().length },
    { path: '/backoffice/nobet', label: 'Nöbet Planı', icon: 'calendar', badge: () => this.org.gaps().length },
    { path: '/backoffice/kurallar', label: 'Hata Kuralları', icon: 'sliders' },
    { path: '/backoffice/cagri-listesi', label: 'Çağrı Listesi', icon: 'phone', badge: () => this.org.callIssues().length },
    { path: '/backoffice/ayarlar', label: 'Ayarlar', icon: 'settings' },
  ];
  /** Menü, bulunulan alana göre değişir; BTC ekibi portala "Müşteri gözüyle bak" ile geçer */
  nav = computed(() => {
    const a = this.area();
    return a === 'portal' ? this.portal : a === 'backoffice' ? this.office : this.ops.filter(i => !i.area || this.canSee(i.area));
  });

  area = computed(() => {
    const u = this.url();
    if (u.startsWith('/portal')) return 'portal';
    if (u.startsWith('/merkez')) return 'merkez';
    if (u.startsWith('/backoffice')) return 'backoffice';
    if (u.startsWith('/giris')) return 'login';
    return 'home';
  });
  canSee(area: string) { const s = this.data.session(); return !!s && ROLE_INFO[s.role].areas.includes(area); }
  homeLink = computed(() => { const s = this.data.session(); return s ? ROLE_INFO[s.role].home : '/giris'; });
  appLabel = computed(() => { const s = this.data.session(); return s ? ROLE_INFO[s.role].app : ''; });
  roleLabel = computed(() => { const s = this.data.session(); return s ? ROLE_INFO[s.role].label : ''; });
  logout() {
    this.meOpen.set(false);
    const login = this.data.session() ? ROLE_INFO[this.data.session()!.role].login : '/giris';
    this.data.logout();
    this.router.navigateByUrl(login);
  }
  quick = computed(() => quickAccounts(this.org));
  enter(s: Session) {
    this.meOpen.set(false);
    this.data.login(s);
    this.router.navigateByUrl(ROLE_INFO[s.role].home);
  }
  resetDemo() {
    this.org.reset();
    this.crit.reset();
    this.data.notify('Organizasyon verisi ve kritik kayıtlar başlangıç durumuna döndü.', 'info', 'Sıfırlandı');
  }
  shiftText = computed(() => {
    const id = this.data.session()?.consultantId, s = id ? this.org.activeShifts(id)[0] : null;
    if (!s) return '';
    const f = (n: number) => new Date(n).toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    const [a, b] = this.org.span(s.weekend);
    return `${f(a)} – ${f(b)}`;
  });


  persona = computed(() => {
    const s = this.data.session();
    return s ? { name: s.name, role: s.title, initials: s.initials } : { name: '', role: '', initials: '' };
  });

  /** Müşteri yalnızca kendi bağlantı uyarılarını, BTC ekibi ulaşılamayan çağrıları, backoffice ayrıca plan eksiklerini görür */
  bell = computed(() => {
    type B = { id: string; tone: string; title: string; text: string; link: string; q?: Record<string, string> };
    const locked = this.data.tenantLocked(), out: B[] = [];
    if (!locked) for (const t of this.crit.unreached()) out.push({ id: t.id, tone: 'red', title: `${this.crit.customerName(t.customerId)}: danışmana ulaşılamadı`, text: `${t.id} · ${t.summary}`, link: '/merkez/kritik', q: { kayit: t.id } });
    if (this.data.session()?.role === 'backoffice') {
      for (const g of this.org.gaps()) out.push({ id: g.team.id + g.weekend, tone: 'amber', title: `${g.team.name}: ${g.text}`, text: `${fromIso(g.weekend).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })} hafta sonu`, link: '/backoffice/nobet' });
      for (const t of this.org.unassigned()) out.push({ id: 'u' + t.tenant_id, tone: 'amber', title: `${t.short_name}: ekip atanmamış`, text: 'Kayıtlarını hiçbir ekip görmüyor', link: '/backoffice/musteriler', q: { musteri: t.tenant_id } });
      return out;
    }
    for (const a of this.data.alerts().filter(x => !x.acknowledged_by && x.level !== 'info'))
      out.push({ id: a.id, tone: a.level === 'critical' ? 'red' : 'amber', title: a.tenant_name, text: a.message, link: locked ? '/portal/izleme' : '/merkez/izleme', ...(locked ? {} : { q: { musteri: a.tenant_id } }) });
    return out;
  });

  liveTone = computed(() => {
    const levels = this.area() === 'portal' || this.data.tenantLocked() ? [tenantHealth(this.data.currentTenant()).level] : this.data.tenants().map(t => tenantHealth(t).level);
    return levels.includes('crit') ? 'red' : levels.includes('warn') ? 'amber' : 'green';
  });
  liveText = computed(() => {
    if (this.area() === 'portal' || this.data.tenantLocked()) {
      const a = this.data.currentTenant().agent_health;
      if (a.sap_rfc_ping !== 'OK') return 'SAP erişilemiyor';
      return a.sap_latency_ms == null ? 'Agent sinyali yok' : `SAP çalışıyor · ${a.sap_latency_ms} ms`;
    }
    const bad = new Set(this.data.systemRows().filter(r => r.level !== 'ok').map(r => r.tenant_id));
    const ok = this.data.tenants().length - bad.size;
    return `Örnek veri · ${ok}/${this.data.tenants().length} müşteri sorunsuz`;
  });

  toastTone(t: string) { return ({ success: 'green', info: 'blue', warn: 'amber', error: 'red' } as Record<string, string>)[t]; }
}

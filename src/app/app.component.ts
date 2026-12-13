import { Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { ROLE_INFO, SentinelDataService } from './data/sentinel-data.service';
import { tenantHealth } from './data/plain';
import { openCriticalRoots } from './data/solman';
import { IconComponent } from './shared/icon.component';

interface NavItem { path: string; label: string; icon: string; tone?: string; badge?: () => number; }

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, FormsModule, IconComponent],
  template: `
    @if (area() === 'login') {
      <router-outlet />
    } @else {
    <div class="shell">
      <header class="top">
        <a class="brand" routerLink="/" (click)="menuOpen.set(false)">
          <span class="logo"><ui-icon name="shield" [size]="18" /></span>
          <span class="brand-t"><b>BTC Sentinel</b><small>SAP Proaktif Destek</small></span>
        </a>

        <button class="btn icon ghost mobile-only" (click)="menuOpen.set(!menuOpen())" title="Menü"><ui-icon [name]="menuOpen() ? 'x' : 'menu'" /></button>

        <nav class="tnav" [class.open]="menuOpen()">
          @if (canSee('home')) {
            <a class="nav" routerLink="/" routerLinkActive="on" [routerLinkActiveOptions]="{ exact: true }" (click)="menuOpen.set(false)">
              <ui-icon name="dashboard" [size]="15" /><span>Genel Bakış</span>
            </a>
          }
          @for (g of visibleGroups(); track g.title) {
            <span class="sep" [title]="g.title + ': ' + g.hint"></span>
            <span class="group mobile-only">{{ g.title }}</span>
            @for (it of g.items; track it.path) {
              <a class="nav" [routerLink]="it.path" routerLinkActive="on" (click)="menuOpen.set(false)" [title]="g.title">
                <ui-icon [name]="it.icon" [size]="15" /><span>{{ it.label }}</span>
                @if (it.badge && it.badge() > 0) { <span class="nb">{{ it.badge() }}</span> }
              </a>
            }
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
        <span class="chip live" [title]="liveText()"><span class="sd" [class]="'sd ' + liveTone()"></span><span class="live-t">{{ liveText() }}</span></span>

        <button class="btn theme" type="button" (click)="dark.set(!dark())" [title]="dark() ? 'Açık temaya geç' : 'Koyu temaya geç'" [attr.aria-pressed]="dark()"><ui-icon [name]="dark() ? 'sun' : 'moon'" [size]="16" /><span class="live-t">Tema</span></button>

        <div class="bell-wrap">
          <button class="btn icon ghost" (click)="bellOpen.set(!bellOpen()); meOpen.set(false)" title="Bildirimler"><ui-icon name="bell" [size]="18" /></button>
          @if (openAlerts().length) { <span class="bub">{{ openAlerts().length }}</span> }
          @if (bellOpen()) {
            <div class="pop card">
              <div class="pop-h"><b>Bildirimler</b><span class="small muted">{{ openAlerts().length }} yeni</span></div>
              @for (a of openAlerts(); track a.id) {
                <a class="pop-i" [routerLink]="data.tenantLocked() ? '/portal/genel-bakis' : '/merkez/izleme'" (click)="bellOpen.set(false)">
                  <span class="sd" [class]="'sd ' + (a.level === 'critical' ? 'red' : 'amber')"></span>
                  <span class="col"><b>{{ a.tenant_name }}</b><span class="small muted">{{ a.message }}</span></span>
                </a>
              } @empty { <div class="empty small">Yeni bildirim yok</div> }
            </div>
          }
        </div>

        <div class="me-wrap">
          <button class="me" (click)="meOpen.set(!meOpen()); bellOpen.set(false)" [title]="persona().name">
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
              <button class="btn block mt-1" (click)="logout()"><ui-icon name="logout" [size]="15" /> Çıkış yap / rol değiştir</button>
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
    .shell { min-height: 100vh; display: flex; flex-direction: column; }

    /* Üst menü: tek satır, ortada hap şeklinde sekmeler */
    .top { position: sticky; top: 0; z-index: 80; display: flex; align-items: center; gap: 10px; padding: 12px 28px; background: var(--top-bg); backdrop-filter: blur(14px); }
    .brand { display: flex; align-items: center; gap: 10px; color: var(--text); margin-right: 8px; flex: none; }
    .logo { width: 36px; height: 36px; border-radius: 12px; display: grid; place-items: center; background: linear-gradient(135deg, var(--acc-2), var(--acc)); color: #fff; flex-shrink: 0; box-shadow: 0 8px 18px -10px rgba(30,58,138,.9); }
    .brand-t b { display: block; font-family: var(--display); font-size: 15px; font-weight: 700; letter-spacing: -.01em; line-height: 1.15; }
    .brand-t small { display: block; font-size: 11.5px; color: var(--text-3); }
    .tnav { display: flex; align-items: center; gap: 2px; padding: 4px; background: var(--surface); border: 1px solid var(--line); border-radius: var(--pill); box-shadow: 0 1px 2px rgba(15,23,41,.04); min-width: 0; overflow-x: auto; scrollbar-width: none; }
    .nav { display: inline-flex; align-items: center; gap: 7px; height: 36px; padding: 0 14px; border-radius: var(--pill); color: var(--text-2); font-weight: 500; font-size: 13.5px; white-space: nowrap; transition: background .15s, color .15s; }
    .nav:hover { background: var(--surface-2); color: var(--text); }
    .nav.on { background: var(--navy); color: #fff; font-weight: 600; box-shadow: 0 8px 16px -10px rgba(11,31,75,.8); }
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
    .me-pop { width: 290px; padding: 14px; }
    .me-h { display: flex; gap: 12px; align-items: center; padding-bottom: 12px; border-bottom: 1px solid var(--line); margin-bottom: 8px; }
    .me-r { display: flex; justify-content: space-between; align-items: center; padding: 6px 2px; gap: 12px; }
    .me-r b { text-align: right; }
    .me .av { width: 30px; height: 30px; background: var(--navy); color: #fff; }
    .mobile-only { display: none; }
    @media (max-width: 1560px) { .live-t { display: none; } .live { padding: 0 14px; } .brand-t small { display: none; } .nav > ui-icon { display: none; } .nav { padding: 0 13px; } }
    @media (max-width: 1220px) {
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
    @media (max-width: 480px) { .top .live { display: none; } }
  `],
})
export class AppComponent {
  data = inject(SentinelDataService);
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

  groups: { title: string; hint: string; icon: string; color: string; items: NavItem[] }[] = [
    {
      title: 'Müşteri ekranları', hint: 'Müşteri firmanın çalışanları kullanır', icon: 'building', color: 'var(--blue)',
      items: [
        { path: '/portal/genel-bakis', label: 'Genel Bakış', tone: 'blue', icon: 'dashboard' },
      ],
    },
    {
      title: 'BTC ekibi ekranları', hint: 'BTC destek ve danışman ekibi kullanır', icon: 'monitor', color: 'var(--purple)',
      items: [
        { path: '/merkez/izleme', label: 'Canlı İzleme', tone: 'teal', icon: 'pulse', badge: () => this.data.tenants().filter(t => tenantHealth(t).level === 'crit').length },
        { path: '/merkez/alarmlar', label: 'Sistem Alarmları', tone: 'peach', icon: 'siren', badge: () => openCriticalRoots(this.data.solman()).length },
        { path: '/merkez/triage', label: 'Triage Kuyruğu', tone: 'blue', icon: 'inbox', badge: () => this.data.incidents().filter(i => i.status === 'AI_TRIAGED').length },
        { path: '/merkez/yonetim', label: 'Yönetim', tone: 'violet', icon: 'settings' },
      ],
    },
  ];

  area = computed(() => {
    const u = this.url();
    if (u.startsWith('/portal')) return 'portal';
    if (u.startsWith('/merkez')) return 'merkez';
    if (u.startsWith('/giris')) return 'login';
    return 'home';
  });
  pageLabel = computed(() => {
    const u = this.url().split('?')[0];
    for (const g of this.groups) for (const it of g.items) if (u.startsWith(it.path)) return it.label;
    return '';
  });
  areaLabel = computed(() => ({ portal: 'Müşteri Portalı', merkez: 'Operasyon Merkezi', home: 'Genel Bakış', login: '' })[this.area()]);

  private groupArea: Record<string, string> = { 'Müşteri ekranları': 'portal', 'BTC ekibi ekranları': 'merkez' };
  canSee(area: string) { const s = this.data.session(); return !!s && ROLE_INFO[s.role].areas.includes(area); }
  /** Menüde tek "Genel Bakış" var: BTC ekibinde operasyon özeti, müşteride kendi portalı.
   *  BTC ekibi müşteri portalına Canlı İzleme panelindeki "Müşteri gözüyle bak" ile geçer. */
  visibleGroups = computed(() => {
    this.data.session();
    return this.groups.filter(g => this.canSee(this.groupArea[g.title]) && !(this.groupArea[g.title] === 'portal' && this.canSee('home')));
  });
  roleLabel = computed(() => { const s = this.data.session(); return s ? ROLE_INFO[s.role].label : ''; });
  logout() {
    this.meOpen.set(false);
    this.data.logout();
    this.router.navigateByUrl('/giris');
  }


  persona = computed(() => {
    const s = this.data.session();
    return s ? { name: s.name, role: s.title, initials: s.initials } : { name: '', role: '', initials: '' };
  });

  openAlerts = computed(() => this.data.alerts().filter(a => !a.acknowledged_by && a.level !== 'info'
    && (!this.data.tenantLocked() || a.tenant_id === this.data.currentTenantId())));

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

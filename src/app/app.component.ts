import { Component, computed, inject, signal } from '@angular/core';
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
      @if (menuOpen()) { <div class="scrim mobile-only" (click)="menuOpen.set(false)"></div> }
      <aside class="side" [class.open]="menuOpen()">
        <a class="brand" routerLink="/" (click)="menuOpen.set(false)">
          <span class="logo"><ui-icon name="shield" [size]="20" /></span>
          <span class="brand-t"><b>BTC Sentinel</b><small>SAP Proaktif Destek</small></span>
        </a>

        <nav>
          @if (canSee('home')) {
            <a class="nav" routerLink="/" routerLinkActive="on" [routerLinkActiveOptions]="{ exact: true }" (click)="menuOpen.set(false)">
              <span class="ni" data-tone="navy"><ui-icon name="home" [size]="18" /></span><span>Başlangıç</span>
            </a>
          }

          @for (g of visibleGroups(); track g.title) {
            <div class="group" [title]="g.hint">{{ g.title }}</div>
            @for (it of g.items; track it.path) {
              <a class="nav" [routerLink]="it.path" routerLinkActive="on" (click)="menuOpen.set(false)">
                <span class="ni" [attr.data-tone]="it.tone"><ui-icon [name]="it.icon" [size]="18" /></span>
                <span class="grow">{{ it.label }}</span>
                @if (it.badge && it.badge() > 0) { <span class="nb">{{ it.badge() }}</span> }
              </a>
            }
          }
        </nav>

        <div class="foot">Prototip: ekranlar örnek verilerle çalışır.</div>
      </aside>

      <div class="main">
        <header class="top">
          <button class="btn icon ghost mobile-only" (click)="menuOpen.set(true)"><ui-icon name="menu" /></button>

          <div class="crumb">
            <span class="c-area">{{ areaLabel() }}</span>
            @if (pageLabel()) { <ui-icon name="chevronRight" [size]="14" class="faint" /><b>{{ pageLabel() }}</b> }
          </div>

          @if (area() === 'portal' && !data.tenantLocked()) {
            <label class="chip tenant-pick" title="Müşteri gözüyle bak: hangi müşterinin portalını görmek istiyorsunuz?">
              <span class="xs faint">Müşteri</span>
              <select class="select sm tenant" [ngModel]="data.currentTenantId()" (ngModelChange)="data.currentTenantId.set($event)">
                @for (t of data.tenants(); track t.tenant_id) { <option [value]="t.tenant_id">{{ t.company_name }}</option> }
              </select>
            </label>
          } @else if (data.tenantLocked()) {
            <span class="chip company"><ui-icon name="building" [size]="15" /> {{ data.currentTenant().company_name }}</span>
          }

          <span class="grow"></span>

          <span class="chip live"><span class="sd" [class]="'sd ' + liveTone()"></span>{{ liveText() }}</span>

          <div class="bell-wrap">
            <button class="btn icon ghost" (click)="bellOpen.set(!bellOpen())" title="Bildirimler"><ui-icon name="bell" [size]="18" /></button>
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
            <button class="me" (click)="meOpen.set(!meOpen()); bellOpen.set(false)">
              <span class="av sm">{{ persona().initials }}</span>
              <span class="col me-t"><b>{{ persona().name }}</b><small>{{ persona().role }}</small></span>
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
    .shell { display: grid; grid-template-columns: 262px minmax(0, 1fr); min-height: 100vh; }

    /* Kenar çubuğu: sayfadan ayrık, yuvarlak köşeli beyaz kartlar */
    .side { position: sticky; top: 0; height: 100vh; padding: 14px 4px 14px 14px; display: flex; flex-direction: column; gap: 12px; z-index: 90; }
    .side > * { background: #fff; border-radius: var(--r-xl); border: 1px solid var(--line); }
    .brand { display: flex; align-items: center; gap: 12px; padding: 14px 16px; color: var(--text); }
    .logo { width: 40px; height: 40px; border-radius: 50%; display: grid; place-items: center; background: var(--navy); color: #fff; flex-shrink: 0; }
    .brand-t b { display: block; font-size: 15.5px; font-weight: 600; letter-spacing: -.01em; }
    .brand-t small { display: block; font-size: 12px; color: var(--text-3); }
    nav { flex: 1; overflow: auto; padding: 10px; display: flex; flex-direction: column; gap: 2px; }
    .group { margin: 12px 8px 4px; padding-top: 12px; border-top: 1px solid var(--line); font-size: 12px; font-weight: 500; color: var(--text-3); cursor: default; }
    .nav { display: flex; align-items: center; gap: 12px; padding: 5px 12px 5px 5px; border-radius: var(--pill); color: var(--text-2); font-weight: 500; font-size: 14px; transition: background .15s, color .15s; }
    .ni { width: 34px; height: 34px; border-radius: 50%; display: grid; place-items: center; background: var(--gray-soft); color: var(--text-2); transition: background .15s, color .15s; flex-shrink: 0; }
    .nav:hover { background: var(--surface-2); color: var(--text); }
    .nav.on { background: var(--navy); color: #fff; font-weight: 600; }
    .nav.on .ni { background: rgba(255,255,255,.14); color: #fff; }
    .ni[data-tone=blue] { background: var(--c-blue-soft); color: var(--c-blue); }
    .ni[data-tone=teal] { background: var(--c-teal-soft); color: var(--c-teal); }
    .ni[data-tone=violet] { background: var(--c-violet-soft); color: var(--c-violet); }
    .ni[data-tone=peach] { background: var(--c-peach-soft); color: var(--c-peach); }
    .ni[data-tone=navy] { background: var(--navy-soft); color: var(--navy); }
    .nav.on .ni[data-tone] { background: rgba(255,255,255,.16); color: #fff; }
    .nb { font-size: 11.5px; font-weight: 600; min-width: 22px; height: 20px; padding: 0 7px; border-radius: var(--pill); background: var(--red); color: #fff; display: inline-grid; place-items: center; }
    .foot { padding: 12px 16px; font-size: 12px; line-height: 1.45; color: var(--text-3); }

    /* Üst bar */
    .main { min-width: 0; display: flex; flex-direction: column; }
    .top { position: sticky; top: 0; z-index: 50; display: flex; align-items: center; gap: 10px; padding: 14px 32px 14px 14px; background: rgba(238,242,249,.9); backdrop-filter: blur(10px); }
    .crumb { display: inline-flex; align-items: center; gap: 8px; height: 40px; font-size: 14px; white-space: nowrap; }
    .crumb b { font-size: 18px; font-weight: 600; letter-spacing: -.015em; color: var(--text); }
    .c-area { color: var(--text-3); }
    .chip { display: inline-flex; align-items: center; gap: 8px; height: 38px; padding: 0 16px; background: #fff; border: 1px solid var(--line); border-radius: var(--pill); font-size: 13px; white-space: nowrap; }
    .tenant-pick { padding: 0 4px 0 16px; margin-left: 8px; }
    .tenant-pick .tenant { height: 30px; border: 0; background-color: var(--surface-2); font-weight: 600; max-width: 290px; }
    .company { font-weight: 600; margin-left: 8px; }
    .live { font-weight: 500; color: var(--text-2); }
    .sd { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; display: inline-block; }
    .sd.green { background: var(--green); box-shadow: 0 0 0 3px var(--green-soft); }
    .sd.amber { background: var(--amber); box-shadow: 0 0 0 3px var(--amber-soft); }
    .sd.red { background: var(--red); box-shadow: 0 0 0 3px var(--red-soft); }
    .bell-wrap { position: relative; }
    .bell-wrap > .btn { background: #fff; border-color: var(--line); }
    .bub { position: absolute; top: -3px; right: -3px; min-width: 18px; height: 18px; padding: 0 5px; border-radius: var(--pill); background: var(--red); color: #fff; font-size: 10.5px; font-weight: 600; display: grid; place-items: center; border: 2px solid var(--bg); }
    .pop { position: absolute; right: 0; top: 48px; width: min(380px, calc(100vw - 40px)); z-index: 60; padding: 8px; box-shadow: var(--shadow-lg); }
    .pop-h { display: flex; justify-content: space-between; align-items: center; padding: 8px 10px 10px; }
    .pop-i { display: flex; gap: 12px; align-items: baseline; padding: 10px; border-radius: var(--r-md); color: var(--text); line-height: 1.4; }
    .pop-i:hover { background: var(--surface-2); }
    .me { display: flex; align-items: center; gap: 10px; height: 38px; padding: 0 12px 0 3px; background: #fff; border-radius: var(--pill); border: 1px solid var(--line); cursor: pointer; font: inherit; color: inherit; text-align: left; }
    .me:hover { border-color: var(--line-2); }
    .me-wrap { position: relative; }
    .me-pop { width: 290px; padding: 14px; }
    .me-h { display: flex; gap: 12px; align-items: center; padding-bottom: 12px; border-bottom: 1px solid var(--line); margin-bottom: 8px; }
    .me-r { display: flex; justify-content: space-between; align-items: center; padding: 6px 2px; gap: 12px; }
    .me-r b { text-align: right; }
    .me .av { width: 30px; height: 30px; background: var(--navy); color: #fff; }
    .me b { font-size: 13px; font-weight: 600; line-height: 1.2; } .me small { font-size: 11.5px; color: var(--text-3); line-height: 1.2; }
    .me-t { gap: 0; }
    .mobile-only { display: none; }
    @media (max-width: 1100px) {
      .shell { grid-template-columns: minmax(0, 1fr); }
      .side { position: fixed; left: 0; top: 0; width: 284px; transform: translateX(-110%); transition: transform .25s; }
      .side.open { transform: none; }
      .side.open > * { box-shadow: var(--shadow-lg); }
      .mobile-only { display: inline-flex; }
      .top { padding: 12px 20px; }
    }
    @media (max-width: 900px) { .me-t, .c-area, .crumb ui-icon { display: none; } }
    @media (max-width: 760px) { .live { display: none; } .tenant-pick .tenant { max-width: 170px; } .top { padding: 10px 12px; } }
  `],
})
export class AppComponent {
  data = inject(SentinelDataService);
  private router = inject(Router);
  private url = signal(this.router.url);
  menuOpen = signal(false);
  meOpen = signal(false);
  bellOpen = signal(false);

  constructor() {
    this.router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe(e => { this.url.set((e as NavigationEnd).urlAfterRedirects); this.bellOpen.set(false); this.meOpen.set(false); });
  }

  groups: { title: string; hint: string; icon: string; color: string; items: NavItem[] }[] = [
    {
      title: 'Müşteri ekranları', hint: 'Müşteri firmanın çalışanları kullanır', icon: 'building', color: 'var(--blue)',
      items: [
        { path: '/portal/genel-bakis', label: 'Genel Bakış', tone: 'blue', icon: 'dashboard' },
        { path: '/portal/olaylar', label: 'Olaylar', tone: 'peach', icon: 'ticket', badge: () => this.data.tenantIncidents().filter(i => i.status === 'SELF_SERVICE_READY').length },
        { path: '/portal/asistan', label: 'Asistan', tone: 'violet', icon: 'message' },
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
    {
      title: 'Agent (müşteri sunucusu)', hint: 'Müşterinin Basis / IT ekibi kullanır', icon: 'server', color: 'var(--text-2)',
      items: [{ path: '/agent', label: 'Agent Konsolu', tone: 'teal', icon: 'terminal' }],
    },
  ];

  area = computed(() => {
    const u = this.url();
    if (u.startsWith('/portal')) return 'portal';
    if (u.startsWith('/merkez')) return 'merkez';
    if (u.startsWith('/agent')) return 'agent';
    if (u.startsWith('/giris')) return 'login';
    return 'home';
  });
  pageLabel = computed(() => {
    const u = this.url().split('?')[0];
    for (const g of this.groups) for (const it of g.items) if (u.startsWith(it.path)) return it.label;
    return '';
  });
  areaLabel = computed(() => ({ portal: 'Müşteri Portalı', merkez: 'Operasyon Merkezi', agent: 'Agent (localhost:8085)', home: 'Başlangıç', login: '' })[this.area()]);

  private groupArea: Record<string, string> = { 'Müşteri ekranları': 'portal', 'BTC ekibi ekranları': 'merkez', 'Agent (müşteri sunucusu)': 'agent' };
  canSee(area: string) { const s = this.data.session(); return !!s && ROLE_INFO[s.role].areas.includes(area); }
  visibleGroups = computed(() => { this.data.session(); return this.groups.filter(g => this.canSee(this.groupArea[g.title])); });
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
    const ok = this.data.tenants().filter(t => tenantHealth(t).level === 'ok').length;
    return `${ok}/${this.data.tenants().length} müşteri sorunsuz`;
  });

  toastTone(t: string) { return ({ success: 'green', info: 'blue', warn: 'amber', error: 'red' } as Record<string, string>)[t]; }
}

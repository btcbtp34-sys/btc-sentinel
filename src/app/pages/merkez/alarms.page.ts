import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { SentinelDataService } from '../../data/sentinel-data.service';
import { SolmanAlert, groupSolman, solmanInsight, solmanSeverity, solmanTitle } from '../../data/solman';
import { IconComponent } from '../../shared/icon.component';
import { BandComponent } from '../../shared/band.component';

type StF = 'open' | 'ack' | 'all';

/**
 * Sistem alarmları (ortak liste kalıbı): müşterilerin izleme araçlarından (şimdilik SAP Solution Manager)
 * e-postayla gelen teknik alarmlar; tekilleştirilir, kök nedene göre gruplanır. Satır → /merkez/alarmlar/:id
 */
@Component({
  selector: 'app-alarms',
  standalone: true,
  imports: [BandComponent, FormsModule, RouterLink, IconComponent],
  template: `
    <div class="page">
      <ui-band [tone]="bandTone()" live="Canlı · SAP Solution Manager" [title]="leadText()" text="Son 24 saatte gelen {{ mails() }} e-posta {{ allGroups().length }} soruna indirildi.">
        <div band-side class="ftiles" role="group" aria-label="Filtre">
          @for (f of filters; track f.key) {
            <button class="ft" [attr.data-tone]="ftTone[f.key]" [class.on]="st() === f.key" (click)="st.set(f.key)" [attr.aria-pressed]="st() === f.key">
              <span class="fn">{{ cnt(f.key) }}</span><span class="fl"><i></i>{{ f.label }}</span>
            </button>
          }
        </div>
      </ui-band>
      <section class="card">
        <div class="toolbar">
          <label class="search"><ui-icon name="search" [size]="16" /><input class="input" placeholder="Alarm ara…" aria-label="Alarm ara" [ngModel]="q()" (ngModelChange)="q.set($event)"></label>
          <select class="select" aria-label="Müşteri" [ngModel]="tenant()" (ngModelChange)="setTenant($event)">
            <option value="">Tüm müşteriler</option>
            @for (t of data.tenants(); track t.tenant_id) { <option [value]="t.tenant_id">{{ t.short_name }}</option> }
          </select>
        </div>
        <ul class="ilist">
          @for (g of rows(); track g.root.id) {
            @let a = g.root;
            @let sv = sev(a);
            <li>
              <a class="it" [routerLink]="['/merkez/alarmlar', a.id]">
                <span class="lvl"><span [class]="'dot ' + lvlTone[sv]"></span>{{ lvlLabel[sv] }}</span>
                <span class="body">
                  <span class="ttl">{{ title(a) }}</span>
                  <span class="sub">{{ insight(a) }}</span>
                  <span class="meta">
                    <span>{{ short(a) }}</span>
                    @if (g.children.length) { <span>Kök neden · +{{ g.children.length }} bağlı alarm</span> }
                    @if (a.acknowledged_by) { <span>{{ a.acknowledged_by }} üstlendi</span> } @else if (a.incident_id) { <span>Olay açıldı</span> } @else { <span>{{ a.mail_count }} e-posta</span> }
                  </span>
                </span>
                <span class="side">{{ a.last_mail }}</span>
                <ui-icon name="chevronRight" [size]="16" class="faint" />
              </a>
            </li>
          } @empty {
            <li class="empty-s">Bu filtrede alarm yok.</li>
          }
        </ul>
      </section>
    </div>
  `,
  styles: [`
    .toolbar .search { width: 260px; }
    .toolbar .select { min-width: 180px; }
    .ilist .sub { display: -webkit-box; -webkit-line-clamp: 1; -webkit-box-orient: vertical; overflow: hidden; }
    @media (max-width: 760px) { .toolbar .search, .toolbar .select { flex: 1; width: auto; min-width: 0; } }
  `],
})
export class AlarmsPage {
  ftTone: Record<string, string> = {'open': 'red', 'ack': 'green', 'all': 'blue'};
  data = inject(SentinelDataService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  sev = solmanSeverity;
  title = solmanTitle;
  insight = solmanInsight;
  lvlLabel: Record<string, string> = { P1: 'Acil', P2: 'Yüksek', P3: 'Orta', P4: 'Düşük' };
  lvlTone: Record<string, string> = { P1: 'red', P2: 'amber', P3: 'gray', P4: 'gray' };

  filters: { key: StF; label: string }[] = [{ key: 'open', label: 'Açık' }, { key: 'ack', label: 'Üstlenilen' }, { key: 'all', label: 'Tümü' }];
  private qp = this.route.snapshot.queryParamMap;
  st = signal<StF>('open');
  tenant = signal(this.qp.get('musteri') ?? '');
  q = signal('');

  constructor() {
    // Eski ?alarm= bağlantıları detay sayfasına gider
    const id = this.qp.get('alarm');
    if (id) this.router.navigate(['/merkez/alarmlar', id], { replaceUrl: true });
  }

  private shortNames = computed(() => new Map(this.data.tenants().map(t => [t.tenant_id, t.short_name])));
  short = (a: SolmanAlert) => this.shortNames().get(a.tenant_id) ?? a.tenant_name;

  mails = computed(() => this.data.solman().reduce((n, a) => n + a.mail_count, 0));
  allGroups = computed(() => groupSolman(this.data.solman()));
  openRoots = computed(() => this.allGroups().filter(g => !g.root.acknowledged_by).length);
  openP1 = computed(() => this.allGroups().filter(g => !g.root.acknowledged_by && solmanSeverity(g.root) === 'P1').length);
  bandTone = computed(() => this.openP1() ? 'red' : this.openRoots() ? 'amber' : 'green');
  leadText = computed(() => !this.openRoots() ? 'Açık sorun yok.'
    : `${this.openRoots()} açık sorun${this.openP1() ? `, ${this.openP1()} acil` : ''}.`);

  /** Durum dışındaki filtrelere (müşteri, arama) uyan gruplar; sayaçlar bunlardan hesaplanır */
  private base = computed(() => {
    const q = this.q().trim().toLocaleLowerCase('tr');
    const hit = (a: SolmanAlert) => [solmanTitle(a), a.name, a.managed_object, a.tenant_name].some(s => s.toLocaleLowerCase('tr').includes(q));
    return this.allGroups().filter(g => (!this.tenant() || g.root.tenant_id === this.tenant()) && (!q || hit(g.root) || g.children.some(hit)));
  });
  private match = (a: SolmanAlert, f: StF) => (f === 'all' ? true : f === 'ack' ? !!a.acknowledged_by : !a.acknowledged_by);
  rows = computed(() => this.base().filter(g => this.match(g.root, this.st())));
  cnt(f: StF) { return this.base().filter(g => this.match(g.root, f)).length; }

  setTenant(id: string) {
    this.tenant.set(id);
    this.router.navigate([], { queryParams: { musteri: id || null }, replaceUrl: true });
  }
}

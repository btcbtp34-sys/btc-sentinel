import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Incident } from '../../data/models';
import { plainTitle } from '../../data/plain';
import { SentinelDataService } from '../../data/sentinel-data.service';
import { fmtMin, statusInfo } from '../../shared/format';
import { IconComponent } from '../../shared/icon.component';
import { BandComponent } from '../../shared/band.component';

type F = 'new' | 'active' | 'done' | 'all';

/** Triage kuyruğu (ortak liste kalıbı): özet satırı + tam genişlik liste. Satır → /merkez/triage/:id */
@Component({
  selector: 'app-triage',
  standalone: true,
  imports: [BandComponent, FormsModule, RouterLink, IconComponent],
  template: `
    <div class="page">
      <ui-band [tone]="cnt('new') ? 'amber' : 'green'" live="Yapay zekâ ön analizi açık" title="{{ cnt('new') }} olay atama bekliyor" text="{{ cnt('active') }} olay üzerinde çalışılıyor. Olaya tıklayınca analiz ve önerilen danışman açılır.">
        <div band-side class="ftiles" role="group" aria-label="Filtre">
          @for (f of filters; track f.key) {
            <button class="ft" [attr.data-tone]="ftTone[f.key]" [class.on]="filter() === f.key" (click)="filter.set(f.key)" [attr.aria-pressed]="filter() === f.key">
              <span class="fn">{{ cnt(f.key) }}</span><span class="fl"><i></i>{{ f.label }}</span>
            </button>
          }
        </div>
      </ui-band>
      <section class="card">
        <div class="toolbar">
          <label class="search"><ui-icon name="search" [size]="16" /><input class="input" placeholder="Olay ara…" aria-label="Olay ara" [ngModel]="q()" (ngModelChange)="q.set($event)"></label>
          <select class="select" aria-label="Müşteri" [ngModel]="tenant()" (ngModelChange)="tenant.set($event)">
            <option value="">Tüm müşteriler</option>
            @for (t of data.tenants(); track t.tenant_id) { <option [value]="t.tenant_id">{{ t.short_name }}</option> }
          </select>
        </div>
        <ul class="ilist">
          @for (i of rows(); track i.incident_id) {
            <li>
              <a class="it" [routerLink]="['/merkez/triage', i.incident_id]">
                <span class="lvl"><span [class]="'dot ' + lvlTone[i.severity]"></span>{{ lvlLabel[i.severity] }}</span>
                <span class="body">
                  <span class="ttl">{{ title(i) }}</span>
                  <span class="sub">{{ i.friendly_description }}</span>
                  <span class="meta"><span>{{ short(i) }}</span><span>{{ st(i) }}</span><span>{{ i.status === 'AI_TRIAGED' ? 'Atanmadı' : i.assigned_consultant.name }}</span></span>
                </span>
                <span class="side">{{ done(i) ? 'Çözüldü' : fmt(i.sla_remaining_minutes) + ' kaldı' }}</span>
                <ui-icon name="chevronRight" [size]="16" class="faint" />
              </a>
            </li>
          } @empty {
            <li class="empty-s">Bu filtrede olay yok.</li>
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
export class TriagePage {
  ftTone: Record<string, string> = {'new': 'peach', 'active': 'blue', 'done': 'green', 'all': 'violet'};
  data = inject(SentinelDataService);
  private route = inject(ActivatedRoute);

  title = plainTitle;
  fmt = fmtMin;
  st = (i: Incident) => statusInfo(i.status).label;
  lvlLabel: Record<string, string> = { P1: 'Acil', P2: 'Yüksek', P3: 'Orta', P4: 'Düşük' };
  lvlTone: Record<string, string> = { P1: 'red', P2: 'amber', P3: 'gray', P4: 'gray' };

  filters: { key: F; label: string }[] = [
    { key: 'new', label: 'Yeni' }, { key: 'active', label: 'Süren' }, { key: 'done', label: 'Çözülen' }, { key: 'all', label: 'Tümü' },
  ];
  private qp = this.route.snapshot.queryParamMap;
  filter = signal<F>(this.qp.get('musteri') ? 'all' : 'new');
  tenant = signal(this.qp.get('musteri') ?? '');
  q = signal('');

  constructor() {
    // Eski ?olay= bağlantıları detay sayfasına gider
    const id = this.qp.get('olay');
    if (id) inject(Router).navigate(['/merkez/triage', id], { replaceUrl: true });
  }

  private shortNames = computed(() => new Map(this.data.tenants().map(t => [t.tenant_id, t.short_name])));
  short = (i: Incident) => this.shortNames().get(i.tenant_id) ?? i.tenant_name;
  done = (i: Incident) => i.status === 'RESOLVED' || i.status === 'CLOSED';

  private match(i: Incident, f: F) {
    if (f === 'new') return i.status === 'AI_TRIAGED';
    if (f === 'active') return i.status !== 'AI_TRIAGED' && !this.done(i);
    if (f === 'done') return this.done(i);
    return true;
  }
  cnt(f: F) { return this.data.incidents().filter(i => !this.tenant() || i.tenant_id === this.tenant()).filter(i => this.match(i, f)).length; }
  rows = computed(() => {
    const q = this.q().trim().toLocaleLowerCase('tr');
    return this.data.incidents()
      .filter(i => !this.tenant() || i.tenant_id === this.tenant())
      .filter(i => this.match(i, this.filter()))
      .filter(i => !q || `${plainTitle(i)} ${i.tenant_name}`.toLocaleLowerCase('tr').includes(q))
      .sort((a, b) => b.priority_score - a.priority_score);
  });
}

import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Incident } from '../../data/models';
import { CUSTOMER_STATE_LABEL, CustomerState, customerState, plainTitle } from '../../data/plain';
import { SentinelDataService } from '../../data/sentinel-data.service';
import { fmtMin } from '../../shared/format';
import { IconComponent } from '../../shared/icon.component';
import { BandComponent } from '../../shared/band.component';

@Component({
  selector: 'app-incidents',
  standalone: true,
  imports: [BandComponent, FormsModule, RouterLink, IconComponent],
  template: `
    <div class="page">
      <ui-band [tone]="count('you') ? 'amber' : 'green'" live="Canlı · BTC 7/24 izliyor" [title]="leadTitle()" text="{{ count('btc') }} olayla BTC ilgileniyor. Kartlara tıklayarak listeyi süzün; satıra tıklayınca olayın detayı açılır.">
        <div band-side class="ftiles" role="group" aria-label="Filtre">
          @for (f of filters; track f.key) {
            <button class="ft" [attr.data-tone]="ftTone[f.key]" [class.on]="state() === f.key" (click)="state.set(f.key)" [attr.aria-pressed]="state() === f.key">
              <span class="fn">{{ cnt(f.key) }}</span><span class="fl"><i></i>{{ f.label }}</span>
            </button>
          }
        </div>
      </ui-band>
      <section class="card">
        <div class="toolbar">
          <label class="search"><ui-icon name="search" [size]="16" /><input class="input" placeholder="Olay ara…" aria-label="Olay ara" [ngModel]="q()" (ngModelChange)="q.set($event)"></label>
        </div>

        <ul class="ilist">
          @for (i of rows(); track i.incident_id) {
            <li>
              <a class="it" [routerLink]="['/portal/olaylar', i.incident_id]">
                <span class="lvl"><span [class]="'dot ' + lvlTone(i)"></span>{{ lvlLabel[i.severity] }}</span>
                <span class="body">
                  <span class="ttl">{{ title(i) }}</span>
                  <span class="sub">{{ stLabel(i) }} · {{ i.assigned_consultant.name }}</span>
                </span>
                <span class="side">{{ customerState(i) === 'done' ? 'Çözüldü' : fmt(i.sla_remaining_minutes) }}</span>
              </a>
            </li>
          } @empty {
            <li class="empty-s">Bu filtreye uyan olay yok. <button class="btn sm" (click)="clear()">Filtreleri temizle</button></li>
          }
        </ul>
      </section>
    </div>
  `,
  styles: [`
    .lvl { min-width: 64px; }
  `],
})
export class IncidentsPage {
  ftTone: Record<string, string> = {'all': 'blue', 'you': 'peach', 'btc': 'violet', 'done': 'green'};
  data = inject(SentinelDataService);

  title = plainTitle;
  fmt = fmtMin;
  customerState = customerState;
  lvlLabel: Record<string, string> = { P1: 'Acil', P2: 'Yüksek', P3: 'Orta', P4: 'Düşük' };

  filters: { key: 'all' | CustomerState; label: string }[] = [
    { key: 'all', label: 'Tümü' },
    { key: 'you', label: 'Sizin adımınız' },
    { key: 'btc', label: 'BTC ilgileniyor' },
    { key: 'done', label: 'Çözüldü' },
  ];

  cnt(k: 'all' | CustomerState) { return this.data.tenantIncidents().filter(i => k === 'all' || customerState(i) === k).length; }

  state = signal<'all' | CustomerState>('all');
  q = signal('');

  constructor() {
    const p = inject(ActivatedRoute).snapshot.queryParamMap;
    // Eski ?id= bağlantıları yeni detay sayfasına yönlendirilir
    const id = p.get('id');
    if (id) { inject(Router).navigate(['/portal/olaylar', id], { replaceUrl: true }); return; }
    const d = p.get('durum') as CustomerState | null;
    if (d) this.state.set(d);
  }

  rows = computed(() => {
    const q = this.q().toLocaleLowerCase('tr');
    const order: Record<CustomerState, number> = { you: 0, btc: 1, done: 2 };
    return this.data.tenantIncidents()
      .filter(i => this.state() === 'all' || customerState(i) === this.state())
      .filter(i => !q || `${plainTitle(i)} ${i.incident_id} ${i.tcode} ${i.short_title}`.toLocaleLowerCase('tr').includes(q))
      .sort((a, b) => order[customerState(a)] - order[customerState(b)] || a.severity.localeCompare(b.severity));
  });

  lvlTone(i: Incident) { return customerState(i) === 'done' ? 'gray' : ({ P1: 'red', P2: 'amber', P3: 'gray', P4: 'gray' } as Record<string, string>)[i.severity]; }
  clear() { this.state.set('all'); this.q.set(''); }
  leadTitle = computed(() => { const n = this.count('you'); return n ? `${n} olayda sizin adımınız bekleniyor.` : 'Sizden beklenen bir adım yok.'; });
  count(k: CustomerState) { return this.data.tenantIncidents().filter(i => customerState(i) === k).length; }
  stLabel(i: Incident) { return CUSTOMER_STATE_LABEL[customerState(i)]; }
}

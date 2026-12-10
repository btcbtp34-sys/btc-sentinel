import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { map } from 'rxjs';
import { SentinelDataService } from '../../data/sentinel-data.service';
import { IncidentDetailComponent } from '../../shared/incident-detail.component';

/** Müşteri portalı: tek olay detayı (portal/olaylar/:id). */
@Component({
  selector: 'app-portal-incident',
  standalone: true,
  imports: [IncidentDetailComponent],
  template: `
    <div class="page">
      @if (incident(); as i) {
        <app-incident-detail [incident]="i" mode="musteri" back="/portal/olaylar" backLabel="Olaylar" />
      } @else {
        <section class="card empty-s">Olay bulunamadı.</section>
      }
    </div>
  `,
})
export class IncidentPage {
  private data = inject(SentinelDataService);
  private id = toSignal(inject(ActivatedRoute).paramMap.pipe(map(p => p.get('id'))));
  incident = computed(() => this.data.tenantIncidents().find(i => i.incident_id === this.id()) ?? null);
}

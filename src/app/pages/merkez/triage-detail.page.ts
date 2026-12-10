import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { map } from 'rxjs';
import { SentinelDataService } from '../../data/sentinel-data.service';
import { IncidentDetailComponent } from '../../shared/incident-detail.component';

/** Triage: tek olay detayı (merkez/triage/:id). */
@Component({
  selector: 'app-triage-detail',
  standalone: true,
  imports: [IncidentDetailComponent],
  template: `
    <div class="page">
      @if (incident(); as i) {
        <app-incident-detail [incident]="i" mode="ekip" back="/merkez/triage" backLabel="Triage kuyruğu" />
      } @else {
        <section class="card empty-s">Olay bulunamadı.</section>
      }
    </div>
  `,
})
export class TriageDetailPage {
  private data = inject(SentinelDataService);
  private id = toSignal(inject(ActivatedRoute).paramMap.pipe(map(p => p.get('id'))));
  incident = computed(() => this.data.incidents().find(i => i.incident_id === this.id()) ?? null);
}

import { Component, computed, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { OrgService } from '../../data/org.service';
import { addDays, fromIso } from '../../data/org-seed';
import { IconComponent } from '../../shared/icon.component';
import { RosterComponent } from '../../shared/roster.component';

/** Backoffice > Nöbet planı: bütün Basis ekiplerinin aylık hafta sonu nöbeti */
@Component({
  selector: 'app-bo-roster',
  standalone: true,
  imports: [FormsModule, IconComponent, RosterComponent],
  template: `
    <div class="page">
      @for (g of org.gaps(); track g.team.id + g.weekend) {
        <p class="gap"><ui-icon name="alert" [size]="16" /> <span><b>{{ g.team.name }}</b>, {{ label(g.weekend) }} hafta sonu: {{ g.text }}.</span></p>
      }
      <section class="card">
        <ui-roster [teams]="teams()">
          <span class="win">Nöbet cuma
            <input class="input sm" type="time" aria-label="Cuma başlangıç saati" [ngModel]="org.window().start" (ngModelChange)="org.setWindow({ start: $event, end: org.window().end })">
            başlar, pazartesi
            <input class="input sm" type="time" aria-label="Pazartesi bitiş saati" [ngModel]="org.window().end" (ngModelChange)="org.setWindow({ start: org.window().start, end: $event })">
            biter.
          </span>
        </ui-roster>
      </section>
      <p class="foot">Hücreye basıp o hafta sonu hangi müşteriye kimin bakacağını seçin. Nöbetçi, nöbeti boyunca yalnızca kendisine verilen müşterileri görür. Üstlendiği kayıt, nöbet bitse de kapanana kadar üzerinde kalır. Telefonla arama nöbete göre değişmez; her zaman şirketin çağrı listesi kullanılır.</p>
    </div>
  `,
  styles: [`
    .gap { display: flex; align-items: center; gap: 10px; margin-bottom: 8px; padding: 10px 18px; border-radius: var(--pill); background: var(--red-soft); color: var(--red-text); font-size: 13.5px; } .gap + .card { margin-top: 14px; }
    .win { display: inline-flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 13.5px; color: var(--text-2); } .win .input { width: 104px; font-weight: 600; color: var(--text); }
    .foot { margin: 14px 6px 0; max-width: 760px; font-size: 13.5px; line-height: 1.6; color: var(--text-2); }
  `],
})
export class RosterPage {
  org = inject(OrgService);
  teams = computed(() => this.org.teams().filter(t => t.kind === 'BASIS'));
  label(w: string) { const a = fromIso(w), b = addDays(a, 1), m = (d: Date) => d.toLocaleDateString('tr-TR', { month: 'long' }); return a.getMonth() === b.getMonth() ? `${a.getDate()}–${b.getDate()} ${m(a)}` : `${a.getDate()} ${m(a)} – ${b.getDate()} ${m(b)}`; }
}

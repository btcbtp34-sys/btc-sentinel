import { Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { OrgService } from '../data/org.service';
import { Team, addDays, fromIso, isoDay } from '../data/org-seed';
import { SentinelDataService } from '../data/sentinel-data.service';
import { DrawerComponent } from './drawer.component';
import { IconComponent } from './icon.component';

/**
 * Aylık hafta sonu nöbeti: satırda ekip, sütunda hafta sonu. Hücreye basınca müşteriler nöbetçilere paylaştırılır;
 * her değişiklik işlem kaydına yazılır. Backoffice bütün ekipleri, takım lideri kendi ekibini görür.
 */
@Component({
  selector: 'ui-roster',
  standalone: true,
  imports: [FormsModule, IconComponent, DrawerComponent],
  template: `
    <div class="rbar">
      <button class="btn icon sm" type="button" (click)="step(-1)" aria-label="Önceki ay"><ui-icon name="chevronLeft" [size]="16" /></button>
      <b class="mon">{{ monthLabel() }}</b>
      <button class="btn icon sm" type="button" (click)="step(1)" aria-label="Sonraki ay"><ui-icon name="chevronRight" [size]="16" /></button>
      <span class="grow"></span>
      <ng-content />
    </div>
    <div class="tbl-wrap">
      <table>
        <thead><tr><th>Ekip</th>@for (w of weekends(); track w) { <th [class.now]="w === current()"><b>{{ label(w) }}</b><small>{{ w === current() ? (live(w) ? 'Nöbet sürüyor' : 'Bu hafta sonu') : past(w) ? 'Geçti' : '' }}</small></th> }</tr></thead>
        <tbody>
          @for (t of teams(); track t.id) {
            <tr>
              <td><b>{{ t.name }}</b><small>{{ t.desc }}</small></td>
              @for (w of weekends(); track w) {
                @let left = past(w) ? [] : org.uncovered(t.id, w);
                <td [class.now]="w === current()">
                  <button type="button" class="cell" [disabled]="past(w)" (click)="open.set({ teamId: t.id, weekend: w })" [attr.aria-label]="t.name + ', ' + label(w) + ' nöbetini düzenle'">
                    @for (s of org.shiftsAt(t.id, w); track s.consultantId) { <span class="p"><b>{{ name(s.consultantId) }}</b><small>{{ s.customerIds.length }} müşteri</small></span> }
                    @if (left.length) { <span class="p gap"><b>Nöbetçi yok</b><small>{{ left.length }} müşteri</small></span> }
                    @else if (!org.shiftsAt(t.id, w).length) { <span class="p"><small>{{ past(w) ? 'Kayıt yok' : 'Müşteri yok' }}</small></span> }
                  </button>
                </td>
              }
            </tr>
          }
        </tbody>
      </table>
    </div>

    <ui-drawer [open]="!!cur()" label="Nöbet" (closed)="open.set(null)">
      @if (cur(); as c) {
        <header class="dw-head"><h2>{{ c.team.name }}, {{ label(c.weekend) }}</h2><p>Nöbetçi, nöbeti boyunca yalnızca burada kendisine verilen müşterileri görür.</p></header>
        <div class="dw-b">
          <section class="dw-sec">
            <h4><ui-icon name="users" [size]="15" /> Hepsini tek kişiye ver</h4>
            <div class="picks">@for (p of people(c.team); track p.id) { <button type="button" class="pick" (click)="give(c.team, c.weekend, allOf(c.team), p.id)">{{ p.name }}</button> }</div>
          </section>
          <section class="dw-sec">
            <h4><ui-icon name="building" [size]="15" /> Müşteri müşteri paylaştır</h4>
            <ul class="du">
              @for (t of org.customersOfTeam(c.team.id); track t.tenant_id) {
                @let d = org.dutyOf(c.team.id, c.weekend, t.tenant_id);
                <li [class.gap]="!d"><b>{{ t.short_name }}</b>
                  <select class="select sm" [ngModel]="d?.id ?? ''" (ngModelChange)="give(c.team, c.weekend, [t.tenant_id], $event)" [attr.aria-label]="t.short_name + ' nöbetçisi'"><option value="">Nöbetçi yok</option>@for (p of people(c.team); track p.id) { <option [value]="p.id">{{ p.name }}</option> }</select></li>
              } @empty { <li class="faint small">Bu ekibe atanmış müşteri yok.</li> }
            </ul>
          </section>
        </div>
      }
    </ui-drawer>
  `,
  styles: [`
    :host { display: block; }
    .rbar { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding: 16px 20px 12px; }
    .mon { font-family: var(--display); font-size: 17px; min-width: 130px; text-align: center; }
    table { width: 100%; border-collapse: separate; border-spacing: 0; }
    th { text-align: left; padding: 10px 8px; font-size: 13px; font-weight: 500; white-space: nowrap; background: var(--tint); border-block: 1px solid var(--line); vertical-align: top; }
    th b { display: block; font-weight: 600; } small { display: block; font-size: 12px; font-weight: 400; color: var(--text-3); min-height: 17px; }
    td { padding: 10px 8px; border-bottom: 1px solid var(--line); font-size: 13.5px; } tr:last-child td { border-bottom: 0; }
    td:first-child, th:first-child { padding-left: 20px; min-width: 190px; } td > b { font-weight: 600; }
    th.now { background: var(--acc-soft); } td.now { background: var(--acc-soft); }
    td { vertical-align: top; }
    .cell { display: flex; flex-direction: column; gap: 4px; width: 100%; min-width: 150px; padding: 4px; border: 1px solid var(--line-2); border-radius: 18px; background: var(--surface); font: inherit; font-size: 13.5px; color: inherit; text-align: left; cursor: pointer; }
    .cell:hover { border-color: var(--acc-2); } .cell:disabled { border-color: transparent; background: none; color: var(--text-3); cursor: default; }
    .p { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 5px 10px; border-radius: 14px; background: var(--surface-2); white-space: nowrap; } .p b { font-weight: 500; } .p small { min-height: 0; }
    .cell:disabled .p { background: none; } .p.gap { background: var(--red-soft); color: var(--red-text); } .p.gap small { color: inherit; }
    .du { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; } .du li { display: flex; align-items: center; gap: 12px; padding: 8px 8px 8px 16px; border-radius: 18px; background: var(--surface-2); } .du li.gap { background: var(--red-soft); }
    .du b { flex: 1; font-weight: 600; } .du .select { width: 200px; }
  `],
})
export class RosterComponent {
  org = inject(OrgService);
  private data = inject(SentinelDataService);
  teams = input.required<Team[]>();

  month = signal(isoDay(new Date()).slice(0, 7));
  weekends = computed(() => this.org.weekends(this.month()));
  monthLabel = computed(() => fromIso(this.month() + '-01').toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' }));
  /** Nöbeti süren ya da sıradaki hafta sonu */
  current = computed(() => { const now = this.org.realNow(); const d = new Date(now); for (let i = -2; i < 7; i++) { const x = isoDay(addDays(d, i)); if (fromIso(x).getDay() === 6 && this.org.span(x)[1] >= now) return x; } return ''; });
  step(n: number) { const d = fromIso(this.month() + '-01'); this.month.set(isoDay(new Date(d.getFullYear(), d.getMonth() + n, 1)).slice(0, 7)); }

  label(w: string) { const a = fromIso(w), b = addDays(a, 1); return a.getMonth() === b.getMonth() ? `${a.getDate()}–${b.getDate()} ${a.toLocaleDateString('tr-TR', { month: 'short' })}` : `${a.getDate()} ${a.toLocaleDateString('tr-TR', { month: 'short' })} – ${b.getDate()} ${b.toLocaleDateString('tr-TR', { month: 'short' })}`; }
  past(w: string) { return this.org.isPast(w); }
  live(w: string) { return this.org.span(w)[0] <= this.org.realNow(); }
  name(id: string | null) { return this.org.consultant(id)?.name ?? ''; }
  people(t: Team) { return this.org.consultants().filter(c => c.active && t.memberIds.includes(c.id)); }

  open = signal<{ teamId: string; weekend: string } | null>(null);
  cur = computed(() => { const o = this.open(), team = o && this.org.team(o.teamId); return o && team ? { team, weekend: o.weekend } : null; });
  allOf(t: Team) { return this.org.customersOfTeam(t.id).map(x => x.tenant_id); }
  give(t: Team, w: string, customers: string[], id: string) {
    this.org.assignDuty(t.id, w, customers, id || null);
    const what = customers.length > 1 ? 'bütün müşteriler' : this.data.tenantById(customers[0])?.short_name;
    const text = `${t.name}, ${this.label(w)} nöbeti, ${what}: ${this.name(id || null) || 'nöbetçi yok'}.`;
    this.org.log(this.data.me(), text);
    this.data.notify(text, id ? 'success' : 'warn', 'Nöbet planı güncellendi');
  }
}

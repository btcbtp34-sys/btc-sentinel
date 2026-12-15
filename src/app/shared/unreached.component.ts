import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CriticalService, CriticalTicket, ago } from '../data/critical.service';
import { OrgService } from '../data/org.service';
import { IconComponent } from './icon.component';

const FIRST = 3;

/** Alarm ve triage listelerinin üstündeki kutu: telefonla kimseye ulaşılamayan kritik hatalar. Buradan doğrudan üzerine alınır. */
@Component({
  selector: 'ui-unreached',
  standalone: true,
  imports: [RouterLink, IconComponent],
  template: `
    @if (crit.unreached().length; as n) {
      <section class="box">
        <header>
          <span class="ic"><ui-icon name="phoneOff" [size]="18" /></span>
          <div><h3>{{ n }} kritik hata sahibini bekliyor</h3><p>Telefonla kimseye ulaşılamadı. Uygunsanız üzerinize alın.</p></div>
          @if (n > first) { <button class="btn sm" type="button" (click)="all.set(!all())">{{ all() ? 'Daha az göster' : 'Tümünü göster (' + n + ')' }}</button> }
        </header>
        <ul>
          @for (t of list(); track t.id) {
            <li>
              <a routerLink="/merkez/kritik" [queryParams]="{ kayit: t.id }" [attr.aria-label]="crit.customerName(t.customerId) + ', ' + t.summary + ', kaydı aç'">
                <span class="top"><b>{{ crit.customerName(t.customerId) }}</b><span class="tag sm amber"><ui-icon name="timer" [size]="11" /> {{ since(t) }} bekliyor</span></span>
                <span class="sum">{{ t.summary }}</span>
                <span class="why">{{ why(t) }}</span>
              </a>
              <button class="btn sm primary" type="button" (click)="crit.claim(t.id)" [attr.aria-label]="t.id + ' kaydını üzerine al'">Üzerine al</button>
            </li>
          }
        </ul>
      </section>
    }
  `,
  styles: [`
    .box { margin-bottom: 18px; padding: 16px 18px 18px; border-radius: 24px; background: var(--surface); box-shadow: var(--shadow-p); }
    header { display: flex; align-items: center; gap: 12px; margin-bottom: 14px; } header div { flex: 1; min-width: 0; }
    .ic { background: var(--amber-soft); color: var(--amber-text); }
    h3 { font-family: var(--display); font-size: 16px; font-weight: 700; } p { font-size: 13px; color: var(--text-2); }
    ul { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 330px), 1fr)); gap: 12px; }
    li { display: flex; align-items: flex-end; gap: 12px; padding: 14px 16px; border-radius: 18px; background: var(--surface-2); border: 1px solid var(--line); transition: border-color .15s; }
    li:hover { border-color: var(--acc-2); }
    a { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; color: var(--text); }
    .top { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; } b { font-size: 14.5px; font-weight: 600; }
    .sum { font-size: 13.5px; } .why { font-size: 12.5px; color: var(--text-2); } .btn { flex: none; }
  `],
})
export class UnreachedComponent {
  crit = inject(CriticalService);
  private org = inject(OrgService);
  first = FIRST;
  all = signal(false);
  /** En uzun bekleyen önde */
  list = computed(() => { const l = [...this.crit.unreached()].sort((a, b) => a.createdAt - b.createdAt); return this.all() ? l : l.slice(0, FIRST); });
  since(t: CriticalTicket) { return ago(this.org.realNow() - t.createdAt); }
  why(t: CriticalTicket) {
    if (t.call === 'LISTE_YOK') return 'Kimse aranmadı: şirketin çağrı listesi boş';
    const called = t.callLog.filter(s => s.tone === 'bad').flatMap(s => this.org.consultant(s.consultantId)?.name ?? []);
    return called.length ? `Arandı, ulaşılamadı: ${called.join(', ')}` : 'Çağrı listesinde aranabilecek kimse yok';
  }
}

import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CriticalService, ago } from '../../data/critical.service';
import { OrgService } from '../../data/org.service';
import { fromIso } from '../../data/org-seed';
import { IconComponent } from '../../shared/icon.component';

interface Todo { id: string; tone: string; icon: string; title: string; text: string; link: string; q?: Record<string, string>; }

/** Backoffice ana ekranı: tamamlanması gereken tanımlar ve işlem kaydı */
@Component({
  selector: 'app-bo-home',
  standalone: true,
  imports: [RouterLink, IconComponent],
  template: `
    <div class="page">
      <div class="fcards">
        @for (c of cards(); track c.label) {
          <a class="fc" [attr.data-tone]="c.tone" [routerLink]="c.link"><span class="fc-l"><i></i>{{ c.label }}</span><span class="fc-n">{{ c.n }}</span><span class="fc-go"></span></a>
        }
      </div>
      <div class="duo">
        <section class="card">
          <div class="card-h"><h3>Tamamlanması gerekenler</h3><span class="grow"></span><span class="small muted">{{ todos().length }}</span></div>
          <ul class="dw-links pad">
            @for (t of todos(); track t.id) {
              <li><a [routerLink]="t.link" [queryParams]="t.q"><span [class]="'ic sm ' + t.tone"><ui-icon [name]="t.icon" [size]="15" /></span><span class="grow"><b>{{ t.title }}</b><span class="xs faint">{{ t.text }}</span></span><ui-icon name="chevronRight" [size]="15" /></a></li>
            } @empty { <li class="note green">Bütün müşterilerin ekibi, nöbetçisi ve çağrı listesi tamam.</li> }
          </ul>
        </section>
        <section class="card">
          <div class="card-h"><h3>İşlem kaydı</h3></div>
          <ol class="tl2 pad">
            @for (a of audit(); track $index) {
              <li><span class="td"></span><span class="col"><span>{{ a.text }}</span><span class="xs faint">{{ a.who }} · {{ since(a.at) }} önce</span>@if (a.via && a.via !== 'Ekip') { <span class="tag sm violet via">{{ a.via }}</span> }</span></li>
            }
          </ol>
        </section>
      </div>
    </div>
  `,
  styles: [`
    .duo { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); gap: 18px; align-items: start; } @media (max-width: 1000px) { .duo { grid-template-columns: minmax(0, 1fr); } }
    .pad { padding: 14px 20px 18px; } b { font-weight: 600; } .via { align-self: flex-start; margin-top: 2px; }
  `],
})
export class BoHomePage {
  private org = inject(OrgService);
  private crit = inject(CriticalService);

  cards = computed(() => [
    { label: 'Aktif danışman', n: this.org.consultants().filter(c => c.active && c.orgRole !== 'ADMIN').length, tone: 'blue', link: '/backoffice/ekipler' },
    { label: 'Müşteri', n: this.org.tenants().length, tone: 'teal', link: '/backoffice/musteriler' },
    { label: 'Eksik nöbet', n: this.org.gaps().length, tone: this.org.gaps().length ? 'red' : 'green', link: '/backoffice/nobet' },
    { label: 'Açık hata kuralı', n: this.org.rules().filter(r => r.active).length, tone: 'violet', link: '/backoffice/kurallar' },
    { label: 'Eksik çağrı listesi', n: this.org.callIssues().length, tone: this.org.callIssues().length ? 'amber' : 'green', link: '/backoffice/cagri-listesi' },
  ]);
  private callText: Record<string, string> = { missing: 'Çağrı listesinde kimse yok, kritik hatada aranamaz', backup: 'Danışman 2 tanımlı değil', passive: 'Çağrı listesinde pasif danışman var', phone: 'Aranacak danışmanın telefonu yok' };
  todos = computed<Todo[]>(() => [
    ...this.crit.unreached().map(t => ({ id: t.id, tone: 'red', icon: 'phoneOff', title: `${this.crit.customerName(t.customerId)}: danışmana ulaşılamadı`, text: `${t.id}, ${t.summary}`, link: '/merkez/kritik', q: { kayit: t.id } })),
    ...this.org.unassigned().map(t => ({ id: 'u' + t.tenant_id, tone: 'amber', icon: 'building', title: `${t.short_name}: ekip atanmamış`, text: 'Kayıtlarını danışmanlar görmüyor', link: '/backoffice/musteriler', q: { musteri: t.tenant_id } })),
    ...this.org.gaps().map(g => ({ id: 'g' + g.team.id + g.weekend, tone: 'amber', icon: 'calendar', title: `${g.team.name}: ${g.text}`, text: `${fromIso(g.weekend).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })} hafta sonu`, link: '/backoffice/nobet' })),
    ...this.org.callIssues().map(t => ({ id: 'c' + t.tenant_id, tone: 'amber', icon: 'phone', title: t.short_name, text: this.callText[this.org.callState(t.tenant_id)], link: '/backoffice/cagri-listesi' })),
  ]);
  audit = computed(() => this.org.audit().slice(0, 12));
  since(at: number) { return ago(Math.max(this.org.realNow(), at) - at); }
}

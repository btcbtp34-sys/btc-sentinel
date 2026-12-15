import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { OrgService } from '../../data/org.service';
import { SentinelDataService } from '../../data/sentinel-data.service';
import { IconComponent } from '../../shared/icon.component';

/** Backoffice > Çağrı listesi: şirket, danışman 1, danışman 2. Telefon ve e-posta danışman kaydından okunur. */
@Component({
  selector: 'app-bo-calls',
  standalone: true,
  imports: [FormsModule, IconComponent],
  template: `
    <div class="page">
      <section class="card">
        <div class="toolbar dt-bar">
          <div class="seg" role="group" aria-label="Liste filtresi">
            <button type="button" [class.on]="!bad()" (click)="bad.set(false)">Tüm şirketler <span class="n">{{ org.tenants().length }}</span></button>
            <button type="button" [class.on]="bad()" (click)="bad.set(true)">Eksik olanlar <span class="n" [class.hot]="org.callIssues().length">{{ org.callIssues().length }}</span></button>
          </div>
          <span class="grow"></span>
          <label class="search"><ui-icon name="search" [size]="14" /><input class="input sm" placeholder="Şirket, danışman ara…" aria-label="Ara" [ngModel]="q()" (ngModelChange)="q.set($event)"></label>
        </div>
        <p class="info">Kritik hatada hafta içi ve hafta sonu önce Danışman 1, ulaşılamazsa Danışman 2 aranır.</p>
        <div class="tbl-wrap">
          <table class="dt">
            <thead><tr><th>Şirket</th><th>Danışman 1</th><th>Danışman 2</th><th>Durum</th></tr></thead>
            <tbody>
              @for (t of rows(); track t.tenant_id) {
                @let e = org.callOf(t.tenant_id);
                @let st = org.callState(t.tenant_id);
                <tr>
                  <td><span class="t1">{{ t.short_name }}</span><span class="t2">{{ t.sla_tier }}</span></td>
                  @for (k of keys; track k) {
                    @let c = org.consultant(e[k]);
                    <td>
                      <select class="select sm" [class.unset]="!c" [ngModel]="e[k] ?? ''" (ngModelChange)="set(t.tenant_id, k, $event)" [attr.aria-label]="t.short_name + (k === 'c1' ? ', danışman 1' : ', danışman 2')">
                        <option value="">Seçilmedi</option>
                        @if (c && !c.active) { <option [value]="c.id">{{ c.name }} (pasif)</option> }
                        @for (p of people(t.tenant_id); track p.id) { <option [value]="p.id" [disabled]="p.id === e[k === 'c1' ? 'c2' : 'c1']">{{ p.name }}</option> }
                      </select>
                      <span class="t2 ct">@if (c) { <span class="mono">{{ c.phone || 'Telefon yok' }}</span> · {{ c.email }} }</span>
                    </td>
                  }
                  <td><span [class]="'tag sm ' + label[st].tone">{{ label[st].text }}</span></td>
                </tr>
              } @empty { <tr><td colspan="4" class="empty-s">{{ bad() ? 'Eksik çağrı listesi yok.' : 'Aramaya uyan şirket yok.' }}</td></tr> }
            </tbody>
          </table>
        </div>
      </section>
    </div>
  `,
  styles: [`
    .info { padding: 2px 22px 12px; color: var(--text-2); font-size: 13.5px; }
    td .select { width: 220px; } .select.unset { color: var(--amber-text); border-style: dashed; }
    .ct { margin-top: 4px; padding-left: 14px; min-height: 16px; }
  `],
})
export class CallsPage {
  org = inject(OrgService);
  private data = inject(SentinelDataService);
  keys = ['c1', 'c2'] as const;
  bad = signal(false);
  q = signal('');
  label = {
    ok: { text: 'Aktif', tone: 'green' }, backup: { text: 'Yedek yok', tone: 'amber' }, passive: { text: 'Pasif danışman', tone: 'red' }, phone: { text: 'Telefon eksik', tone: 'red' }, missing: { text: 'Tanımlanmadı', tone: 'red' },
  };
  rows = computed(() => {
    const q = this.q().trim().toLocaleLowerCase('tr'), name = (id: string | null) => this.org.consultant(id)?.name ?? '';
    return (this.bad() ? this.org.callIssues() : this.org.tenants())
      .filter(t => { const e = this.org.callOf(t.tenant_id); return !q || `${t.short_name} ${name(e.c1)} ${name(e.c2)}`.toLocaleLowerCase('tr').includes(q); })
      .sort((a, b) => Number(this.org.callState(a.tenant_id) === 'ok') - Number(this.org.callState(b.tenant_id) === 'ok') || a.short_name.localeCompare(b.short_name, 'tr'));
  });
  /** Müşteriyi zaten görebilenler önde */
  people(customerId: string) {
    const ids = this.org.customerTeams()[customerId] ?? [];
    const near = new Set(this.org.teams().filter(t => ids.includes(t.id)).flatMap(t => t.memberIds));
    return this.org.consultants().filter(c => c.active && c.modules.includes('BASIS')).sort((a, b) => Number(near.has(b.id)) - Number(near.has(a.id)) || a.name.localeCompare(b.name, 'tr'));
  }
  set(customerId: string, k: 'c1' | 'c2', id: string) {
    this.org.setCall(customerId, { ...this.org.callOf(customerId), [k]: id || null });
    const c = this.org.consultant(id), t = this.data.tenantById(customerId)?.short_name;
    this.org.log(this.data.me(), `${t}: danışman ${k === 'c1' ? 1 : 2} ${c ? c.name + ' oldu' : 'boşaltıldı'}.`);
    if (c && !c.phone) this.data.notify(`${c.name} kaydında telefon yok, aranamaz.`, 'warn', 'Telefon eksik');
    else this.data.notify(`${t} çağrı listesi güncellendi.`, 'success', 'Kaydedildi');
  }
}

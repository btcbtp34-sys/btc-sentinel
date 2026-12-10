import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { tenantHealth } from '../../data/plain';
import { SentinelDataService } from '../../data/sentinel-data.service';
import { BandComponent } from '../../shared/band.component';
import { IconComponent } from '../../shared/icon.component';

/** Yönetim: tek müşteri ayarları (merkez/yonetim/musteri/:id). Ortak detay kalıbı. */
@Component({
  selector: 'app-tenant-settings',
  standalone: true,
  imports: [FormsModule, RouterLink, IconComponent, BandComponent],
  template: `
    <div class="page">
      @if (tenant(); as t) {
        @let h = health(t);
        <!-- Üst bant -->
        <ui-band solo [tone]="lvTone[h.level]" [title]="t.short_name + ' müşteri ayarları'" [text]="h.detail">
          <a band-top class="back" routerLink="/merkez/yonetim"><ui-icon name="chevronLeft" [size]="16" /> Yönetim</a>
          <div band-pills class="glass-pills">
            <span class="glass-pill"><span [class]="'dot ' + lvTone[h.level]"></span><b>{{ lvWord[h.level] }}</b></span>
            <span class="glass-pill" [class.hot]="h.level !== 'ok'">{{ h.title }}</span>
            <span class="glass-pill"><ui-icon name="building" [size]="14" /> {{ t.company_name }}</span>
            <span class="glass-pill mono">{{ t.tenant_id }}</span>
          </div>
        </ui-band>

        <!-- Bilgi kutucukları + karar -->
        <section class="card dfacts">
          <div class="tiles">
            <div class="tile t-blue">
              <span class="ti"><ui-icon name="shield" [size]="18" /></span>
              <span class="tl">Destek paketi</span><b>{{ t.sla_tier }}</b>
            </div>
            <div class="tile t-peach">
              <span class="ti"><ui-icon name="clock" [size]="18" /></span>
              <span class="tl">Mesai</span><b>{{ t.business_hours }}</b>
            </div>
            <div class="tile t-violet">
              <span class="ti"><ui-icon name="users" [size]="18" /></span>
              <span class="tl">Ekip</span><b>{{ people().length }} kişi</b>
            </div>
            <div class="tile" [class.t-red]="h.level === 'crit'" [class.t-teal]="h.level !== 'crit'">
              <span class="ti"><ui-icon name="pulse" [size]="18" /></span>
              <span class="tl">Durum</span><b>{{ h.title }}</b>
            </div>
          </div>

          <div class="person">
            <span class="av lg navy">{{ initials(t.short_name) }}</span>
            <div class="col grow">
              <span class="xs faint">Müşteri</span>
              <b>{{ t.company_name }}</b>
              <span class="small muted">SAP {{ t.sap_system_id }} · Agent v{{ t.agent_health.agent_version }}</span>
            </div>
            <div class="acts">
              <button class="btn primary" (click)="save(t.short_name)"><ui-icon name="check" [size]="16" /> Değişiklikleri kaydet</button>
              <button class="btn" (click)="teams(t.short_name)"><ui-icon name="messages" [size]="16" /> Teams kanalı</button>
            </div>
          </div>
        </section>

        <div class="cols">
          <!-- Sol sütun -->
          <div class="colw">
            <section class="card">
              <div class="card-h"><h3>Ekip & yedekler</h3><span class="grow"></span><span class="xs faint">{{ team().length }} modül</span></div>
              <div class="card-b">
                <p class="txt">Yeni olay modülüne göre sorumluya atanır; sorumlunun 5'ten fazla işi varsa yedeğe gider.</p>
              </div>
              <ul class="sim">
                @for (m of team(); track m[0]) {
                  <li>
                    <span class="mod mono">{{ m[0] }}</span>
                    <span class="av">{{ initials(m[1].primary) }}</span>
                    <div class="col grow">
                      <span class="small bold">{{ m[1].primary }}</span>
                      <span class="xs faint">Yedek: {{ m[1].backup }}</span>
                    </div>
                    @if (cons(m[1].primary); as c) {
                      <span class="load"><span class="bar" [class.amber]="c.active_tickets / c.capacity > .7"><i [style.width.%]="c.active_tickets / c.capacity * 100"></i></span>{{ c.active_tickets }}/{{ c.capacity }}</span>
                    }
                  </li>
                } @empty { <li class="faint small">Bu müşteriye ekip atanmamış.</li> }
              </ul>
            </section>

            <section class="card">
              <div class="card-h"><h3>Bildirim kanalları</h3></div>
              <ul class="ilist">
                @for (c of channels; track c.label) {
                  <li><label class="it">
                    <span class="body"><span class="ttl">{{ c.label }}</span><span class="meta"><span>{{ c.desc }}</span></span></span>
                    <span class="toggle"><input type="checkbox" [(ngModel)]="c.on"><span></span></span>
                  </label></li>
                }
              </ul>
            </section>
          </div>

          <!-- Sağ sütun -->
          <div class="colw">
            <section class="card">
              <div class="card-h"><h3>Teknik bilgiler</h3></div>
              <div class="card-b">
                <div class="kv">
                  <div><div class="k">SAP sistemi</div><div class="v mono">{{ t.sap_system_id }}</div></div>
                  <div><div class="k">Agent</div><div class="v mono">{{ t.agent_health.agent_id }} · v{{ t.agent_health.agent_version }}</div></div>
                  <div><div class="k">API anahtarı</div><div class="v mono">{{ t.api_key_masked }}</div></div>
                  <div><div class="k">Tenant ID</div><div class="v mono">{{ t.tenant_id }}</div></div>
                  <div><div class="k">Son sinyal</div><div class="v">{{ t.agent_health.last_heartbeat }}</div></div>
                  <div><div class="k">SAP yanıt</div><div class="v">{{ t.agent_health.sap_rfc_ping === 'OK' ? (t.agent_health.sap_latency_ms ?? '–') + ' ms' : 'Yanıt yok' }}</div></div>
                </div>
              </div>
            </section>

            <section class="card">
              <div class="card-h"><h3>Uyarı kuralları</h3><span class="grow"></span>
                <a class="lnk" routerLink="/merkez/yonetim" [queryParams]="{ sekme: 'kural' }">Düzenle</a></div>
              <ul class="sim">
                @for (x of rules; track x.name) {
                  <li>
                    <span [class]="'ti sm ' + x.tone"><ui-icon [name]="x.icon" [size]="16" /></span>
                    <div class="col grow">
                      <span class="small bold">{{ x.name }}</span>
                      <span class="xs faint">{{ x.when }}</span>
                    </div>
                  </li>
                }
              </ul>
            </section>
          </div>
        </div>
      } @else {
        <section class="card empty-s">Müşteri bulunamadı.</section>
      }
    </div>
  `,
  styles: [`
    .page { display: flex; flex-direction: column; gap: 16px; }
    .page > ui-band { margin-bottom: 0; }
    ui-band .back { display: flex; width: fit-content; }
    .glass-pill.hot { background: rgba(251,146,60,.28); border-color: rgba(253,186,116,.55); color: #fff; }
    .glass-pill.mono { font-size: 12px; }

    .dfacts { padding: 20px 24px; }
    .tiles { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
    .tile { display: grid; grid-template-columns: 40px minmax(0, 1fr); grid-template-rows: auto auto; column-gap: 12px; align-items: center; padding: 12px 14px; border-radius: var(--r-md); background: var(--tile-soft, var(--surface-2)); }
    .tile .ti { grid-row: 1 / 3; }
    .tile .tl { font-size: 12px; color: var(--text-2); }
    .tile b { font-size: 15px; font-weight: 600; color: var(--tile-text, var(--text)); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .ti { width: 40px; height: 40px; border-radius: 50%; display: grid; place-items: center; background: #fff; color: var(--tile-c, var(--text-2)); }
    .ti.sm { width: 34px; height: 34px; flex-shrink: 0; background: var(--tile-soft, var(--surface-2)); }
    .t-blue { --tile-soft: var(--c-blue-soft); --tile-c: var(--c-blue); --tile-text: var(--c-blue-text); }
    .t-teal { --tile-soft: var(--c-teal-soft); --tile-c: var(--c-teal); --tile-text: var(--c-teal-text); }
    .t-violet { --tile-soft: var(--c-violet-soft); --tile-c: var(--c-violet); --tile-text: var(--c-violet-text); }
    .t-peach { --tile-soft: var(--c-peach-soft); --tile-c: var(--c-peach); --tile-text: var(--c-peach); }
    .t-red { --tile-soft: var(--red-soft); --tile-c: var(--red); --tile-text: var(--red-text); }

    .person { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; margin-top: 16px; padding: 14px 16px; border: 1px solid var(--line); border-radius: var(--r-md); background: #fff; }
    .person b { font-size: 15px; }
    .acts { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }

    .cols { display: grid; grid-template-columns: minmax(0, 1.55fr) minmax(0, 1fr); gap: 16px; align-items: start; }
    .colw { display: flex; flex-direction: column; gap: 16px; min-width: 0; }
    .txt { font-size: 14px; line-height: 1.65; color: var(--text-2); }
    .kv .v.mono { font-weight: 500; font-size: 12px; overflow-wrap: anywhere; }

    .sim { list-style: none; margin: 0; padding: 0 22px 12px; }
    .sim li { display: flex; gap: 12px; align-items: center; padding: 12px 0; }
    .mod { min-width: 46px; height: 26px; padding: 0 8px; border-radius: var(--pill); background: var(--c-violet-soft); color: var(--c-violet-text); font-size: 12px; font-weight: 600; display: inline-grid; place-items: center; }
    .load { display: inline-flex; align-items: center; gap: 8px; font-size: 12.5px; color: var(--text-2); }
    .load .bar { width: 70px; }
    .lnk { font-size: 12.5px; font-weight: 600; color: var(--c-blue); }
    .lnk:hover { text-decoration: underline; }
    .ilist .it { cursor: pointer; }
    .it .toggle { align-self: center; }

    @media (max-width: 1350px) { .cols { grid-template-columns: minmax(0, 1fr); } }
    @media (max-width: 900px) { .tiles { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  `],
})
export class TenantSettingsPage {
  data = inject(SentinelDataService);
  private id = toSignal(inject(ActivatedRoute).paramMap.pipe(map(p => p.get('id'))));
  tenant = computed(() => this.data.tenants().find(t => t.tenant_id === this.id()) ?? null);
  team = computed(() => Object.entries(this.tenant()?.consultants ?? {}));
  people = computed(() => [...new Set(this.team().flatMap(([, m]) => [m.primary, m.backup]))]);

  health = tenantHealth;
  lvTone: Record<string, string> = { ok: 'green', warn: 'amber', crit: 'red' };
  lvWord: Record<string, string> = { ok: 'Sorunsuz', warn: 'Uyarı', crit: 'Kritik' };

  channels = [
    { label: 'E-posta', desc: 'Operasyon ekibi ve müşteri IT yöneticisi', on: true },
    { label: 'Microsoft Teams', desc: '#sentinel-alarm kanalı', on: true },
    { label: 'SMS', desc: 'Sadece acil olaylarda nöbetçiye', on: true },
    { label: 'ITSM kaydı aç', desc: 'Otomatik çağrı kaydı oluştur', on: false },
  ];
  rules = [
    { name: 'Bağlantı koptu', when: 'Agent 3 dakika sinyal göndermezse', icon: 'siren', tone: 't-red' },
    { name: "SAP'ye ulaşılamıyor", when: 'SAP 4 kez üst üste yanıt vermezse', icon: 'server', tone: 't-red' },
    { name: 'Veri akışı durdu', when: 'Mesai saatinde 15 dakika kayıt gelmezse', icon: 'activity', tone: 't-peach' },
    { name: 'Veriler gecikmeli', when: '250 kayıttan fazlası sırada beklerse', icon: 'timer', tone: 't-peach' },
  ];

  initials(n: string) { return n.split(/\s+/).filter(w => /^\p{L}/u.test(w)).slice(0, 2).map(w => w[0]).join('').toLocaleUpperCase('tr'); }
  cons(name: string) { return this.data.consultants().find(x => x.name === name) ?? null; }
  save(name: string) { this.data.notify(`${name} ayarları kaydedildi ve Agent'a gönderildi.`, 'success', 'Kaydedildi'); }
  teams(name: string) { this.data.notify(`${name} Teams kanalı açılıyor (prototip).`, 'info', 'Teams'); }
}

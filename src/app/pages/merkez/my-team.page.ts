import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CRIT_STATUS, CriticalService, ago } from '../../data/critical.service';
import { OrgService } from '../../data/org.service';
import { tenantHealth } from '../../data/plain';
import { SentinelDataService } from '../../data/sentinel-data.service';
import { RosterComponent } from '../../shared/roster.component';
import { initials } from '../../shared/format';

/** Takım liderinin ana ekranı: ekibin açık işleri, kişi yükü, nöbet planı ve sorunlu müşteriler */
@Component({
  selector: 'app-my-team',
  standalone: true,
  imports: [RouterLink, RosterComponent],
  template: `
    <div class="page">
      <header class="hd">
        <h1>{{ teamNames() }}</h1>
        <p>{{ members().length }} danışman, {{ customers().length }} müşteri</p>
      </header>

      <div class="fcards">
        <a class="fc" data-tone="amber" routerLink="/merkez/kritik"><span class="fc-l"><i></i>Atama bekleyen kritik</span><span class="fc-n">{{ free().length }}</span><span class="fc-go"></span></a>
        <a class="fc" data-tone="red" routerLink="/merkez/kritik"><span class="fc-l"><i></i>Ulaşılamayan çağrı</span><span class="fc-n">{{ crit.unreached().length }}</span><span class="fc-go"></span></a>
        <a class="fc" data-tone="violet" routerLink="/merkez/triage" [queryParams]="{ durum: 'new' }"><span class="fc-l"><i></i>Danışman bekleyen olay</span><span class="fc-n">{{ waiting() }}</span><span class="fc-go"></span></a>
        <a class="fc" data-tone="teal" routerLink="/merkez/izleme"><span class="fc-l"><i></i>Sorunlu müşteri</span><span class="fc-n">{{ troubled().length }}</span><span class="fc-go"></span></a>
      </div>

      <div class="duo">
        <section class="card">
          <div class="card-h"><h3>Açık kritik hatalar</h3></div>
          <ul class="dw-links pad">
            @for (t of crit.open(); track t.id) {
              <li><a routerLink="/merkez/kritik" [queryParams]="{ kayit: t.id }">
                <span [class]="'tag sm ' + status[t.status].tone">{{ status[t.status].label }}</span>
                <span class="grow"><b>{{ t.summary }}</b><span class="xs faint">{{ crit.customerName(t.customerId) }} · {{ t.sid }} · {{ org.consultant(t.ownerId)?.name ?? 'Atanmadı' }}</span></span>
                <span class="small muted">{{ since(t.createdAt) }}</span>
              </a></li>
            } @empty { <li class="faint small">Açık kritik hata yok.</li> }
          </ul>
        </section>

        <section class="card">
          <div class="card-h"><h3>Ekip yükü</h3></div>
          <ul class="ppl">
            @for (m of members(); track m.c.id) {
              <li>
                <span class="av lg">{{ ini(m.c.name) }}</span>
                <span class="col grow"><b>{{ m.c.name }}</b><span class="small muted">{{ m.c.role }}@if (!m.c.active) { , pasif }</span></span>
                @if (m.crit) { <span class="tag sm red">{{ m.crit }} kritik</span> }
                <span class="ld"><span class="bar" [class.amber]="m.pct >= 70 && m.pct < 90" [class.red]="m.pct >= 90"><i [style.width.%]="m.pct"></i></span><small>{{ m.c.active_tickets }}/{{ m.c.capacity }} iş</small></span>
              </li>
            }
          </ul>
        </section>
      </div>

      @if (basisTeams().length) {
        <section class="card mt-2"><ui-roster [teams]="basisTeams()"><span class="small muted">Nöbet cuma {{ org.window().start }}, pazartesi {{ org.window().end }} arası sürer.</span></ui-roster></section>
      }

      <section class="card mt-2">
        <div class="card-h"><h3>Çağrı listesi eksikleri</h3></div>
        <ul class="dw-links pad">
          @for (t of callGaps(); track t.tenant_id) { <li class="cg"><b>{{ t.short_name }}</b><span class="tag sm amber">{{ gapText[org.callState(t.tenant_id)] }}</span></li> }
          @empty { <li class="faint small">Ekibinizin bütün müşterilerinde iki danışman tanımlı.</li> }
        </ul>
      </section>
    </div>
  `,
  styles: [`
    .hd { margin: 0 2px 16px; } .hd h1 { font-family: var(--display); font-size: 23px; font-weight: 700; } .hd p { color: var(--text-2); margin-top: 2px; }
    .duo { display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr); gap: 18px; align-items: start; }
    @media (max-width: 1000px) { .duo { grid-template-columns: minmax(0, 1fr); } }
    .pad { padding: 14px 18px 18px; } .dw-links b { font-weight: 600; }
    .ppl { list-style: none; margin: 0; padding: 10px 22px 16px; } .ppl li { display: flex; align-items: center; gap: 12px; padding: 10px 0; } .ppl b { font-weight: 600; }
    .ld { width: 110px; display: flex; flex-direction: column; gap: 4px; align-items: flex-end; } .ld .bar { width: 100%; } .ld small { font-size: 12px; color: var(--text-3); }
    .cg { display: flex; align-items: center; gap: 10px; }
  `],
})
export class MyTeamPage {
  org = inject(OrgService);
  crit = inject(CriticalService);
  private data = inject(SentinelDataService);
  status = CRIT_STATUS;
  ini = initials;
  gapText: Record<string, string> = { missing: 'Kimse tanımlı değil', backup: 'Yedek yok', passive: 'Pasif danışman', phone: 'Telefon eksik' };

  private teams = computed(() => this.org.teams().filter(t => t.leadId === this.data.session()?.consultantId));
  teamNames = computed(() => this.teams().map(t => t.name).join(', ') || 'Lideri olduğunuz ekip yok');
  basisTeams = computed(() => this.teams().filter(t => t.kind === 'BASIS'));
  customers = computed(() => this.data.tenants().filter(t => this.data.scope().team.has(t.tenant_id)));
  members = computed(() => [...new Set(this.teams().flatMap(t => t.memberIds))].flatMap(id => {
    const c = this.org.consultant(id);
    return c ? [{ c, crit: this.crit.ownedOpen(id).length, pct: Math.min(100, Math.round(c.active_tickets / c.capacity * 100)) }] : [];
  }).sort((a, b) => b.pct - a.pct));
  free = computed(() => this.crit.open().filter(t => !t.ownerId));
  waiting = computed(() => this.data.incidents().filter(i => i.status === 'AI_TRIAGED').length);
  troubled = computed(() => this.customers().filter(t => tenantHealth(t).level !== 'ok'));
  callGaps = computed(() => this.org.callIssues().filter(t => this.data.scope().team.has(t.tenant_id)));
  since(at: number) { return ago(this.org.realNow() - at); }
}

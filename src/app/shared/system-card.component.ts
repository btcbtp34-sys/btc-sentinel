import { Component, booleanAttribute, computed, inject, input, output } from '@angular/core';
import { LIVE_STEP, LiveService } from '../data/live.service';
import { isLive, liveRow, noOs, uptime } from '../data/metrics';
import { OrgService } from '../data/org.service';
import { SystemRow, metricTone } from '../data/systems';
import { IconComponent } from './icon.component';

/** Tek SAP sisteminin kartı: düz cümleyle durum, canlı CPU/bellek/disk halkaları, son 1 dakikanın akan çizgisi ve son 24 saat. staff: BTC ekibine göre yazılır. */
@Component({
  selector: 'ui-system-card',
  standalone: true,
  imports: [IconComponent],
  template: `
    <button type="button" class="sc" [attr.data-tone]="h().tone" [class.on]="on()" (click)="pick.emit()">
        <span class="sc-h"><span class="sid">{{ r().sid }}</span><span class="env">{{ envName[r().env] }}</span></span>
        <span class="sc-s"><span class="sc-i"><ui-icon [name]="h().tone === 'green' ? 'check' : 'alert'" [size]="17" /></span><span><b>{{ h().title }}</b>@if (h().text) { <span class="sc-t">{{ h().text }}</span> }</span></span>
        <span class="gs">
          @for (g of gauges(v()); track g.label) {
            <span class="g">
              <span class="gr"><svg viewBox="0 0 72 72" aria-hidden="true"><circle cx="36" cy="36" r="30" /><circle class="v" cx="36" cy="36" r="30" [attr.data-t]="mTone(g.v ?? 0)" [attr.stroke-dasharray]="(g.v ?? 0) * 1.885 + ' 188.5'" transform="rotate(-90 36 36)" /></svg><b>{{ g.v === null ? '—' : '%' + g.v }}</b></span>
              <span class="gl">{{ g.label }}</span><span class="gn" [attr.data-t]="mTone(g.v ?? 0)">{{ g.v === null ? 'Ölçülemiyor' : mTone(g.v) === 'red' ? 'Dolu' : mTone(g.v) ? 'Yüksek' : 'Normal' }}</span>
            </span>
          }
        </span>
        <span class="sc-u"><span class="row xs"><span>{{ flows() ? 'Son 1 dakika' : 'Canlı akış' }}</span><span class="grow"></span>@if (flows()) { <span class="lg"><i></i>CPU</span><span class="lg m"><i></i>Bellek</span> }</span>
          <span class="fl">@if (flows()) {
            <svg viewBox="0 0 60 100" preserveAspectRatio="none" aria-hidden="true">@for (n of [live.now()]; track n) { <g [class.go]="live.on()"><path class="ar" [attr.d]="area()" /><path class="ln m" [attr.d]="mem()" /><path class="ln" [attr.d]="cpu()" /></g> }</svg>
          } @else { <span class="nf">{{ r().agent === 'WARNING' && r().cpu ? 'Veriler gecikmeli geliyor' : 'Şu an ölçüm gelmiyor' }}</span> }</span>
        </span>
        <span class="sc-u"><span class="row xs"><span>Son 24 saat</span><span class="grow"></span><b>%{{ u().pct.toLocaleString('tr-TR') }} erişilebilir</b></span><span class="upt" aria-hidden="true">@for (c of u().cells; track $index) { <i [attr.data-s]="c.state"></i> }</span></span>
        <span class="sc-f"><span>{{ r().product }}</span><span>{{ r().agent === 'OFFLINE' ? 'Veri gelmiyor' : r().agent === 'WARNING' ? 'Veriler gecikmeli' : live.on() ? 'Canlı izleniyor' : 'Duraklatıldı' }}</span></span>
    </button>
  `,
  styles: [`
    :host { display: flex; min-width: 0; } .grow { flex: 1; } .row.xs { gap: 8px; }
    .sc { --t: var(--green); --ts: var(--green-soft); --tt: var(--green-text); flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 18px; padding: 20px 22px 16px; border: 2px solid transparent; border-radius: 26px; background: linear-gradient(180deg, var(--ts), var(--surface) 46%); box-shadow: var(--shadow-p); font: inherit; color: var(--text); text-align: left; cursor: pointer; transition: transform .18s, border-color .18s; }
    .sc[data-tone=amber] { --t: var(--amber); --ts: var(--amber-soft); --tt: var(--amber-text); } .sc[data-tone=red] { --t: var(--red); --ts: var(--red-soft); --tt: var(--red-text); }
    .sc:hover { transform: translateY(-3px); } .sc.on, .sc:hover { border-color: var(--t); } .sc:focus-visible { outline: 3px solid var(--acc-2); outline-offset: 2px; }
    .sc-h { display: flex; align-items: center; gap: 10px; } .sid { font-family: var(--display); font-size: 22px; font-weight: 700; letter-spacing: -.02em; line-height: 1; } .env { font-size: 13px; color: var(--text-2); }
    .sc-s { display: flex; align-items: center; gap: 12px; min-height: 42px; } .sc-s b { display: block; font-size: 15px; font-weight: 600; color: var(--tt); line-height: 1.3; } .sc-t { display: block; font-size: 13px; color: var(--text-2); }
    .sc-i { width: 36px; height: 36px; border-radius: 50%; display: grid; place-items: center; flex: none; background: var(--t); color: var(--surface); }
    .gs { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; } .g { display: flex; flex-direction: column; align-items: center; }
    .gr { position: relative; width: 76px; height: 76px; margin-bottom: 6px; } .gr svg { width: 100%; height: 100%; } .gr b { position: absolute; inset: 0; display: grid; place-content: center; font-family: var(--display); font-size: 17px; font-weight: 700; }
    .gr circle { fill: none; stroke: var(--track); stroke-width: 8; } .gr .v { stroke: var(--c-teal); stroke-linecap: butt; transition: stroke-dasharray 1.2s ease; } .gr .v[data-t=amber] { stroke: #e09a1b; } .gr .v[data-t=red] { stroke: var(--red); }
    .gl { font-size: 13px; font-weight: 600; } .gn { font-size: 12px; color: var(--text-3); } .gn[data-t=amber] { color: var(--amber-text); } .gn[data-t=red] { color: var(--red-text); }
    .sc-u { display: flex; flex-direction: column; gap: 6px; } .sc-u b { font-weight: 600; } .upt { display: flex; gap: 2px; } .upt i { flex: 1; background: var(--green); } .upt i[data-s=down] { background: var(--red); } .upt i[data-s=unknown] { background: var(--line-2); } .sc-u .upt i { height: 18px; border-radius: 3px; }
    .fl { display: grid; height: 76px; overflow: hidden; border-radius: 14px; background: var(--surface-2); } .fl svg { width: 100%; height: 76px; display: block; } .nf { place-self: center; font-size: 12.5px; color: var(--text-3); }
    .ln { fill: none; stroke: var(--s1); stroke-width: 2; stroke-linejoin: round; vector-effect: non-scaling-stroke; } .ln.m { stroke: var(--s2); } .ar { fill: var(--s1); opacity: .12; }
    .lg { display: inline-flex; align-items: center; gap: 5px; font-size: 12px; color: var(--text-2); } .lg i { width: 10px; height: 3px; border-radius: 3px; background: var(--s1); } .lg.m i { background: var(--s2); }
    .go { animation: flow 2s linear both; } @keyframes flow { from { transform: translateX(2px); } to { transform: none; } }
    .sc-f { display: flex; justify-content: space-between; gap: 10px; margin-top: auto; padding-top: 12px; border-top: 1px solid var(--line); font-size: 12.5px; color: var(--text-2); }
    @media (prefers-reduced-motion: reduce) { .sc { transition: none; } .sc:hover { transform: none; } }
  `],
})
export class SystemCardComponent {
  private org = inject(OrgService);
  live = inject(LiveService);
  r = input.required<SystemRow>();
  on = input(false, { transform: booleanAttribute });
  staff = input(false, { transform: booleanAttribute });
  pick = output<void>();

  mTone = metricTone;
  flows = computed(() => isLive(this.r()));
  /** Şu anki canlı ölçüm */
  v = computed(() => liveRow(this.r(), this.live.now()));
  // 60 saniye + solda bir yedek nokta: çizgi bir adım kayarken kenarda boşluk görünmez
  private pts = computed(() => Array.from({ length: 32 }, (_, i) => ({ x: i * 2 - 2, r: liveRow(this.r(), this.live.now() - (31 - i) * LIVE_STEP) })));
  private line = (f: (r: SystemRow) => number) => this.pts().map((p, i) => `${i ? 'L' : 'M'}${p.x} ${96 - f(p.r) * 0.92}`).join('');
  cpu = computed(() => this.line(r => r.cpu));
  mem = computed(() => this.line(r => r.mem));
  area = computed(() => `${this.cpu()}V100H-2Z`);
  h = computed(() => this.stateOf(this.r()));
  u = computed(() => uptime(this.r(), this.org.realNow()));
  envName = { PRD: 'Canlı sistem', QAS: 'Test sistemi', DEV: 'Geliştirme sistemi' };
  /** Ölçüm gelmiyorsa değer null */
  gauges(r: SystemRow) { const off = noOs(r); return [{ label: 'CPU', v: off ? null : r.cpu }, { label: 'Bellek', v: off ? null : r.mem }, { label: 'Disk', v: r.agent === 'OFFLINE' ? null : r.disk }]; }
  /** Kartın tek cümlelik durumu. Test ve geliştirme sistemindeki sorun sarı kalır, kırmızı yalnızca canlı sistemindir. */
  private stateOf(r: SystemRow): { tone: string; title: string; text: string } {
    const bad = r.env === 'PRD' ? 'red' : 'amber', lost = uptime(r, this.org.realNow()).lost, a = r.tenant.agent_health, staff = this.staff(), btc = staff ? '' : ' BTC ekibi ilgileniyor.';
    if (r.agent === 'OFFLINE') return { tone: bad, title: 'İzleme bağlantısı koptu', text: `${lost} dakikadır veri gelmiyor.${btc}` };
    if (r.sap === 'down') return { tone: bad, title: 'SAP yanıt vermiyor', text: `Yaklaşık ${lost} dakikadır.${btc}` };
    if (r.sap === 'unknown') return { tone: 'amber', title: 'Durum bilinmiyor', text: staff ? 'SAP bağlantısı doğrulanamadı.' : 'SAP bağlantısı doğrulanamadı, BTC ekibi kontrol ediyor.' };
    const full = [r.disk >= 90 && 'disk', r.mem >= 90 && 'bellek', r.cpu >= 90 && 'işlemci'].filter(Boolean).join(' ve ');
    if (full) return { tone: 'amber', title: `Çalışıyor, ${full} sınıra yakın`, text: staff ? 'Kaynak kullanımını kontrol edin.' : 'Kullanıcılarınız çalışmaya devam edebilir.' };
    if (r.env === 'PRD' && r.level !== 'ok') return { tone: 'amber', title: 'Çalışıyor, izleme verisi eksik', text: staff ? (a.silence_alert ? 'Bir süredir kayıt gelmiyor.' : `${r.backlog} kayıt sırada bekliyor.`) : a.silence_alert ? 'Bir süredir kayıt gelmiyor, BTC ekibi kontrol ediyor.' : 'Kayıtlar gecikmeli geliyor, BTC ekibi kontrol ediyor.' };
    return { tone: 'green', title: 'Sorunsuz çalışıyor', text: '' };
  }
}

import { Component, computed, inject } from '@angular/core';
import { activeUsers, dumps, jobs, liveRow, logRange, noSap, responseTimes, timeLabel, workProcesses } from '../../data/metrics';
import { fmtMin } from '../../shared/format';
import { IconComponent } from '../../shared/icon.component';
import { SeriesComponent } from '../../shared/series.component';
import { SystemPick, SystemPickComponent } from '../../shared/system-pick.component';

/** Müşteri portalı > Performans: yanıt süreleri, iş süreçleri, arka plan işleri (SM37) ve dump eğilimi (ST22) */
@Component({
  selector: 'app-portal-performance',
  standalone: true,
  imports: [SystemPickComponent, SeriesComponent, IconComponent],
  template: `
    <div class="page">
      <ui-system-pick />
      @if (p.cur(); as s) {
        @if (off()) { <p class="note amber mb-2"><ui-icon name="alert" [size]="16" /><span>SAP şu an yanıt vermediği için performans ölçülemiyor. Grafikler son ölçümde bitiyor.</span></p> }
        <div class="fcards">
          <div class="fc still" data-tone="blue"><span class="fc-l"><i></i>Aktif kullanıcı</span><span class="fc-n">{{ off() ? '—' : users().now }}</span><span class="xs muted">Son 24 saatte en yüksek {{ users().peak }}</span></div>
          <div class="fc still" data-tone="teal"><span class="fc-l"><i></i>Diyalog yanıtı</span><span class="fc-n">{{ last() ?? '—' }}@if (last()) { <small>ms</small> }</span><span class="xs muted">Son ölçüm</span></div>
          <div class="fc still" [attr.data-tone]="cancelled() ? 'red' : 'green'"><span class="fc-l"><i></i>İptal olan iş</span><span class="fc-n">{{ cancelled() }}</span><span class="xs muted">{{ span() }}</span></div>
          <div class="fc still" data-tone="violet"><span class="fc-l"><i></i>Dump</span><span class="fc-n">{{ dumpTotal() }}</span><span class="xs muted">{{ span() }}</span></div>
        </div>
        <div class="g">
          <section class="card">
            <div class="card-h"><h3>Ortalama yanıt süresi</h3></div>
            <div class="card-b"><ui-series [flow]="p.range() === 'live'" [labels]="p.labels()" [series]="resp()" unit="ms" height="250px" /></div>
          </section>
          <section class="card">
            <div class="card-h"><h3>İş süreçleri</h3><span class="grow"></span><span class="small muted">Şu an dolu olan</span></div>
            <ul class="card-b wp">
              @for (w of wps(); track w.type) {
                <li>
                  <div class="row"><b>{{ w.name }}</b><span class="mono faint">{{ w.type }}</span><span class="grow"></span><span>{{ off() ? 'Ölçüm yok' : w.busy + ' / ' + w.total }}</span></div>
                  <div class="cells" aria-hidden="true">@for (c of cells(w.total); track c) { <i [class.on]="c < w.busy"></i> }</div>
                </li>
              }
            </ul>
          </section>
          <section class="card">
            <div class="card-h"><h3>Arka plan işleri</h3><span class="grow"></span><span class="small muted">SM37, iptal olan ve uzun süren</span></div>
            <div class="tbl-wrap jb">
              <table class="dt">
                <thead><tr><th>İş</th><th>Başlangıç</th><th>Süre</th><th>Durum</th></tr></thead>
                <tbody>
                  @for (j of list(); track j.name + j.start) {
                    <tr><td><span class="t1 mono">{{ j.name }}</span><span class="t2">{{ j.note }}</span></td><td>{{ when(j.start) }}</td><td>{{ fmt(j.min) }}</td><td><span [class]="'tag sm ' + (j.state === 'iptal' ? 'red' : 'amber')">{{ j.state === 'iptal' ? 'İptal oldu' : 'Uzun sürüyor' }}</span></td></tr>
                  } @empty { <tr><td colspan="4" class="empty-s">Bu aralıkta iptal olan ya da uzun süren iş yok.</td></tr> }
                </tbody>
              </table>
            </div>
          </section>
          <section class="card">
            <div class="card-h"><h3>Dump eğilimi</h3><span class="grow"></span><span class="small muted">ST22</span></div>
            <div class="card-b"><ui-series type="bar" [labels]="dumpLabels()" [series]="dumpSeries()" unit="adet" height="220px" /></div>
          </section>
        </div>
      } @else { <section class="card"><p class="empty-s">Henüz izlenen SAP sisteminiz yok.</p></section> }
    </div>
  `,
  styles: [`
    .g { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr); gap: 18px; } @media (max-width: 1000px) { .g { grid-template-columns: minmax(0, 1fr); } }
    .fc-n small { font-size: 14px; font-weight: 500; margin-left: 4px; letter-spacing: 0; }
    .wp { list-style: none; margin: 0; display: flex; flex-direction: column; gap: 22px; } .wp b { font-weight: 600; }
    .cells { display: flex; gap: 3px; margin-top: 8px; } .cells i { flex: 1; height: 20px; border-radius: 6px; background: var(--track); } .cells i.on { background: var(--s1); }
    .jb { margin-top: 12px; max-height: 300px; overflow: auto; }
  `],
})
export class PerformancePage {
  p = inject(SystemPick);
  fmt = fmtMin;
  private s = computed(() => this.p.cur()!);
  off = computed(() => { const s = this.p.cur(); return !!s && noSap(s); });
  private rt = computed(() => responseTimes(this.s(), this.p.times(), this.p.now()));
  resp = computed(() => [{ label: 'Diyalog', data: this.rt().dialog }, { label: 'RFC', data: this.rt().rfc }, { label: 'Veritabanı', data: this.rt().db }]);
  last = computed(() => this.rt().dialog.at(-1) ?? null);
  users = computed(() => activeUsers(this.s(), this.p.now()));
  wps = computed(() => workProcesses(this.p.range() === 'live' ? liveRow(this.s(), this.p.now()) : this.s()));
  // Kayıt listeleri her canlı adımda değil, dakikada bir hesaplanır
  private minute = computed(() => Math.floor(this.p.now() / 60000) * 60000);
  span = computed(() => (this.p.range() === 'live' ? 'Son 24 saatte' : 'Seçili aralıkta'));
  list = computed(() => jobs(this.s(), this.p.range(), this.minute()));
  cancelled = computed(() => this.list().filter(j => j.state === 'iptal').length);
  private dump = computed(() => dumps(this.s(), this.p.range(), this.minute()));
  dumpTotal = computed(() => this.dump().counts.reduce((a, b) => a + b, 0));
  dumpLabels = computed(() => this.dump().times.map(t => (this.p.range() === '7d' ? new Date(t).toLocaleDateString('tr-TR', { weekday: 'short', day: 'numeric' }) : timeLabel(logRange(this.p.range()), t))));
  dumpSeries = computed(() => [{ label: 'Dump', data: this.dump().counts }]);
  cells(n: number) { return Array.from({ length: n }, (_, i) => i); }
  when(t: number) { return new Date(t).toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); }
}

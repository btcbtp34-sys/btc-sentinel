import { Component, computed, inject } from '@angular/core';
import { disks, hanaMemory, noOs, osSeries } from '../../data/metrics';
import { IconComponent } from '../../shared/icon.component';
import { SeriesComponent } from '../../shared/series.component';
import { SystemPick, SystemPickComponent } from '../../shared/system-pick.component';

/** Müşteri portalı > Kaynak Kullanımı: sunucu CPU/RAM, HANA belleği ve disk doluluğu */
@Component({
  selector: 'app-portal-resources',
  standalone: true,
  imports: [SystemPickComponent, SeriesComponent, IconComponent],
  template: `
    <div class="page">
      <ui-system-pick />
      @if (p.cur(); as s) {
        @if (off()) { <p class="note amber mb-2"><ui-icon name="alert" [size]="16" /><span>Bu sistemden şu an ölçüm gelmiyor. Grafikler son ölçümde bitiyor; BTC ekibi ilgileniyor.</span></p> }
        <div class="g">
          <section class="card">
            <div class="card-h"><h3>Sunucu CPU ve RAM</h3><span class="grow"></span>@if (!off()) { <span class="now">CPU <b>%{{ os()[0].data.at(-1) }}</b></span><span class="now">RAM <b>%{{ os()[1].data.at(-1) }}</b></span> }</div>
            <div class="card-b"><ui-series [flow]="p.range() === 'live'" [labels]="p.labels()" [series]="os()" unit="%" [max]="100" /></div>
          </section>
          <section class="card">
            <div class="card-h"><h3>HANA belleği</h3><span class="grow"></span><span class="now">Ayrılan sınır <b>{{ mem()!.limit }} GB</b></span></div>
            <div class="card-b"><ui-series [flow]="p.range() === 'live'" [labels]="p.labels()" [series]="hana()" unit="GB" /></div>
          </section>
          <section class="card wide">
            <div class="card-h"><h3>Disk doluluğu</h3><span class="grow"></span><span class="small muted">Uyarı %80, kritik %90</span></div>
            <ul class="card-b dk">
              @for (d of disk(); track d.path) {
                <li>
                  <span class="mono pth">{{ d.path }}</span>
                  <span class="trk" role="img" [attr.aria-label]="d.path + ' yüzde ' + d.pct + ' dolu'"><i [style.width.%]="d.pct" [attr.data-t]="tone(d.pct)"></i><em style="left:80%"></em><em style="left:90%"></em></span>
                  <b>%{{ d.pct }}</b><span class="small muted sz">{{ d.used }} / {{ d.total }} GB</span>
                  <span class="st">@if (tone(d.pct); as t) { <span [class]="'tag sm ' + t">{{ t === 'red' ? 'Kritik' : 'Uyarı' }}</span> }</span>
                </li>
              }
            </ul>
          </section>
        </div>
      } @else { <section class="card"><p class="empty-s">Henüz izlenen SAP sisteminiz yok.</p></section> }
    </div>
  `,
  styles: [`
    .g { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 18px; } .wide { grid-column: 1 / -1; } @media (max-width: 1000px) { .g { grid-template-columns: minmax(0, 1fr); } }
    .now { font-size: 13px; color: var(--text-2); } .now b { font-family: var(--display); font-size: 17px; font-weight: 700; color: var(--text); margin-left: 3px; }
    .dk { list-style: none; margin: 0; display: flex; flex-direction: column; gap: 16px; } .dk li { display: grid; grid-template-columns: 110px minmax(80px, 1fr) 48px 120px 64px; align-items: center; gap: 14px; } .dk b { font-weight: 600; }
    .trk { position: relative; height: 12px; border-radius: 99px; background: var(--track); } .trk i { display: block; height: 100%; border-radius: 99px; background: var(--s1); } .trk i[data-t=amber] { background: #e09a1b; } .trk i[data-t=red] { background: var(--red); }
    .trk em { position: absolute; top: -4px; bottom: -4px; width: 2px; background: var(--text-3); box-shadow: 0 0 0 1px var(--surface); }
    @media (max-width: 640px) { .dk li { grid-template-columns: 92px minmax(60px, 1fr) 44px; } .sz { display: none; } .st { display: none; } }
  `],
})
export class ResourcesPage {
  p = inject(SystemPick);
  off = computed(() => { const s = this.p.cur(); return !!s && noOs(s); });
  os = computed(() => { const o = osSeries(this.p.cur()!, this.p.times(), this.p.now()); return [{ label: 'CPU', data: o.cpu }, { label: 'RAM', data: o.ram }]; });
  mem = computed(() => { const s = this.p.cur(); return s && hanaMemory(s, this.p.times(), this.p.now()); });
  hana = computed(() => { const m = this.mem()!; return [{ label: 'Kullanılan', data: m.used }, { label: 'En yüksek', data: m.peak }, { label: 'Ayrılan sınır', data: m.used.map(() => m.limit), ref: true }]; });
  disk = computed(() => disks(this.p.cur()!));
  tone(v: number) { return v >= 90 ? 'red' : v >= 80 ? 'amber' : ''; }
}

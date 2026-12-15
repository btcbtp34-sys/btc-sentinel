import { Component, Injectable, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { OrgService } from '../data/org.service';
import { LiveService } from '../data/live.service';
import { RANGES, isLive, RangeKey, timeLabel, timesOf } from '../data/metrics';
import { LiveToggleComponent } from './live-toggle.component';
import { SentinelDataService } from '../data/sentinel-data.service';

/** Portalda seçili sistem ve zaman aralığı; Kaynak Kullanımı ile Performans arasında geçince korunur */
@Injectable({ providedIn: 'root' })
export class SystemPick {
  private data = inject(SentinelDataService);
  private org = inject(OrgService);
  private sid = signal('');
  live = inject(LiveService);
  private want = signal<RangeKey>('live');
  systems = computed(() => this.data.systemRows().filter(s => s.tenant_id === this.data.currentTenant().tenant_id));
  cur = computed(() => this.systems().find(s => s.sid === this.sid()) ?? this.systems()[0] ?? null);
  canLive = computed(() => { const s = this.cur(); return !!s && isLive(s) && s.sap === 'up'; });
  /** Ölçüm akmıyorsa canlı yerine son 24 saat gösterilir */
  range = computed<RangeKey>(() => (this.want() === 'live' && !this.canLive() ? '24h' : this.want()));
  setRange(k: RangeKey) { this.want.set(k); }
  now = computed(() => (this.range() === 'live' ? this.live.now() : this.org.realNow()));
  times = computed(() => timesOf(this.range(), this.now()));
  labels = computed(() => this.times().map(t => timeLabel(this.range(), t)));
  pick(sid: string) { this.sid.set(sid); }
}

@Component({
  selector: 'ui-system-pick',
  standalone: true,
  imports: [FormsModule, LiveToggleComponent],
  template: `
    <div class="seg" role="group" aria-label="SAP sistemi">
      @for (s of p.systems(); track s.sid) { <button type="button" [class.on]="p.cur().sid === s.sid" [attr.aria-pressed]="p.cur().sid === s.sid" (click)="p.pick(s.sid)"><span class="mono">{{ s.sid }}</span> <span class="env">{{ s.env }}</span></button> }
    </div>
    <span class="grow"></span>
    <span class="xs faint">Örnek veri</span>
    @if (p.range() === 'live') { <ui-live-toggle /> }
    <div class="rng" role="group" aria-label="Zaman aralığı">
      @for (r of ranges; track r.key) { <button type="button" [class.on]="p.range() === r.key" [attr.aria-pressed]="p.range() === r.key" [disabled]="r.key === 'live' && !p.canLive()" (click)="p.setRange(r.key)">{{ r.label }}</button> }
    </div>
  `,
  styles: [`
    :host { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; margin-bottom: 18px; } .grow { flex: 1; } .env { font-size: 12px; opacity: .75; font-weight: 500; }
    .rng { display: inline-flex; padding: 4px; gap: 2px; border-radius: var(--pill); background: var(--surface); border: 1px solid var(--line); }
    .rng button { height: 30px; padding: 0 14px; border: 0; border-radius: var(--pill); background: none; font: inherit; font-size: 13px; font-weight: 500; color: var(--text-2); cursor: pointer; }
    .rng button:disabled { opacity: .45; cursor: default; } .rng button:hover { background: var(--surface-2); } .rng button.on { background: var(--acc-soft); color: var(--acc-text); font-weight: 600; }
  `],
})
export class SystemPickComponent { p = inject(SystemPick); ranges = RANGES; }

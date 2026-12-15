import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { SentinelDataService } from '../../data/sentinel-data.service';
import { IconComponent } from '../../shared/icon.component';

type Tab = 'kural' | 'bilgi' | 'tekil';
const TABS: Tab[] = ['kural', 'bilgi', 'tekil'];

/** Backoffice > Sistem ayarları (ortak liste kalıbı): özet satırı + tek kart (sekme düğmeleri + arama) + tam genişlik liste.
 *  ?sekme= ile sekme seçilebilir. */
@Component({
  selector: 'app-admin',
  standalone: true,
  imports: [FormsModule, IconComponent],
  template: `
    <div class="page">
        <div class="fcards" role="group" aria-label="Sekme">
          @for (f of tabs; track f.key) {
            <button class="fc" [attr.data-tone]="ftTone[f.key]" [class.on]="tab() === f.key" (click)="setTab(f.key)" [attr.aria-pressed]="tab() === f.key">
              <span class="fc-l"><i></i>{{ f.label }}</span><span class="fc-n">{{ count(f.key) }}</span><span class="fc-go"></span>
            </button>
          }
        </div>
      <section class="card">
        <div class="toolbar">
          <label class="search"><ui-icon name="search" [size]="16" /><input class="input" placeholder="Ara…" aria-label="Ara" [ngModel]="q()" (ngModelChange)="q.set($event)"></label>
          @if (tab() === 'bilgi') {
            <button class="btn" (click)="data.notify('Dosya seçme penceresi (prototip).', 'info', 'Bilgi')"><ui-icon name="upload" [size]="16" /> Doküman yükle</button>
          }
          <button class="btn primary" (click)="save()"><ui-icon name="check" [size]="16" /> Değişiklikleri kaydet</button>
        </div>

        @switch (tab()) {
          <!-- UYARI KURALLARI -->
          @case ('kural') {
            <ul class="ilist">
              <li class="grp">Ne zaman uyarı verilsin?</li>
              @if (show('Bağlantı koptu agent sinyal')) {
                <li><div class="it static">
                  <span class="lvl"><span class="dot red"></span>Kritik</span>
                  <span class="body"><span class="rule">Agent <input class="input n" type="number" [(ngModel)]="r.hb"> dakika sinyal göndermezse <b>Bağlantı koptu</b> uyarısı ver.</span></span>
                </div></li>
              }
              @if (show("SAP'ye ulaşılamıyor ping yanıt")) {
                <li><div class="it static">
                  <span class="lvl"><span class="dot red"></span>Kritik</span>
                  <span class="body"><span class="rule">SAP <input class="input n" type="number" [(ngModel)]="r.ping"> kez üst üste yanıt vermezse <b>SAP'ye ulaşılamıyor</b> uyarısı ver.</span></span>
                </div></li>
              }
              @if (show('Veri akışı durdu mesai kayıt')) {
                <li><div class="it static">
                  <span class="lvl"><span class="dot amber"></span>Uyarı</span>
                  <span class="body"><span class="rule">Mesai saatinde (<input class="input t" type="time" [(ngModel)]="r.start"> – <input class="input t" type="time" [(ngModel)]="r.end">) <input class="input n" type="number" [(ngModel)]="r.silence"> dakika kayıt gelmezse <b>Veri akışı durdu</b> uyarısı ver.</span></span>
                </div></li>
              }
              @if (show('Veriler gecikmeli sıra kuyruk')) {
                <li><div class="it static">
                  <span class="lvl"><span class="dot amber"></span>Uyarı</span>
                  <span class="body"><span class="rule"><input class="input n w" type="number" [(ngModel)]="r.queue"> kayıttan fazlası sırada beklerse <b>Veriler gecikmeli</b> uyarısı ver.</span></span>
                </div></li>
              }
              <li class="grp">Uyarılar nereye gitsin?</li>
              @for (c of channels; track c.label) {
                @if (show(c.label + ' ' + c.desc)) {
                  <li><label class="it">
                    <span class="lvl"><span [class]="'dot ' + (c.on ? 'green' : 'gray')"></span>{{ c.on ? 'Açık' : 'Kapalı' }}</span>
                    <span class="body"><span class="ttl">{{ c.label }}</span><span class="meta"><span>{{ c.desc }}</span></span></span>
                    <span class="toggle"><input type="checkbox" [(ngModel)]="c.on"><span></span></span>
                  </label></li>
                }
              }
            </ul>
          }

          <!-- BİLGİ BANKASI -->
          @case ('bilgi') {
            <ul class="ilist">
              @for (d of docRows(); track d.id) {
                <li><div class="it static">
                  <span class="lvl"><span [class]="'dot ' + docTone(d.status)"></span>{{ d.status }}</span>
                  <span class="body"><span class="ttl">{{ d.title }}</span><span class="meta"><span>{{ d.source }}</span><span>{{ d.module }}</span></span></span>
                  <span class="side">{{ d.updated }}</span>
                </div></li>
              } @empty { <li class="empty-s">Aramaya uyan doküman yok.</li> }
            </ul>
          }

          <!-- TEKİLLEŞTİRME -->
          @case ('tekil') {
            <ul class="ilist">
              <li class="grp">Birleştirme kuralları</li>
              @for (d of dedupRows(); track d.id) {
                <li><div class="it static" [class.off]="!d.active">
                  <span class="lvl"><span [class]="'dot ' + (d.active ? 'green' : 'gray')"></span>{{ d.active ? 'Açık' : 'Kapalı' }}</span>
                  <span class="body"><span class="ttl">{{ d.source }}</span><span class="meta"><span>{{ d.fields.join(' + ') }}</span><span>{{ d.window_min / 60 }} sa pencere</span></span></span>
                  <span class="toggle"><input type="checkbox" [checked]="d.active" (change)="toggleRule(d.id)" [attr.aria-label]="d.source"><span></span></span>
                </div></li>
              } @empty { <li class="empty-s">Aramaya uyan kural yok.</li> }
              <li class="grp">Yok sayılan hatalar</li>
              @for (g of ignoreRows(); track g.code) {
                <li><div class="it static">
                  <span class="lvl"><span class="dot gray"></span>Yok say</span>
                  <span class="body"><span class="ttl">{{ g.reason }}</span><span class="meta"><span>{{ g.source }}</span><span class="mono">{{ g.code }}</span><span>{{ g.tenant }}</span></span></span>
                </div></li>
              } @empty { <li class="empty-s">Aramaya uyan kayıt yok.</li> }
            </ul>
          }
        }
      </section>
    </div>
  `,
  styles: [`
    .toolbar .search { width: 260px; }
    .ilist .sub { display: -webkit-box; -webkit-line-clamp: 1; -webkit-box-orient: vertical; overflow: hidden; }
    .ilist .grp { padding: 14px 20px 6px; font-size: 12px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; color: var(--text-3); background: var(--surface-2); }
    .it.static { cursor: default; }
    .it.static:hover { background: none; }
    label.it { cursor: pointer; }
    .it.off .body { opacity: .5; }
    .it .toggle { align-self: center; }
    .rule { font-size: 14.5px; line-height: 2.4; color: var(--text-2); }
    .input.n { width: 70px; text-align: center; font-weight: 600; height: 34px; display: inline-block; color: var(--text); }
    .input.w { width: 90px; } .input.t { width: 116px; height: 34px; display: inline-block; color: var(--text); }
    @media (max-width: 760px) { .toolbar .search { flex: 1; width: auto; min-width: 0; } }
  `],
})
export class AdminPage {
  ftTone: Record<string, string> = {'kural': 'peach', 'bilgi': 'violet', 'tekil': 'teal'};
  data = inject(SentinelDataService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  tabs: { key: Tab; label: string }[] = [
    { key: 'kural', label: 'Uyarı kuralları' },
    { key: 'bilgi', label: 'Bilgi bankası' },
    { key: 'tekil', label: 'Tekilleştirme' },
  ];
  private qpTab = this.route.snapshot.queryParamMap.get('sekme') as Tab | null;
  tab = signal<Tab>(this.qpTab && TABS.includes(this.qpTab) ? this.qpTab : 'kural');
  q = signal('');

  r = { hb: 3, ping: 4, start: '08:30', end: '18:30', silence: 15, queue: 250 };
  channels = [
    { label: 'E-posta', desc: 'Operasyon ekibi ve müşteri IT yöneticisi', on: true },
    { label: 'Microsoft Teams', desc: '#sentinel-alarm kanalı', on: true },
    { label: 'SMS', desc: 'Sadece acil olaylarda nöbetçiye', on: true },
    { label: 'ITSM kaydı aç', desc: 'Otomatik çağrı kaydı oluştur', on: false },
  ];

  setTab(t: Tab) {
    this.tab.set(t);
    this.q.set('');
    this.router.navigate([], { relativeTo: this.route, queryParams: { sekme: t === 'kural' ? null : t }, queryParamsHandling: 'merge', replaceUrl: true });
  }

  private norm(s: string) { return s.toLocaleLowerCase('tr'); }
  private needle = computed(() => this.norm(this.q().trim()));
  show(text: string) { const n = this.needle(); return !n || this.norm(text).includes(n); }

  docRows = computed(() => this.data.ragDocs().filter(d => this.show(`${d.title} ${d.source} ${d.module} ${d.status}`)));
  dedupRows = computed(() => this.data.dedupRules().filter(d => this.show(`${d.source} ${d.fields.join(' ')}`)));
  ignoreRows = computed(() => this.data.ignoreRules().filter(g => this.show(`${g.reason} ${g.source} ${g.code} ${g.tenant}`)));

  count(t: Tab) {
    if (t === 'kural') return 4;
    if (t === 'bilgi') return this.data.ragDocs().length;
    return this.data.dedupRules().length;
  }
  save() { this.data.notify("Ayarlar kaydedildi ve ilgili Agent'lara gönderildi.", 'success', 'Kaydedildi'); }
  docTone(s: string) { return ({ 'İndekslendi': 'green', Kuyrukta: 'amber', Hata: 'red' } as Record<string, string>)[s] ?? 'gray'; }
  toggleRule(id: string) { this.data.dedupRules.update(l => l.map(d => (d.id === id ? { ...d, active: !d.active } : d))); }
}

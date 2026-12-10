import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Tenant } from '../../data/models';
import { tenantHealth } from '../../data/plain';
import { SentinelDataService } from '../../data/sentinel-data.service';
import { IconComponent } from '../../shared/icon.component';
import { BandComponent } from '../../shared/band.component';

type Tab = 'musteri' | 'kural' | 'bilgi' | 'tekil';
const TABS: Tab[] = ['musteri', 'kural', 'bilgi', 'tekil'];

/** Yönetim (ortak liste kalıbı): özet satırı + tek kart (sekme düğmeleri + arama) + tam genişlik liste.
 *  Müşteri satırı → /merkez/yonetim/musteri/:id. ?sekme= ile sekme seçilebilir. */
@Component({
  selector: 'app-admin',
  standalone: true,
  imports: [BandComponent, FormsModule, RouterLink, IconComponent],
  template: `
    <div class="page">
      <ui-band [tone]="bandTone()" live="Yönetim · ayarlar Agent'lara gönderilir" [title]="bandTitle()" [text]="bandText()">
        <div band-side class="ftiles" role="group" aria-label="Sekme">
          @for (f of tabs; track f.key) {
            <button class="ft" [attr.data-tone]="ftTone[f.key]" [class.on]="tab() === f.key" (click)="setTab(f.key)" [attr.aria-pressed]="tab() === f.key">
              <span class="fn">{{ count(f.key) }}</span><span class="fl"><i></i>{{ f.label }}</span>
            </button>
          }
        </div>
      </ui-band>
      <section class="card">
        <div class="toolbar">
          <label class="search"><ui-icon name="search" [size]="16" /><input class="input" placeholder="Ara…" aria-label="Ara" [ngModel]="q()" (ngModelChange)="q.set($event)"></label>
          @if (tab() === 'musteri') {
            <button class="btn" (click)="data.notify('Yeni müşteri sihirbazı (prototip).', 'info', 'Bilgi')"><ui-icon name="plus" [size]="16" /> Müşteri ekle</button>
          }
          @if (tab() === 'bilgi') {
            <button class="btn" (click)="data.notify('Dosya seçme penceresi (prototip).', 'info', 'Bilgi')"><ui-icon name="upload" [size]="16" /> Doküman yükle</button>
          }
          @if (tab() !== 'musteri') { <button class="btn primary" (click)="save()"><ui-icon name="check" [size]="16" /> Değişiklikleri kaydet</button> }
        </div>

        @switch (tab()) {
          <!-- MÜŞTERİLER -->
          @case ('musteri') {
            <ul class="ilist">
              @for (t of tenantRows(); track t.tenant_id) {
                @let h = health(t);
                <li>
                  <a class="it" [routerLink]="['/merkez/yonetim/musteri', t.tenant_id]">
                    <span class="lvl"><span [class]="'dot ' + lvTone(h.level)"></span>{{ lvWord(h.level) }}</span>
                    <span class="body">
                      <span class="ttl">{{ t.short_name }}</span>
                      <span class="sub">{{ h.title }} · {{ t.company_name }}</span>
                      <span class="meta"><span>{{ t.sla_tier }}</span><span>Mesai {{ t.business_hours }}</span><span>{{ teamSize(t) }} kişilik ekip</span></span>
                    </span>
                    <span class="side mono">{{ t.sap_system_id }}</span>
                    <ui-icon name="chevronRight" [size]="16" class="faint" />
                  </a>
                </li>
              } @empty { <li class="empty-s">Aramaya uyan müşteri yok.</li> }
            </ul>
          }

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
  ftTone: Record<string, string> = {'musteri': 'blue', 'kural': 'peach', 'bilgi': 'violet', 'tekil': 'teal'};
  data = inject(SentinelDataService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  health = tenantHealth;

  tabs: { key: Tab; label: string }[] = [
    { key: 'musteri', label: 'Müşteriler' },
    { key: 'kural', label: 'Uyarı kuralları' },
    { key: 'bilgi', label: 'Bilgi bankası' },
    { key: 'tekil', label: 'Tekilleştirme' },
  ];
  private qpTab = this.route.snapshot.queryParamMap.get('sekme') as Tab | null;
  tab = signal<Tab>(this.qpTab && TABS.includes(this.qpTab) ? this.qpTab : 'musteri');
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
    this.router.navigate([], { relativeTo: this.route, queryParams: { sekme: t === 'musteri' ? null : t }, queryParamsHandling: 'merge', replaceUrl: true });
  }

  private norm(s: string) { return s.toLocaleLowerCase('tr'); }
  private needle = computed(() => this.norm(this.q().trim()));
  show(text: string) { const n = this.needle(); return !n || this.norm(text).includes(n); }

  critCount = computed(() => this.data.tenants().filter(t => tenantHealth(t).level === 'crit').length);
  onChannels() { return this.channels.filter(c => c.on).length; }
  tenantRows = computed(() => this.data.tenants().filter(t => this.show(`${t.short_name} ${t.company_name} ${t.sap_system_id} ${tenantHealth(t).title}`)));
  docRows = computed(() => this.data.ragDocs().filter(d => this.show(`${d.title} ${d.source} ${d.module} ${d.status}`)));
  dedupRows = computed(() => this.data.dedupRules().filter(d => this.show(`${d.source} ${d.fields.join(' ')}`)));
  ignoreRows = computed(() => this.data.ignoreRules().filter(g => this.show(`${g.reason} ${g.source} ${g.code} ${g.tenant}`)));

  /** Sekmeye göre bant başlığı. Kanal anahtarları sinyal değil; bu yüzden düz metot (her çizimde yeniden hesaplanır). */
  bandTitle() {
    switch (this.tab()) {
      case 'musteri': return `${this.data.tenants().length} müşteri izleniyor${this.critCount() ? `, ${this.critCount()} tanesinde sorun var` : ''}.`;
      case 'kural': return `4 uyarı kuralı, ${this.onChannels()} bildirim kanalı açık.`;
      case 'bilgi': {
        const k = this.byStatus('Kuyrukta'), h = this.byStatus('Hata');
        return `1.284 doküman, ${this.byStatus('İndekslendi')} indekslendi${k ? `, ${k} sırada` : ''}${h ? `, ${h} hatalı` : ''}.`;
      }
      default: return 'Aynı hata binlerce kez gelse de tek olay olarak görünür.';
    }
  }
  bandText = computed(() => ({
    musteri: 'Satıra tıklayarak ekip, kanal ve teknik ayarları açın.',
    kural: "Eşikleri değiştirip kaydedin; ayarlar Agent'lara gönderilir.",
    bilgi: 'Yapay zekâ analizleri bu dokümanlardan yararlanır.',
    tekil: 'Alanlar aynı ve süre penceresi içindeyse birleştirilir.',
  } as Record<Tab, string>)[this.tab()]);
  bandTone = computed(() => {
    const t = this.tab();
    if (t === 'musteri') return this.critCount() ? 'red' : this.data.tenants().some(x => tenantHealth(x).level === 'warn') ? 'amber' : 'green';
    if (t === 'bilgi') return this.byStatus('Hata') ? 'red' : this.byStatus('Kuyrukta') ? 'amber' : 'green';
    return 'green';
  });

  count(t: Tab) {
    if (t === 'musteri') return this.data.tenants().length;
    if (t === 'kural') return 4;
    if (t === 'bilgi') return this.data.ragDocs().length;
    return this.data.dedupRules().length;
  }
  hot(t: Tab) {
    if (t === 'musteri') return this.critCount() > 0;
    if (t === 'bilgi') return this.byStatus('Hata') > 0;
    return false;
  }
  teamSize(t: Tenant) {
    const s = new Set<string>();
    Object.values(t.consultants ?? {}).forEach(m => { s.add(m.primary); s.add(m.backup); });
    return s.size;
  }

  save() { this.data.notify("Ayarlar kaydedildi ve ilgili Agent'lara gönderildi.", 'success', 'Kaydedildi'); }
  lvTone(l: string) { return ({ ok: 'green', warn: 'amber', crit: 'red' } as Record<string, string>)[l]; }
  lvWord(l: string) { return ({ ok: 'Sorunsuz', warn: 'Uyarı', crit: 'Kritik' } as Record<string, string>)[l]; }
  byStatus(s: string) { return this.data.ragDocs().filter(d => d.status === s).length; }
  docTone(s: string) { return ({ 'İndekslendi': 'green', Kuyrukta: 'amber', Hata: 'red' } as Record<string, string>)[s] ?? 'gray'; }
  toggleRule(id: string) { this.data.dedupRules.update(l => l.map(d => (d.id === id ? { ...d, active: !d.active } : d))); }
}

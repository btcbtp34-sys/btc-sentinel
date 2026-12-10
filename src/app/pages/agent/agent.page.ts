import { Component, DestroyRef, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SentinelDataService } from '../../data/sentinel-data.service';
import { BandComponent } from '../../shared/band.component';

interface LogLine { t: string; lvl: 'INFO' | 'WARN' | 'ERROR' | 'OK'; msg: string; }
type St = 'ok' | 'warn' | 'crit';
const TONE: Record<St, string> = { ok: 'green', warn: 'amber', crit: 'red' };

/** Ekran 3.1 – BTC Sentinel Agent yerel durum ve tanılama konsolu (müşteri sunucusunda localhost:8085) */
@Component({
  selector: 'app-agent',
  standalone: true,
  imports: [BandComponent, FormsModule],
  template: `
    <div class="page">
      <ui-band [tone]="tone(overall())" live="Agent · {{ tenant().short_name }} · 12 gündür çalışıyor" [title]="overallTitle()" text="Müşteri sunucusundaki Agent'ın yerel durumu. Bağlantıları test edin, kuyruğu merkeze gönderin.">
        <div band-side class="b-kpis">
          <div class="gk">
            <span class="gk-l">SAP bağlantısı</span>
            <span class="gk-v w">{{ sapState() === 'ok' ? 'Çalışıyor' : 'Yanıt yok' }}</span>
            <span class="gk-f"><span class="d" [attr.data-s]="sapState()"></span>{{ sapState() === 'ok' ? (agent().sap_latency_ms ?? '–') + ' ms yanıt' : 'RFC_PING başarısız' }}</span>
          </div>
          <div class="gk">
            <span class="gk-l">Merkez bağlantısı</span>
            <span class="gk-v w">{{ coreState() === 'ok' ? 'Bağlı' : coreState() === 'warn' ? 'Yavaş' : 'Kopuk' }}</span>
            <span class="gk-f"><span class="d" [attr.data-s]="coreState()"></span>{{ coreState() === 'ok' ? 'Veriler anında gidiyor' : coreState() === 'warn' ? 'Yavaş yanıt' : 'Ulaşılamıyor' }}</span>
          </div>
          <div class="gk">
            <span class="gk-l">Yerel kuyruk</span>
            <span class="gk-v">{{ spool() }}<small>kayıt</small></span>
            <span class="gk-f"><span class="d" [attr.data-s]="spool() >= 250 ? 'warn' : 'ok'"></span>{{ spoolMb() }} MB · eşik 250</span>
          </div>
        </div>
      </ui-band>

      <div class="cols">
        <section class="card">
          @if (!data.tenantLocked()) {
            <div class="toolbar">
              <select class="select" [ngModel]="tenantId()" (ngModelChange)="switchTenant($event)" title="Prototip: farklı müşterinin Agent'ını görüntüle" aria-label="Müşteri">
                @for (t of data.tenants(); track t.tenant_id) { <option [value]="t.tenant_id">{{ t.short_name }}</option> }
              </select>
            </div>
          }
          <ul class="ilist">
            <li><div class="it static">
              <span class="lvl"><span [class]="'dot ' + tone(sapState())"></span>{{ sapState() === 'ok' ? 'Çalışıyor' : 'Yanıt yok' }}</span>
              <span class="body"><span class="ttl">SAP bağlantısı</span><span class="sub">{{ sapState() === 'ok' ? 'Yanıt süresi ' + (agent().sap_latency_ms ?? '–') + ' ms' : 'SAP sistemi yanıt vermiyor' }}</span></span>
              <button class="btn sm" [disabled]="busy()" (click)="testSap()">Test et</button>
            </div></li>
            <li><div class="it static">
              <span class="lvl"><span [class]="'dot ' + tone(coreState())"></span>{{ coreState() === 'ok' ? 'Bağlı' : coreState() === 'warn' ? 'Yavaş' : 'Kopuk' }}</span>
              <span class="body"><span class="ttl">Merkez bağlantısı</span><span class="sub">{{ coreState() === 'ok' ? 'Veriler anında gidiyor' : coreState() === 'warn' ? 'Merkez yavaş yanıt veriyor' : 'Merkeze ulaşılamıyor' }}</span></span>
              <button class="btn sm" [disabled]="busy()" (click)="testCore()">Test et</button>
            </div></li>
            <li><div class="it static">
              <span class="lvl"><span [class]="'dot ' + (spool() >= 250 ? 'amber' : 'green')"></span>{{ spool() ? spool() + ' kayıt' : 'Boş' }}</span>
              <span class="body"><span class="ttl">Yerel kuyruk</span><span class="sub">Son gönderim {{ lastFlush() }}</span><span class="meta">{{ spoolMb() }} MB · uyarı eşiği 250 kayıt</span></span>
              <button class="btn sm primary" [disabled]="flushing() || spool() === 0" (click)="flush()">{{ flushing() ? 'Gönderiliyor…' : 'Şimdi gönder' }}</button>
            </div></li>
          </ul>

          <details class="more">
            <summary>Bağlantı ayarları</summary>
            <div class="in cfg">
              <div class="two">
                <div class="field"><label>Bağlantı tipi</label><select class="select"><option>RFC (SAP NCo 3.1)</option><option>OData Health</option></select></div>
                <div class="field"><label>SAP sunucusu</label><input class="input mono" value="sapprd-app01.local"></div>
                <div class="field"><label>Sistem no / client</label><input class="input mono" value="00 / 100"></div>
                <div class="field"><label>RFC kullanıcısı</label><input class="input mono" value="RFC_SENTINEL"></div>
              </div>
              <div class="field"><label>Merkez adresi</label><input class="input mono" value="https://ingest.sentinel.btc.com.tr/v1"></div>
              <div class="two">
                <div class="field"><label>Tenant ID</label><input class="input mono ro" [value]="tenant().tenant_id" readonly></div>
                <div class="field"><label>API anahtarı</label><input class="input mono ro" [value]="tenant().api_key_masked" readonly></div>
              </div>
              <div class="small faint">{{ agent().agent_id }} · sürüm {{ agent().agent_version }} · {{ tenant().sap_system_id }}</div>
              <div><button class="btn sm" (click)="data.notify('Ayarlar kaydedildi, Agent yeniden başlatıldı.', 'success', 'Kaydedildi')">Kaydet ve yeniden başlat</button></div>
            </div>
          </details>
        </section>

        <section class="card logcard">
          <div class="card-h"><h3 class="grow">Canlı kayıt</h3>
            <button class="btn sm ghost" (click)="logs.set([])">Temizle</button></div>
          <div class="log" #log>
            @for (l of logs(); track $index) {
              <div class="ln"><span class="t">{{ l.t }}</span><span [class]="'lv ' + l.lvl">{{ l.lvl }}</span><span class="m">{{ l.msg }}</span></div>
            } @empty { <div class="faint">Kayıt yok. Bir test çalıştırın.</div> }
            @if (busy()) { <div class="cursor">▌</div> }
          </div>
        </section>
      </div>
    </div>
  `,
  styles: [`
    .b-kpis { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
    .gk { display: flex; flex-direction: column; gap: 6px; padding: 16px 16px 14px; border-radius: 20px; color: #fff; text-decoration: none;
      background: linear-gradient(180deg, rgba(255,255,255,.14), rgba(255,255,255,.06)); border: 1px solid rgba(255,255,255,.18);
      box-shadow: inset 0 1px 0 rgba(255,255,255,.22); backdrop-filter: blur(10px); min-width: 0; }
    .gk-l { font-size: 12.5px; color: rgba(255,255,255,.72); font-weight: 500; }
    .gk-v { font-family: var(--display); font-size: 34px; font-weight: 700; letter-spacing: -.03em; line-height: 1; font-variant-numeric: tabular-nums; }
    .gk-v.w { font-size: 24px; letter-spacing: -.015em; line-height: 1.15; }
    .gk-v small { font-size: 14px; font-weight: 600; margin-left: 5px; color: rgba(255,255,255,.7); letter-spacing: 0; }
    .gk-f { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: rgba(255,255,255,.72); }
    .gk-f .d { width: 7px; height: 7px; border-radius: 50%; background: #4ade80; flex: none; }
    .gk-f .d[data-s=warn] { background: #fbbf24; } .gk-f .d[data-s=crit] { background: #f87171; }
    @media (max-width: 640px) { .b-kpis { grid-template-columns: minmax(0, 1fr); } }
    .cols { display: grid; gap: 16px; grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr); align-items: start; }
    .it.static { cursor: default; align-items: center; }
    .it.static:hover { background: none; }
    .it .lvl { width: 92px; }
    .cfg { display: flex; flex-direction: column; gap: 12px; }
    .cfg .two { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 10px; }
    .cfg .input.mono { font-size: 12.5px; }
    .ro { background: var(--surface-2); color: var(--text-2); }

    .logcard { display: flex; flex-direction: column; }
    .log { min-height: 380px; max-height: 520px; overflow: auto; background: var(--surface-2); border: 1px solid var(--line); color: var(--text); font-family: var(--mono); font-size: 12px; line-height: 1.7; padding: 12px 14px; margin: 14px 18px 18px; border-radius: var(--r-md); }
    .ln { display: grid; grid-template-columns: auto 50px minmax(0, 1fr); column-gap: 10px; padding: 2px 0; border-bottom: 1px solid #edf0f5; }
    .ln:last-child { border-bottom: 0; }
    .log .t { color: var(--text-3); }
    .m { word-break: break-word; }
    .lv { font-weight: 600; }
    .lv.INFO { color: var(--navy-3); } .lv.WARN { color: var(--amber-text); } .lv.ERROR { color: var(--red-text); } .lv.OK { color: var(--green-text); }
    .cursor { animation: blink 1s infinite; color: var(--navy); } @keyframes blink { 50% { opacity: 0; } }

    @media (max-width: 1100px) { .cols { grid-template-columns: minmax(0, 1fr); } }
  `],
})
export class AgentPage {
  data = inject(SentinelDataService);
  private logEl = viewChild<ElementRef<HTMLElement>>('log');

  tenantId = signal(this.data.tenantLocked() ? this.data.currentTenantId() : 'TNT-1002');
  tenant = computed(() => this.data.tenantById(this.tenantId())!);
  agent = computed(() => this.tenant().agent_health);
  spool = signal(0);
  spoolMb = signal(0);
  lastFlush = signal('');
  flushing = signal(false);
  busy = signal(false);
  logs = signal<LogLine[]>([]);

  tone = (s: St) => TONE[s];
  sapState = computed<St>(() => (this.agent().sap_rfc_ping === 'OK' ? 'ok' : 'crit'));
  coreState = computed<St>(() => ({ ONLINE: 'ok', WARNING: this.spool() > 0 ? 'warn' : 'ok', OFFLINE: 'crit' } as const)[this.agent().status]);
  overallTitle = computed(() => ({ ok: 'Tüm bağlantılar sağlıklı.', warn: 'Veriler merkeze gecikmeli gidiyor.', crit: 'Kritik bağlantı hatası.' } as Record<St, string>)[this.overall()]);
  overall = computed<St>(() => (this.sapState() === 'crit' || this.coreState() === 'crit' ? 'crit' : this.coreState() === 'warn' || this.spool() >= 250 ? 'warn' : 'ok'));

  constructor() {
    this.switchTenant(this.tenantId());
    const id = setInterval(() => this.background(), 5000);
    inject(DestroyRef).onDestroy(() => clearInterval(id));
  }

  switchTenant(id: string) {
    this.tenantId.set(id);
    const a = this.agent();
    this.spool.set(a.sqlite_spool_count);
    this.spoolMb.set(a.sqlite_spool_mb);
    this.lastFlush.set(a.last_data_flow + ' (bugün)');
    this.logs.set([
      { t: '17:14:02', lvl: 'INFO', msg: 'Dispatcher: 48 kayıt alındı (ST22: 3, IDOC: 41, SM21: 4)' },
      { t: '17:14:03', lvl: a.status === 'ONLINE' ? 'OK' : 'WARN', msg: a.status === 'ONLINE' ? 'POST /v1/events → 202 Accepted (112 ms)' : 'POST /v1/events → zaman aşımı 5000 ms, kayıtlar yerel kuyruğa yazıldı' },
      { t: '17:15:00', lvl: a.sap_rfc_ping === 'OK' ? 'OK' : 'ERROR', msg: a.sap_rfc_ping === 'OK' ? `RFC_PING → OK (${a.sap_latency_ms ?? '–'} ms)` : 'RFC_PING → RFC_COMMUNICATION_FAILURE (partner not reached)' },
      { t: '17:15:01', lvl: 'INFO', msg: `Heartbeat → {tenant_id:"${id}", sap_up:${a.sap_rfc_ping === 'OK'}, local_queue_size:${a.sqlite_spool_count}}` },
    ]);
  }

  flush() {
    this.flushing.set(true);
    this.log('INFO', `Manuel gönderim başlatıldı: ${this.spool()} kayıt`);
    const step = () => {
      const n = Math.min(this.spool(), 64);
      this.spool.update(s => s - n);
      this.spoolMb.update(m => Math.max(0.2, +(m - n * 0.045).toFixed(1)));
      this.log('OK', `Paket gönderildi: ${n} kayıt → 202 Accepted`);
      if (this.spool() > 0) setTimeout(step, 450);
      else {
        this.flushing.set(false);
        this.lastFlush.set(this.data.now() + ' (az önce)');
        this.log('OK', 'Kuyruk boşaltıldı. spool.db VACUUM tamamlandı.');
        this.data.notify('Yerel kuyruk merkeze gönderildi.', 'success', 'Gönderildi');
      }
    };
    setTimeout(step, 400);
  }

  testSap() {
    const ok = this.agent().sap_rfc_ping === 'OK';
    this.run([
      ['INFO', 'SAP NCo bağlantısı açılıyor: sapprd-app01.local / 00 / 100 (RFC_SENTINEL)'],
      ['INFO', 'RFC_PING çağrılıyor…'],
      ok ? ['OK', `RFC_PING başarılı (${this.agent().sap_latency_ms ?? '–'} ms)`] : ['ERROR', 'RFC_COMMUNICATION_FAILURE: partner sapprd-app01:3300 not reached'],
      ok ? ['OK', 'Z_SENTINEL_READ_QUEUE yetki kontrolü: S_RFC OK'] : ['WARN', 'HTTP /sap/public/ping → 503 Service Unavailable'],
      ok ? ['OK', 'SAP bağlantı testi BAŞARILI'] : ['ERROR', 'SAP bağlantı testi BAŞARISIZ – Basis ekibine yerel alarm gönderildi'],
    ]);
  }

  testCore() {
    const st = this.agent().status;
    this.run([
      ['INFO', 'DNS: ingest.sentinel.btc.com.tr → 185.12.44.20'],
      ['INFO', 'TLS 1.3 el sıkışması (mTLS istemci sertifikası: CN=' + this.agent().agent_id + ')'],
      st === 'OFFLINE' ? ['ERROR', 'Bağlantı zaman aşımı (10 sn) – firewall / VPN kontrol edin'] : ['OK', 'Sertifika doğrulandı'],
      st === 'OFFLINE' ? ['WARN', 'Kayıtlar yerel kuyrukta tutulmaya devam edecek'] : ['OK', `POST /v1/heartbeat → 200 OK (${st === 'WARNING' ? '1.840' : '96'} ms)`],
      st === 'OFFLINE' ? ['ERROR', 'Merkez testi BAŞARISIZ'] : ['OK', 'Merkez testi BAŞARILI'],
    ]);
  }

  private run(lines: [LogLine['lvl'], string][]) {
    this.busy.set(true);
    lines.forEach(([lvl, msg], i) => setTimeout(() => {
      this.log(lvl, msg);
      if (i === lines.length - 1) this.busy.set(false);
    }, 500 * (i + 1)));
  }

  private background() {
    if (this.busy() || this.flushing()) return;
    const a = this.agent();
    this.log(a.sap_rfc_ping === 'OK' ? 'OK' : 'ERROR', a.sap_rfc_ping === 'OK' ? `RFC_PING → OK (${(a.sap_latency_ms ?? 20) + Math.round(Math.random() * 6)} ms)` : 'RFC_PING → yanıt yok');
  }

  private log(lvl: LogLine['lvl'], msg: string) {
    const d = new Date();
    const t = [d.getHours(), d.getMinutes(), d.getSeconds()].map(x => String(x).padStart(2, '0')).join(':');
    this.logs.update(l => [...l.slice(-200), { t, lvl, msg }]);
    setTimeout(() => { const el = this.logEl()?.nativeElement; if (el) el.scrollTop = el.scrollHeight; });
  }
}

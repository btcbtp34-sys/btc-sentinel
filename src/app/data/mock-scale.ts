import type { Alert, Incident, SapModule, Severity, SourceType, Tenant } from './models';
import type { PastCase, SolmanAlert, SolmanCategory, SolmanMoType } from './solman';
import type { Env, SapSystem } from './systems';

/* =========================================================================
   Ölçek verisi: ekranlar gerçek yükle (50 müşteri, 150 SAP sistemi) görünsün
   diye üretilen ÖRNEK müşteri, sistem, alarm ve olaylar. Adlar uydurmadır.
   Üretim sabittir: her açılışta aynı veri gelir.
   ========================================================================= */

/** 0..1 arası, girdiye bağlı sabit sayı */
const rnd = (n: number) => { const x = Math.sin(n * 12.9898) * 43758.5453; return x - Math.floor(x); };
const between = (n: number, a: number, b: number) => Math.round(a + rnd(n) * (b - a));

/* ---------- Alarm türleri ---------- */

interface Def {
  source: string; title: string; text: string; sev: Severity; module: SapModule; cat: SolmanCategory; type: SolmanMoType;
  conf: number; steps: string[]; past: PastCase[];
}
const past = (id: string, when: string, who: string, similarity: number, fix: string, took: string): PastCase => ({ id, when, who, similarity, fix, took });

export const SCALE_DEFS: Record<string, Def> = {
  'Host not available': {
    source: 'SolMan', title: 'Sunucu erişilemiyor', text: 'Sunucu ağdan yanıt vermiyor. Üzerindeki SAP örnekleri de bu yüzden erişilemiyor.', sev: 'P1', module: 'BASIS', cat: 'Availability', type: 'Host (Server)',
    conf: 86, steps: ['Sunucuya ağdan erişimi doğrulayın.', 'Sunucu kapalıysa veritabanı ve SAP örneklerini sırayla açın.'], past: [],
  },
  'Agent Heartbeat Missing': {
    source: 'Sentinel Agent', title: 'Agent sinyali kesildi', text: 'Müşteri sunucusundaki Agent 3 periyottur sinyal göndermiyor. Kayıtlar müşteri tarafında bekliyor olabilir.', sev: 'P1', module: 'BASIS', cat: 'Availability', type: 'Host (Server)',
    conf: 83, steps: ['Agent servisinin çalıştığını sunucudan kontrol edin.', 'Merkeze giden 443 portunu ve VPN bağlantısını doğrulayın.', 'Servisi yeniden başlatın, kuyruğun boşaldığını izleyin.'],
    past: [past('ALM-2026-0405', '18.11.2026', 'Hasan Koçak', 88, 'Proxy parolası değişmişti; Agent ayarı güncellenip servis yeniden başlatıldı.', '25 dk')],
  },
  'High Number of ABAP Short Dumps': {
    source: 'ST22', title: 'ABAP short dump sayısı arttı', text: 'Son bir saatte aynı programdan gelen short dump sayısı eşiği aştı.', sev: 'P2', module: 'ABAP', cat: 'Exceptions', type: 'Technical Instance',
    conf: 80, steps: ["ST22'de son dump'ları hata türüne göre gruplayın.", "Dump'ı üreten programı ve son transportları kontrol edin."], past: [],
  },
  'Critical Job Cancelled': {
    source: 'SM37', title: 'Kritik iş iptal oldu', text: 'Kritik listesindeki arka plan işi tamamlanmadan iptal oldu. Sonraki iş adımları bekliyor.', sev: 'P2', module: 'BASIS', cat: 'Exceptions', type: 'Technical Instance',
    conf: 87, steps: ["SM37'de iş günlüğünü açıp hata mesajını okuyun.", 'Varyant, yetki ve kilit sorunu olup olmadığını kontrol edin.', 'Nedeni giderip işi elle yeniden başlatın.'],
    past: [past('ALM-2026-0411', '20.11.2026', 'Mert Arslan', 90, "İş kullanıcısının parolası kilitlenmişti; SU01'den açılıp iş yeniden başlatıldı.", '15 dk')],
  },
  'RFC Destination Unavailable': {
    source: 'SM59', title: 'RFC hedefi erişilemiyor', text: 'RFC bağlantı testi başarısız. Bu hedefi kullanan arayüzler kuyrukta bekliyor.', sev: 'P2', module: 'BASIS', cat: 'Availability', type: 'Technical Instance',
    conf: 84, steps: ["SM59'da bağlantı ve yetki testini çalıştırın.", 'Hedef sistemin ve SAP Gateway portunun açık olduğunu doğrulayın.', 'Düzelince SM58 / SMQ1 kuyruklarını yeniden işleyin.'],
    past: [past('ALM-2026-0396', '12.11.2026', 'Mert Arslan', 85, 'Güvenlik duvarında 33xx portu kapanmıştı; kural geri açıldı.', '40 dk')],
  },
  'Disk Utilization High': {
    source: 'ST06', title: 'Disk kullanımı yüksek', text: 'Sunucuda bir dizinin doluluğu %85 eşiğini geçti.', sev: 'P2', module: 'BASIS', cat: 'Performance', type: 'Host (Server)',
    conf: 92, steps: ["ST06'da hızla büyüyen dizini bulun.", 'Eski trace ve log dosyalarını temizleyin ya da arşivleyin.', 'Büyüme sürüyorsa dizini genişletin.'],
    past: [past('ALM-2026-0417', '23.11.2026', 'Hasan Koçak', 91, 'Eski work process izleri silindi, log döndürme açıldı.', '20 dk')],
  },
  'Status of Most Recent Log Backups': {
    source: 'HANA Cockpit', title: 'Log yedekleri alınamıyor', text: 'Son HANA log yedekleri başarısız. Log alanı dolmadan çözülmeli.', sev: 'P2', module: 'BASIS', cat: 'Exceptions', type: 'Database',
    conf: 89, steps: ['HANA Cockpit yedek kataloğunda hata mesajını okuyun.', 'Yedek hedefinin erişilebilir ve boş alanı olduğunu doğrulayın.'], past: [],
  },
  'Certificate Expiring': {
    source: 'STRUST', title: 'Sertifika süresi doluyor', text: 'SSL sertifikasının süresi 7 günden az kaldı. Yenilenmezse web servisleri ve Fiori durur.', sev: 'P3', module: 'BASIS', cat: 'Exceptions', type: 'Technical Instance',
    conf: 95, steps: ["STRUST'ta süresi dolan sertifikayı belirleyin.", 'Yeni sertifikayı alıp yükleyin.', "SMICM'den ICM'i yeniden başlatın."],
    past: [past('ALM-2026-0384', '05.11.2026', 'Hasan Koçak', 94, "Yeni sertifika STRUST'a yüklendi, ICM yeniden başlatıldı.", '30 dk')],
  },
};

/* ---------- Müşteriler ---------- */

const NAMES: [string, string][] = [
  ['Bereket Tekstil', 'Tekstil'], ['Yıldızeli Kimya', 'Kimya'], ['Boğaziçi Perakende', 'Mağazacılık'], ['Hilal Tekstil', 'Tekstil'], ['Delta Çimento', 'Çimento'],
  ['Atlas Madencilik', 'Madencilik'], ['Orion İlaç', 'İlaç'], ['Nova Elektronik', 'Elektronik'], ['Helix Havacılık', 'Havacılık'], ['Meridyen Kağıt', 'Kağıt'],
  ['Kobalt Endüstri', 'Makine'], ['Yeşilova Süt', 'Süt Ürünleri'], ['Zenit Makine', 'Makine'], ['Akila Medikal', 'Medikal'], ['İris Kozmetik', 'Kozmetik'],
  ['Neksus Dağıtım', 'Dağıtım'], ['Rota İnşaat', 'İnşaat'], ['Vega Denizcilik', 'Denizcilik'], ['Liman Hizmetleri Batı', 'Liman İşletmeciliği'], ['Deniz Feneri Enerji', 'Enerji'],
  ['Alpin Ticaret', 'Dış Ticaret'], ['Toros Gübre', 'Tarım Kimyası'], ['Kapadokya Seramik', 'Seramik'], ['Marvel Cam', 'Cam'], ['Palandöken Un', 'Gıda'],
  ['Çınar Mobilya', 'Mobilya'], ['Güneybatı Ambalaj', 'Ambalaj'], ['Kuzey Boru', 'Çelik Boru'], ['Safir Otel Grubu', 'Turizm'], ['Doruk Beyaz Eşya', 'Dayanıklı Tüketim'],
  ['Pera Yayıncılık', 'Yayıncılık'], ['Ihlara Tarım', 'Tarım'], ['Mavi Hat Taşımacılık', 'Taşımacılık'], ['Efes Kablo Sanayi', 'Kablo'], ['Kartal Döküm', 'Döküm'],
  ['Lidya Kuyumculuk', 'Kuyumculuk'], ['Sancak Savunma', 'Savunma'], ['Truva Plastik', 'Plastik'], ['Uludağ Su', 'İçecek'], ['Harran Pamuk', 'Pamuk'],
  ['Kervan Lojistik', 'Lojistik'], ['Bozkır Enerji', 'Enerji'], ['Likya Zeytincilik', 'Zeytinyağı'], ['Simurg Yazılım', 'Bilişim'], ['Göksu Hidrolik', 'Hidrolik'],
];
const PRODUCTS: [string, string][] = [['S/4HANA 2023', 'S/4HANA 2023 FPS01'], ['S/4HANA 2022', 'S/4HANA 2022 FPS02'], ['ECC 6.0', 'ECC 6.0 EHP8'], ['S/4HANA 2021', 'S/4HANA 2021 FPS03']];
const TIERS = ['7/24 Kritik Destek', 'Mesai İçi + Kritik P1', 'Mesai İçi Standart'];
const DAYS = ['27 Kas', '28 Kas', '29 Kas', '30 Kas', '01 Ara', '02 Ara', '03 Ara'];
const tid = (i: number) => `TNT-${1006 + i}`;
const sidOf = (i: number, env: Env) => 'BCDEFGHIJ'[Math.floor(i / 20)] + 'ABCDEFGHIJKLMNOPQRST'[i % 20] + env[0];
const slug = (s: string) => s.toLocaleLowerCase('tr').replace(/[ıİ]/g, 'i').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ş/g, 's').replace(/ö/g, 'o').replace(/ç/g, 'c').replace(/[^a-z]+/g, '-');

/** Sorunlu müşteriler: 0 = SAP yanıt vermiyor, 7 = Agent kopuk, SILENT = veri akışı durdu, SLOW = kuyruk birikti */
const SAP_DOWN = 0, AGENT_OFF = 7;
const SILENT = [3, 18], SLOW = [2, 11, 24, 33];

export const SCALE_TENANTS: Tenant[] = NAMES.map(([short, sector], i) => {
  const basis = i % 2 ? ['Mert Arslan', 'Hasan Koçak'] : ['Hasan Koçak', 'Mert Arslan'];
  const down = i === SAP_DOWN, off = i === AGENT_OFF, silent = SILENT.includes(i), slow = SLOW.includes(i);
  const raw = between(i + 1, 600, 4200), uniq = between(i + 60, 2, 12);
  return {
    tenant_id: tid(i), company_name: short.toLocaleLowerCase('tr').includes(sector.toLocaleLowerCase('tr')) ? `${short} San. ve Tic. A.Ş.` : `${short} ${sector} A.Ş.`, short_name: short,
    sap_system_id: `${sidOf(i, 'PRD')} (${PRODUCTS[i % 4][1]})`, sla_tier: TIERS[i % 3], business_hours: '08:30 - 18:00', api_key_masked: `sk_live_${(4096 + i * 977).toString(16)}••••••••${(8192 + i * 613).toString(16)}`,
    consultants: {
      FI: { primary: i % 2 ? 'Selin Yıldız' : 'Erkan Aktürk', backup: i % 2 ? 'Erkan Aktürk' : 'Selin Yıldız' },
      MM: { primary: i % 2 ? 'Onur Çelik' : 'Şevval Kaya', backup: 'Ayşe Polat' },
      BASIS: { primary: basis[0], backup: basis[1] },
    },
    agent_health: {
      agent_id: `AGT-${sidOf(i, 'PRD')}-01`, agent_version: i % 5 ? '1.4.2' : '1.4.1', status: off ? 'OFFLINE' : slow || down ? 'WARNING' : 'ONLINE',
      last_heartbeat: '2026-12-03T17:19:40Z', heartbeat_age_sec: off ? 420 : slow ? 150 : between(i + 9, 5, 40),
      sap_rfc_ping: down ? 'FAIL' : 'OK', sap_latency_ms: down || off ? null : between(i + 20, 14, 70),
      sqlite_spool_count: slow ? between(i + 30, 255, 410) : down ? 18 : 0, sqlite_spool_mb: slow ? 12.4 : 0.3,
      last_data_flow: silent ? '16:57:20' : '17:19:30', silence_alert: silent,
    },
    kpi_summary: {
      raw_logs_24h: raw, deduplicated_incidents_24h: uniq, noise_reduction_pct: 99.5, open_p1_p2: 0, open_p1_p2_delta_pct: 0,
      sla_compliance_pct: between(i + 40, 945, 995) / 10, avg_resolution_min: between(i + 50, 30, 65),
    },
    trend_7d: DAYS.map((day, d) => { const w = d === 2 || d === 3 ? .35 : .85 + rnd(i * 7 + d) * .3; return { day, raw: Math.round(raw * w), unique: Math.max(1, Math.round(uniq * w)) }; }),
    module_stats: [{ module: 'FI', open: i % 3, resolved: between(i + 70, 4, 20) }, { module: 'MM', open: i % 2, resolved: between(i + 80, 4, 24) }, { module: 'BASIS', open: 1, resolved: between(i + 90, 2, 12) }],
    top_tcodes: [],
  };
});

export const SCALE_ALERTS: Alert[] = [
  { id: 'ALR-9020', time: '17:18', tenant_id: tid(SAP_DOWN), tenant_name: NAMES[SAP_DOWN][0], level: 'critical', layer: 'Agent → SAP', message: 'SAP RFC_PING 4/4 başarısız. SAP sistemi erişilemiyor.' },
  { id: 'ALR-9019', time: '17:13', tenant_id: tid(AGENT_OFF), tenant_name: NAMES[AGENT_OFF][0], level: 'critical', layer: 'Core → Agent', message: 'Agent heartbeat kesildi (7 dakika). Yerel tampon devrede olabilir.' },
  ...SILENT.map((i, n): Alert => ({ id: `ALR-90${16 + n}`, time: '17:15', tenant_id: tid(i), tenant_name: NAMES[i][0], level: 'warning', layer: 'Sessizlik', message: 'Mesai saatinde 21 dakikadır sıfır kayıt akışı.' })),
];

/* ---------- Alarmlar ---------- */

const PRD_KINDS = ['High Number of ABAP Short Dumps', 'Critical Job Cancelled', 'RFC Destination Unavailable', 'Disk Utilization High', 'Status of Most Recent Log Backups', 'Certificate Expiring'];
const TEST_KINDS = ['Critical Job Cancelled', 'Host not available', 'Certificate Expiring', 'High Number of ABAP Short Dumps', 'Agent Heartbeat Missing', 'Disk Utilization High', 'RFC Destination Unavailable', 'Status of Most Recent Log Backups'];
/** İlk LINKED alarm olaya bağlıdır ve danışman bekler; sonrakiler yalnızca alarmdır; en sondakiler kapanmıştır */
const LINKED = 20, OPEN = 64, CLOSED = 6;

interface Spec { n: number; ti: number; env: Env; name: string; }
const SPECS: Spec[] = Array.from({ length: OPEN + CLOSED }, (_, n) => {
  const env: Env = n < LINKED ? 'PRD' : (['QAS', 'DEV', 'PRD'] as Env[])[n % 3];
  const name = n === 0 ? 'Host not available' : n === 1 ? 'Agent Heartbeat Missing'
    : env === 'PRD' ? PRD_KINDS[(n < LINKED ? n : Math.floor(n / 3)) % PRD_KINDS.length] : TEST_KINDS[(n * 5) % TEST_KINDS.length];
  return { n, ti: (n * 7) % NAMES.length, env, name };
});
const hhmm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

export const SCALE_SOLMAN: SolmanAlert[] = SPECS.flatMap(({ n, ti, env, name }) => {
  const d = SCALE_DEFS[name], sid = sidOf(ti, env), host = `${sid.toLowerCase()}app01`;
  const start = between(n + 100, 480, 960), closed = n >= OPEN;
  const owned = n >= LINKED && n % 4 === 0, working = n >= LINKED && n % 6 === 1;
  const time = `03.12.2026 ${hhmm(start)}:12 TURKEY`;
  const base: SolmanAlert = {
    id: `SM-${3121 + n}`, tenant_id: tid(ti), tenant_name: NAMES[ti][0], sender: d.source === 'SolMan' ? `SOLMAN <solman@${slug(NAMES[ti][0])}.example>` : `BTC Sentinel Agent · ${d.source}`,
    source: d.source, env, sid, sev: env === 'PRD' ? d.sev : d.sev === 'P3' ? 'P4' : 'P3',
    name, start_time_raw: time, end_time_raw: time, managed_object: d.type === 'Host (Server)' ? host : d.type === 'Database' ? sid : `${sid}~ABAP~${host}_${sid}_00`, managed_object_type: d.type,
    rating: 'Red', category: d.cat, text_value: d.text, mail_count: between(n + 200, 1, 24), last_mail: hhmm(between(n + 300, 965, 1038)),
    sla_min: n < 2 ? 25 + n * 10 : between(n + 400, 12, 330),
    ...(n < LINKED ? { incident_id: `INC-2026-${8501 + n}` } : {}),
    ...(closed || owned || working ? { acknowledged_by: n % 5 ? 'Mert Arslan' : 'Hasan Koçak' } : {}),
    ...(working && !closed ? { in_progress: true } : {}), ...(closed ? { closed: true } : {}),
  };
  if (name !== 'Host not available') return [base];
  return [base, {
    ...base, id: `${base.id}-1`, name: 'ABAP Instance not available', managed_object: `${sid}~ABAP~${host}_${sid}_00`, managed_object_type: 'Technical Instance' as SolmanMoType,
    incident_id: undefined, parent_id: base.id, correlation_reason: `Aynı sunucuda (${host}) çalışıyor`, text_value: 'Sunucu kapalı olduğu için ABAP örneği yanıt vermiyor.',
  }];
});

/* ---------- Sistemler: alarmı olan sistemin ölçümü de alarmla tutarlıdır ---------- */

export const SCALE_SYSTEMS: SapSystem[] = NAMES.flatMap((_, i) => (['PRD', 'QAS', 'DEV'] as Env[]).map((env, e): SapSystem => {
  const has = (name: string) => SPECS.some(s => s.n < OPEN && s.ti === i && s.env === env && s.name === name);
  const k = i * 3 + e;
  const down = has('Host not available');
  return {
    tenant_id: tid(i), sid: sidOf(i, env), env, product: PRODUCTS[i % 4][0],
    cpu: down ? 0 : between(k + 500, env === 'PRD' ? 35 : 12, env === 'PRD' ? 82 : 60), mem: down ? 0 : between(k + 700, env === 'PRD' ? 45 : 25, env === 'PRD' ? 84 : 65),
    disk: has('Disk Utilization High') ? between(k + 900, 90, 96) : between(k + 900, 28, 80),
    ...(env !== 'PRD' && down ? { sap: 'down' as const } : {}), ...(env !== 'PRD' && has('Agent Heartbeat Missing') ? { agent: 'OFFLINE' as const } : {}),
  };
}));

/* ---------- Olaylar (atama bekleyen) ---------- */

export const SCALE_INCIDENTS: Incident[] = SCALE_SOLMAN.filter(a => a.incident_id).map((a, n) => {
  const d = SCALE_DEFS[a.name], t = SCALE_TENANTS.find(x => x.tenant_id === a.tenant_id)!;
  const at = a.start_time_raw.slice(11, 16), sev = a.sev!;
  return {
    incident_id: a.incident_id!, tenant_id: a.tenant_id, tenant_name: t.company_name, fingerprint_hash: `sha256:${(0xa1b2c3 + n * 70001).toString(16)}`,
    severity: sev, priority_score: ({ P1: 90, P2: 68, P3: 40, P4: 20 })[sev] - (n % 9), status: 'AI_TRIAGED', status_label: 'Danışman Onayında',
    source_type: d.source as SourceType, module: d.module, tcode: /^S[MT]/.test(d.source) ? d.source.slice(0, 6) : '-', short_title: d.title, friendly_description: d.text,
    occurrence_count: a.mail_count, affected_users: between(n + 1200, 1, 40), first_seen_at: `2026-12-03T${at}:00Z`, last_seen_at: `2026-12-03T${a.last_mail}:00Z`, sla_remaining_minutes: a.sla_min!,
    assigned_consultant: { name: t.consultants['BASIS'].primary, role: 'Basis Uzmanı', active_tickets: 2 }, itsm_ticket: `SMAM-${44120 + n}`,
    general_info: { 'Etkilenen Sistem': `${a.sid} / PRD`, 'Kaynak': d.source }, sap_technical: { 'Sistem': a.sid!, 'Nesne': a.managed_object, 'Kaynak': d.source }, call_stack: [],
    ai_analysis: {
      confidence_score: d.conf, predicted_module: d.module, error_type: 'Altyapı', root_cause_summary: d.text, suggested_objects: [d.source], self_service_possible: false, key_user_self_service: d.steps,
      rag_matches: d.past.map(p => ({ similar_ticket_id: p.id, tenant_label: 'Anonim müşteri', similarity_pct: p.similarity, resolution_note: p.fix })),
    },
    timeline: [
      { time: at, actor: 'BTC Sentinel Core', action: `${a.id} alarmından olay açıldı (${d.source}).`, kind: 'system' },
      { time: at, actor: 'AI Triage Agent', action: `${d.title}: ${d.module} (%${d.conf} güven). Danışman ataması bekleniyor.`, kind: 'ai' },
    ],
  };
});

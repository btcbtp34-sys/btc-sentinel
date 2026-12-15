import { Incident, Severity } from './models';
import { SCALE_DEFS, SCALE_SOLMAN } from './mock-scale';
import { Env, prdSid } from './systems';

/* =========================================================================
   SAP Solution Manager (SolMan) e-posta alarmları
   Müşterinin SolMan'i (MAI) alarmları e-postayla gönderir. BTC Sentinel bu
   e-postaları okur, alanları ayrıştırır, aynı alarmı tek kayıtta toplar ve
   birbirine bağlı alarmları kök nedenin altında gruplar.
   Aşağıdaki örnekler gerçek alarm biçiminden üretilmiş ANONİM verilerdir:
   müşteri, sunucu, sistem kodu ve IP adresleri uydurmadır.
   ========================================================================= */

export type SolmanRating = 'Red' | 'Yellow' | 'Green';
export type SolmanCategory = 'Availability' | 'Exceptions' | 'Performance';
export type SolmanMoType = 'Host (Server)' | 'Database' | 'Technical Instance';

/** SolMan alarm detayındaki alt ölçüm satırı (ör. bir sunucudaki her disk) */
export interface SolmanMetric { metric: string; object: string; first: SolmanRating; last: SolmanRating; }

/** Ayrıştırılmış ve tekilleştirilmiş SolMan alarmı */
export interface SolmanAlert {
  id: string;
  tenant_id: string;
  tenant_name: string;
  /** E-postadaki ham alanlar */
  sender: string;
  name: string;
  start_time_raw: string;
  end_time_raw: string;
  managed_object: string;
  managed_object_type: SolmanMoType;
  rating: SolmanRating;
  category: SolmanCategory;
  text_value?: string;
  metrics?: SolmanMetric[];
  /** Tekilleştirme: aynı alarm (ad + nesne) için gelen e-posta sayısı ve son e-posta saati */
  mail_count: number;
  last_mail: string;
  /** İlişkilendirme: bu alarm başka bir alarmın sonucuysa kök alarmın kimliği */
  parent_id?: string;
  correlation_reason?: string;
  /** Agent tarafında aynı soruna bağlı olay */
  incident_id?: string;
  /** Sistem ortamı (boşsa canlı sistem) ve sunucu alarmlarında sistem kodu */
  env?: Env;
  sid?: string;
  /** Alarmı üreten araç (boşsa SolMan e-postası) ve o aracın verdiği önem */
  source?: string;
  sev?: Severity;
  /** Atanan uzman üzerinde çalışıyor */
  in_progress?: boolean;
  /** Hedef çözüm süresine kalan dakika */
  sla_min?: number;
  /** Atanan BTC uzmanı */
  acknowledged_by?: string;
  /** Kapatıldı (çözüldü) */
  closed?: boolean;
  /** Ekip notları */
  notes?: { time: string; who: string; text: string }[];
}

/* ---------- Managed Object ayrıştırma ---------- */

export interface ParsedMo { sid: string; kind: 'Sunucu' | 'Veritabanı' | 'ABAP örneği' | 'Java örneği' | 'Teknik örnek'; host?: string; instance?: string; }

/**
 * SolMan Managed Object adını parçalarına ayırır.
 *   PRD~ABAP~sapprd-app01_PRD_00  → sistem PRD, ABAP örneği, sunucu sapprd-app01, örnek 00
 *   EGP00001                      → veritabanı, sistem EGP (SolMan DB adlandırması: SID + 00001)
 *   TOP                           → veritabanı, sistem TOP
 *   tosapprd01 (Host)             → sunucu
 */
export function parseManagedObject(mo: string, type: SolmanMoType): ParsedMo {
  if (type === 'Host (Server)') return { sid: '', kind: 'Sunucu', host: mo };
  if (type === 'Database') {
    const m = /^([A-Z0-9]{3})(\d{5})?$/.exec(mo);
    return { sid: m ? m[1] : mo, kind: 'Veritabanı' };
  }
  const m = /^([A-Z0-9]{3})~(ABAP|JAVA)~(.+)_\1_(\d{2})$/.exec(mo);
  if (m) return { sid: m[1], kind: m[2] === 'ABAP' ? 'ABAP örneği' : 'Java örneği', host: m[3], instance: m[4] };
  return { sid: mo.slice(0, 3), kind: 'Teknik örnek' };
}

/* ---------- Zaman: "TURKEY" ve "UTC+3" aynı dilim ---------- */

/** "03.12.2026 10:00:36 TURKEY" → "03.12 10:00" (Türkiye saati) */
export function normalizeTime(raw: string): string {
  const m = /^(\d{2})\.(\d{2})\.\d{4} (\d{2}:\d{2})/.exec(raw);
  return m ? `${m[1]}.${m[2]} ${m[3]}` : raw;
}

/* ---------- Önem derecesi ---------- */

/** HTTP ping düşmüş ama RFC ping başarılıysa örnek tamamen kapalı değildir */
export const isPartialOutage = (a: SolmanAlert) => /RFC Ping successful/i.test(a.text_value ?? '');

/**
 * Rating + Category → BTC önem derecesi (prototip kuralı, müşteri sözleşmesine göre ayarlanır)
 *   Red + Availability → P1 (kısmi kesintide P2)
 *   Red + Exceptions   → P2 (short dump artışı, ASE uyarısı P3)
 *   Yellow             → P4
 *   QAS / DEV sistemi  → en fazla P3 (canlı iş etkilenmez)
 */
export function solmanSeverity(a: SolmanAlert): Severity {
  if (a.sev) return a.sev;
  if (a.rating !== 'Red') return 'P4';
  if (solmanEnv(a) !== 'PRD') return 'P3';
  if (a.name === 'High Number of ABAP Short Dumps' || a.name === 'ASE Error Messages') return 'P3';
  if (a.category === 'Availability') return isPartialOutage(a) ? 'P2' : 'P1';
  return 'P2';
}

export const solmanSource = (a: SolmanAlert) => a.source ?? 'SolMan';
export const solmanCount = (a: SolmanAlert) => `${a.mail_count} ${solmanSource(a) === 'SolMan' ? 'e-posta' : 'tekrar'}`;
export const solmanStatus = (a: SolmanAlert) =>
  a.closed ? { label: 'Kapandı', tone: 'green' } : a.in_progress ? { label: 'Çalışılıyor', tone: 'violet' } : a.acknowledged_by ? { label: 'Atandı', tone: 'blue' } : { label: 'Yeni', tone: 'amber' };
export const solmanEnv = (a: SolmanAlert): Env => a.env ?? 'PRD';
export const solmanSid = (a: SolmanAlert) => a.sid ?? (parseManagedObject(a.managed_object, a.managed_object_type).sid || prdSid(a.tenant_id));
/** Kalan süre: alarm bir olaya bağlıysa olayın süresi geçerlidir */
export const solmanSla = (a: SolmanAlert, incidents: Incident[]) =>
  incidents.find(i => i.incident_id === a.incident_id)?.sla_remaining_minutes ?? a.sla_min ?? 240;

/* ---------- Alarm kataloğu: başlık ve çözüm adımları ---------- */

export const SOLMAN_CATALOG: Record<string, { title: string; steps: string[] }> = {
  'Host not available': {
    title: 'Sunucu erişilemiyor',
    steps: ['Sunucuya ağdan erişimi doğrulayın (ping, sanallaştırma konsolu).', 'Sunucu kapalıysa açılış sırasını izleyin: veritabanı, ardından SAP örnekleri.', 'Açılıştan sonra SM51 ve SMICM ile örneklerin ayağa kalktığını kontrol edin.'],
  },
  'ABAP Instance not available': {
    title: 'ABAP örneği erişilemiyor',
    steps: ['SM51 ile örneğin listede olup olmadığına bakın.', 'SMICM ile ICM durumunu ve HTTP/HTTPS portlarını kontrol edin.', 'dev_w* ve dev_icm iz dosyalarında hata arayın; gerekirse ICM\'i yeniden başlatın.'],
  },
  'Java instance not available': {
    title: 'Java örneği erişilemiyor',
    steps: ['sapcontrol -function GetProcessList ile süreçlerin durumuna bakın.', 'NWA / startPage erişimini tarayıcıdan deneyin.', 'std_server0.out ve defaultTrace dosyalarında hata arayın.'],
  },
  'Database Unavailable': {
    title: 'Veritabanı erişilemiyor',
    steps: ['Veritabanı süreçlerinin çalıştığını doğrulayın (HDB info / sapcontrol).', 'Disk ve log alanlarının dolu olmadığını kontrol edin.', 'Veritabanı açıldıktan sonra SAP örneklerinin yeniden bağlandığını izleyin.'],
  },
  'File System Full': {
    title: 'Disk alanı doldu',
    steps: ['Alarm detayında kırmızı olan dizini bulun.', 'Eski trace, log ve yedek dosyalarını temizleyin ya da arşivleyin.', 'Kalıcı çözüm için dizini genişletin; dolma nedenini (ör. alınamayan log yedekleri) giderin.'],
  },
  'Status of Most Recent Data Backup': {
    title: 'Son veri yedeği başarısız',
    steps: ['Yedekleme kataloğunda (HANA Cockpit / DBACOCKPIT) son yedeğin hata mesajını okuyun.', 'Yedek hedefinde boş alan ve erişim yetkisini kontrol edin.', 'Yedeği elle yeniden başlatın ve tamamlandığını doğrulayın.'],
  },
  'Status of Most Recent Log Backups': {
    title: 'Log yedekleri alınamıyor',
    steps: ['HANA alarm 38 ayrıntısında hangi servisin log yedeğinin başarısız olduğuna bakın.', 'Log yedek hedefinin (backint / dosya sistemi) erişilebilir ve boş alanı olduğunu doğrulayın.', 'Log yedekleri alınmazsa /hana/log dolar ve veritabanı durur; öncelik verin.'],
  },
  'ASE Error Messages': {
    title: 'Veritabanı kaynak yetersizliği (ASE)',
    steps: ['ASE error log\'da Severity 17 mesajının hangi kaynağı (kilit, bellek, alan) gösterdiğini bulun.', 'sp_monitorconfig ile kaynak kullanımını kontrol edin.', 'İlgili yapılandırma parametresini artırın ya da alanı genişletin.'],
  },
  'High Number of ABAP Short Dumps': {
    title: 'ABAP short dump sayısı arttı',
    steps: ['ST22\'de son dump\'ları hata türüne göre gruplayın.', 'Aynı dump tekrar ediyorsa ilgili BTC olayına bakın; Agent dump\'ları zaten topluyor olabilir.', 'Sistem kaynaklı dump\'larda (ör. TSV_TNEW_PAGE_ALLOC_FAILED) bellek ayarlarını inceleyin.'],
  },
};

export const solmanTitle = (a: SolmanAlert) => SOLMAN_CATALOG[a.name]?.title ?? SCALE_DEFS[a.name]?.title ?? a.name;

/** Alarmın teknik metninden çıkarılan kısa yorum */
export function solmanInsight(a: SolmanAlert): string {
  if (a.source) return a.text_value ?? '';
  if (isPartialOutage(a)) return 'RFC ping başarılı, HTTP ping zaman aşımına uğradı: sistem kapalı değil, web/HTTP katmanı (ICM) yanıt vermiyor. Fiori ve web servisleri etkilenir, SAP GUI çalışır.';
  const red = a.metrics?.find(m => m.last === 'Red');
  if (red) return `Dolan dizin: ${red.metric}. Sunucudaki diğer ${(a.metrics?.length ?? 1) - 1} dizin normal.`;
  const ping = /Ping to host: ([\d.]+) not successful/.exec(a.text_value ?? '');
  if (ping) return `Sunucu ağdan yanıt vermiyor (${ping[1]}). Üzerindeki SAP örnekleri ve veritabanı da bu yüzden erişilemiyor.`;
  const hanaAlert = /Alert ID=0*(\d+)/.exec(a.text_value ?? '');
  if (hanaAlert) return `HANA'nın kendi alarmı (ID ${hanaAlert[1]}): son log yedekleri başarısız. Log alanı dolmadan çözülmeli.`;
  const ase = /Severity (\d+): (.+?)(?:\s{2,}|$)/.exec(a.text_value ?? '');
  if (ase) return `ASE hata seviyesi ${ase[1]} (${ase[2].trim()}): veritabanında bir kaynak (kilit, bellek ya da alan) tükeniyor.`;
  const dumps = /Short Dumps on instance\s+\S+\s+(\d+)/.exec(a.text_value ?? '');
  if (dumps) return `Bu örnekte ${dumps[1]} short dump oluştu.`;
  if (/data backup failed/i.test(a.text_value ?? '')) return 'Son veri yedeği alınamadı. Güncel yedek olmadan veritabanı son haline geri döndürülemez.';
  if (/java\.net\.SocketTimeoutException/.test(a.text_value ?? '')) return 'Java örneğinin başlangıç sayfası zaman aşımına uğradı: örnek yanıt vermiyor ya da aşırı yüklü.';
  return 'Alarm detayında ek bilgi yok; SolMan alarm ekranından kontrol edin.';
}

/* ---------- Anonim örnek veri (03.12.2026) ---------- */

const FS = (host: string, sid: string, redPath: string): SolmanMetric[] =>
  ['/', '/usr/sap', `/usr/sap/${sid}`, '/sapmnt', '/hana/shared', `/hana/data/${sid}`, `/hana/log/${sid}`, '/hana/backup', '/tmp']
    .map(p => ({ metric: p, object: host, first: p === redPath ? 'Red' : 'Green', last: p === redPath ? 'Red' : 'Green' }) as SolmanMetric);

export const SOLMAN_ALERTS: SolmanAlert[] = [
  // Trakya: sunucu düştü; üzerindeki ABAP örneği ve veritabanı da alarm verdi → tek kök neden
  {
    id: 'SM-3101', tenant_id: 'TNT-1005', tenant_name: 'Trakya Otomotiv', sender: 'SOLMAN <solman@trakya-otomotiv.example>',
    name: 'Host not available', start_time_raw: '03.12.2026 16:05:12 TURKEY', end_time_raw: '03.12.2026 16:05:12 TURKEY',
    managed_object: 'tosapprd01', managed_object_type: 'Host (Server)', rating: 'Red', category: 'Availability',
    text_value: 'Ping to host: 10.40.3.21 not successful', mail_count: 14, last_mail: '17:10', incident_id: 'INC-2026-8496',
  },
  {
    id: 'SM-3102', tenant_id: 'TNT-1005', tenant_name: 'Trakya Otomotiv', sender: 'SOLMAN <solman@trakya-otomotiv.example>',
    name: 'ABAP Instance not available', start_time_raw: '03.12.2026 16:05:40 UTC+3', end_time_raw: '03.12.2026 16:05:40 UTC+3',
    managed_object: 'TOP~ABAP~tosapprd01_TOP_00', managed_object_type: 'Technical Instance', rating: 'Red', category: 'Availability',
    mail_count: 13, last_mail: '17:10', parent_id: 'SM-3101', correlation_reason: 'Aynı sunucuda (tosapprd01) çalışıyor',
  },
  {
    id: 'SM-3103', tenant_id: 'TNT-1005', tenant_name: 'Trakya Otomotiv', sender: 'SOLMAN <solman@trakya-otomotiv.example>',
    name: 'Database Unavailable', start_time_raw: '03.12.2026 16:06:01 UTC+3', end_time_raw: '03.12.2026 16:06:01 UTC+3',
    managed_object: 'TOP', managed_object_type: 'Database', rating: 'Red', category: 'Availability',
    mail_count: 12, last_mail: '17:11', parent_id: 'SM-3101', correlation_reason: 'Veritabanı aynı sunucuda (tosapprd01)',
  },

  // Marmara: log yedekleri alınamıyor → /hana/log doluyor
  {
    id: 'SM-3104', sla_min: 52, tenant_id: 'TNT-1002', tenant_name: 'Marmara Demir Çelik', sender: 'SOLMAN <solman@marmara-demir.example>',
    name: 'Status of Most Recent Log Backups', start_time_raw: '03.12.2026 03:21:36 TURKEY', end_time_raw: '03.12.2026 03:21:36 TURKEY',
    managed_object: 'MBW', managed_object_type: 'Database', rating: 'Red', category: 'Exceptions',
    text_value: 'Status of Most Recent Log Backup:Alert Text=3|Alert ID=038 MBW', mail_count: 6, last_mail: '15:21',
  },
  {
    id: 'SM-3105', sla_min: 52, sid: 'MBW', tenant_id: 'TNT-1002', tenant_name: 'Marmara Demir Çelik', sender: 'SOLMAN <solman@marmara-demir.example>',
    name: 'File System Full', start_time_raw: '03.12.2026 14:13:04 TURKEY', end_time_raw: '03.12.2026 14:13:04 TURKEY',
    managed_object: 'mdbwhana01', managed_object_type: 'Host (Server)', rating: 'Red', category: 'Exceptions',
    metrics: FS('mdbwhana01', 'MBW', '/hana/log/MBW'), mail_count: 9, last_mail: '17:13',
    parent_id: 'SM-3104', correlation_reason: 'Dolan dizin /hana/log: log yedekleri alınamadığı için log dosyaları birikiyor',
  },

  // Karadeniz: ABAP örneği HTTP'den yanıt vermiyor (RFC çalışıyor) + PO Java örneği
  {
    id: 'SM-3106', sla_min: 64, tenant_id: 'TNT-1004', tenant_name: 'Karadeniz Lojistik', sender: 'SOLMAN <solman@karadeniz-lojistik.example>',
    name: 'ABAP Instance not available', start_time_raw: '03.12.2026 16:46:35 UTC+3', end_time_raw: '03.12.2026 16:46:35 UTC+3',
    managed_object: 'KLP~ABAP~klsapapp02_KLP_00', managed_object_type: 'Technical Instance', rating: 'Red', category: 'Availability',
    text_value: 'RFC Ping successful\nRunning\n[RC=600] URL https://klsapapp02:44300/sap/public/ping called unsuccessfully [Reason: Error to perform http request cause by java.net.SocketTimeoutException: Read timed out (local port 60087 to address 10.60.12.8 (klsapapp02.karadeniz.local), remote port 44300 to address 10.60.12.8 (klsapapp02.karadeniz.local)).; nested exception is: java.net.SocketTimeoutException: Read timed out',
    mail_count: 8, last_mail: '17:16',
  },
  {
    id: 'SM-3107', sla_min: 118, tenant_id: 'TNT-1004', tenant_name: 'Karadeniz Lojistik', sender: 'SOLMAN <solman@karadeniz-lojistik.example>',
    name: 'Java instance not available', start_time_raw: '03.12.2026 15:05:33 UTC+3', end_time_raw: '03.12.2026 15:05:33 UTC+3',
    managed_object: 'KLJ~JAVA~klpo01_KLJ_00', managed_object_type: 'Technical Instance', rating: 'Red', category: 'Availability',
    text_value: 'Java Instance Http Availability [RC=600] URL http://klpo01:50000/startPage called unsuccessfully [Reason: Error to perform http request cause by java.net.SocketTimeoutException: Read timed out',
    mail_count: 4, last_mail: '16:20', acknowledged_by: 'Mert Arslan',
  },

  // Ege: veri yedeği başarısız + ASE kaynak uyarısı
  {
    id: 'SM-3108', sla_min: 88, tenant_id: 'TNT-1003', tenant_name: 'Ege Gıda', sender: 'SOLMAN <solman@ege-gida.example>',
    name: 'Status of Most Recent Data Backup', start_time_raw: '02.12.2026 23:05:21 TURKEY', end_time_raw: '02.12.2026 23:05:21 TURKEY',
    managed_object: 'EGP00001', managed_object_type: 'Database', rating: 'Red', category: 'Exceptions',
    text_value: 'Status of Most Recent Data Backup…… EGP00001….. Error: The last data backup failed. Without a recent data backup, your database cannot be recovered to its most recent state.',
    mail_count: 1, last_mail: '23:05',
  },
  {
    id: 'SM-3109', sla_min: 210, tenant_id: 'TNT-1003', tenant_name: 'Ege Gıda', sender: 'SOLMAN <solman@ege-gida.example>',
    name: 'ASE Error Messages', start_time_raw: '03.12.2026 00:08:30 UTC+3', end_time_raw: '03.12.2026 00:08:30 UTC+3',
    managed_object: 'EGB00001', managed_object_type: 'Database', rating: 'Red', category: 'Exceptions',
    text_value: 'Severity 17: Insufficient Ressources     EGB00001', mail_count: 3, last_mail: '02:08',
  },

  // Anadolu: short dump artışı → Agent'ın zaten topladığı olay
  {
    id: 'SM-3110', tenant_id: 'TNT-1001', tenant_name: 'Anadolu Enerji', sender: 'SOLMAN <solman@anadolu-enerji.example>',
    name: 'High Number of ABAP Short Dumps', start_time_raw: '03.12.2026 10:05:16 UTC+3', end_time_raw: '03.12.2026 10:05:16 UTC+3',
    managed_object: 'PRD~ABAP~sapprd-app01_PRD_00', managed_object_type: 'Technical Instance', rating: 'Red', category: 'Exceptions',
    text_value: 'Number of Short Dumps on instance  PRD~ABAP~sapprd-app01_PRD_00 10',
    mail_count: 5, last_mail: '17:05', incident_id: 'INC-2026-8491',
  },

  // Test ve geliştirme sistemleri (QAS / DEV)
  {
    id: 'SM-3111', tenant_id: 'TNT-1001', tenant_name: 'Anadolu Enerji', sender: 'SOLMAN <solman@anadolu-enerji.example>', env: 'QAS', sid: 'QAS', sla_min: 240,
    name: 'File System Full', start_time_raw: '03.12.2026 13:20:11 TURKEY', end_time_raw: '03.12.2026 13:20:11 TURKEY',
    managed_object: 'anqas01', managed_object_type: 'Host (Server)', rating: 'Red', category: 'Exceptions',
    mail_count: 4, last_mail: '16:20', metrics: FS('anqas01', 'QAS', '/hana/backup'),
  },
  {
    id: 'SM-3112', tenant_id: 'TNT-1002', tenant_name: 'Marmara Demir Çelik', sender: 'SOLMAN <solman@marmara-demir.example>', env: 'DEV', sid: 'D01', sla_min: 185,
    name: 'File System Full', start_time_raw: '03.12.2026 11:42:50 TURKEY', end_time_raw: '03.12.2026 11:42:50 TURKEY',
    managed_object: 'mddev01', managed_object_type: 'Host (Server)', rating: 'Red', category: 'Exceptions',
    mail_count: 6, last_mail: '16:42', metrics: FS('mddev01', 'D01', '/usr/sap/D01'),
  },
  {
    id: 'SM-3113', tenant_id: 'TNT-1004', tenant_name: 'Karadeniz Lojistik', sender: 'SOLMAN <solman@karadeniz-lojistik.example>', env: 'DEV', sid: 'KLD', sla_min: 160,
    name: 'File System Full', start_time_raw: '03.12.2026 09:30:05 TURKEY', end_time_raw: '03.12.2026 09:30:05 TURKEY',
    managed_object: 'kldev01', managed_object_type: 'Host (Server)', rating: 'Red', category: 'Exceptions',
    mail_count: 8, last_mail: '16:30', metrics: FS('kldev01', 'KLD', '/sapmnt'),
  },
  {
    id: 'SM-3114', tenant_id: 'TNT-1005', tenant_name: 'Trakya Otomotiv', sender: 'SOLMAN <solman@trakya-otomotiv.example>', env: 'QAS', sid: 'TOQ', sla_min: 300,
    name: 'Status of Most Recent Data Backup', start_time_raw: '03.12.2026 02:10:44 TURKEY', end_time_raw: '03.12.2026 02:10:44 TURKEY',
    managed_object: 'TOQ00001', managed_object_type: 'Database', rating: 'Red', category: 'Exceptions',
    mail_count: 1, last_mail: '02:10', text_value: 'Status of Most Recent Data Backup…… TOQ00001….. Error: The last data backup failed.',
  },
  {
    id: 'SM-3115', tenant_id: 'TNT-1002', tenant_name: 'Marmara Demir Çelik', sender: 'SOLMAN <solman@marmara-demir.example>', env: 'QAS', sid: 'Q01', sla_min: 270,
    name: 'High Number of ABAP Short Dumps', start_time_raw: '03.12.2026 14:05:19 TURKEY', end_time_raw: '03.12.2026 14:05:19 TURKEY',
    managed_object: 'Q01~ABAP~mdqas01_Q01_00', managed_object_type: 'Technical Instance', rating: 'Red', category: 'Exceptions',
    mail_count: 3, last_mail: '16:05', text_value: 'Number of Short Dumps on instance  Q01~ABAP~mdqas01_Q01_00 24', acknowledged_by: 'Deniz Aksoy',
  },
  {
    id: 'SM-3116', tenant_id: 'TNT-1003', tenant_name: 'Ege Gıda', sender: 'SOLMAN <solman@ege-gida.example>', env: 'QAS', sid: 'EGQ', sla_min: 195,
    name: 'ABAP Instance not available', start_time_raw: '03.12.2026 15:48:02 TURKEY', end_time_raw: '03.12.2026 15:48:02 TURKEY',
    managed_object: 'EGQ~ABAP~egqas01_EGQ_00', managed_object_type: 'Technical Instance', rating: 'Red', category: 'Availability',
    mail_count: 3, last_mail: '17:08', text_value: 'RFC Ping successful\nRunning\n[RC=600] URL https://egqas01:44300/sap/public/ping called unsuccessfully [Reason: Read timed out]',
  },
  {
    id: 'SM-3117', tenant_id: 'TNT-1003', tenant_name: 'Ege Gıda', sender: 'SOLMAN <solman@ege-gida.example>', env: 'DEV', sid: 'EGD', sla_min: 330,
    name: 'High Number of ABAP Short Dumps', start_time_raw: '03.12.2026 12:15:37 TURKEY', end_time_raw: '03.12.2026 12:15:37 TURKEY',
    managed_object: 'EGD~ABAP~egdev01_EGD_00', managed_object_type: 'Technical Instance', rating: 'Red', category: 'Exceptions',
    mail_count: 2, last_mail: '14:15', text_value: 'Number of Short Dumps on instance  EGD~ABAP~egdev01_EGD_00 17',
  },
  {
    id: 'SM-3118', tenant_id: 'TNT-1004', tenant_name: 'Karadeniz Lojistik', sender: 'SOLMAN <solman@karadeniz-lojistik.example>', env: 'QAS', sid: 'KLQ', sla_min: 0,
    name: 'Status of Most Recent Data Backup', start_time_raw: '02.12.2026 22:40:09 TURKEY', end_time_raw: '02.12.2026 22:40:09 TURKEY',
    managed_object: 'KLQ00001', managed_object_type: 'Database', rating: 'Red', category: 'Exceptions',
    mail_count: 1, last_mail: '22:40', text_value: 'Status of Most Recent Data Backup…… KLQ00001….. Error: The last data backup failed.', acknowledged_by: 'Murat Kılıç', closed: true,
  },
  // Agent'ın SAP araçlarından topladığı alarmlar ve diğer müşteriler
  ...SCALE_SOLMAN,
];

/* ---------- Görünüm yardımcıları (sayfalar arasında ortak) ---------- */

export const sevTagTone = (s: Severity) => ({ P1: 'red', P2: 'amber', P3: 'blue', P4: 'gray' } as Record<string, string>)[s];
export const sevEdgeTone = (s: Severity) => ({ P1: 'crit', P2: 'warn', P3: 'info', P4: '' } as Record<string, string>)[s];
export const ratingDotTone = (r: SolmanRating) => ({ Red: 'red', Yellow: 'amber', Green: 'green' } as Record<string, string>)[r];
export const CATEGORY_LABEL: Record<SolmanCategory, string> = { Availability: 'Erişilebilirlik', Exceptions: 'İstisna', Performance: 'Performans' };

export interface SolmanGroup { root: SolmanAlert; children: SolmanAlert[]; }

/** Kök alarmlar (başka alarmın sonucu olmayanlar) ve bağlı alarmları; önce açık, sonra önem sırası */
export function groupSolman(all: SolmanAlert[]): SolmanGroup[] {
  const rank: Record<string, number> = { P1: 0, P2: 1, P3: 2, P4: 3 };
  return all.filter(a => !a.parent_id)
    .map(root => ({ root, children: all.filter(c => c.parent_id === root.id) }))
    .sort((x, y) => (x.root.acknowledged_by ? 1 : 0) - (y.root.acknowledged_by ? 1 : 0) || rank[solmanSeverity(x.root)] - rank[solmanSeverity(y.root)]);
}

/** Açık (üstlenilmemiş) ve P1/P2 kök alarmlar: menü rozeti ve izleme özeti için */
export const openCriticalRoots = (all: SolmanAlert[]) =>
  groupSolman(all).filter(g => !g.root.acknowledged_by && !g.root.closed && ['P1', 'P2'].includes(solmanSeverity(g.root)));


/* ---------- Yapay zekâ önerisi ve benzer geçmiş vakalar (prototip) ---------- */

export interface PastCase { id: string; when: string; who: string; similarity: number; fix: string; took: string; }

/** Kapatılmış benzer alarmlar (anonim): aynı SolMan alarm türünde geçmişte ne yapıldı */
export const SOLMAN_HISTORY: Record<string, PastCase[]> = {
  'Host not available': [
    { id: 'ALM-2026-0412', when: '14.11.2026', who: 'Mert Arslan', similarity: 92, fix: 'Sanallaştırma katmanında sunucu askıda kalmıştı; yeniden başlatıldı, ardından DB ve SAP örnekleri sırayla açıldı.', took: '48 dk' },
    { id: 'ALM-2026-0377', when: '02.10.2026', who: 'Hasan Koçak', similarity: 81, fix: 'Ağ anahtarında port kapanmıştı; müşteri ağ ekibi portu açtı.', took: '1 sa 20 dk' },
  ],
  'ABAP Instance not available': [
    { id: 'ALM-2026-0398', when: '21.11.2026', who: 'Hasan Koçak', similarity: 89, fix: 'ICM HTTP portu takılı kalmıştı; SMICM ile ICM yeniden başlatıldı.', took: '15 dk' },
    { id: 'ALM-2026-0331', when: '09.09.2026', who: 'Mert Arslan', similarity: 74, fix: 'Sertifika süresi dolmuştu; STRUST ile yenilendi.', took: '35 dk' },
  ],
  'Java instance not available': [
    { id: 'ALM-2026-0355', when: '30.09.2026', who: 'Mert Arslan', similarity: 84, fix: 'server0 bellek yetersizliğinden düştü; heap artırılıp örnek yeniden başlatıldı.', took: '40 dk' },
  ],
  'Database Unavailable': [
    { id: 'ALM-2026-0401', when: '17.11.2026', who: 'Mert Arslan', similarity: 90, fix: '/hana/log doldu; log yedeği düzeltilip alan açıldı, veritabanı açıldı.', took: '1 sa 05 dk' },
  ],
  'File System Full': [
    { id: 'ALM-2026-0420', when: '25.11.2026', who: 'Hasan Koçak', similarity: 93, fix: 'Eski trace dosyaları temizlendi, /usr/sap/trans arşivlendi.', took: '20 dk' },
    { id: 'ALM-2026-0389', when: '12.10.2026', who: 'Mert Arslan', similarity: 78, fix: 'Dizin 50 GB genişletildi.', took: '45 dk' },
  ],
  'Status of Most Recent Data Backup': [
    { id: 'ALM-2026-0408', when: '19.11.2026', who: 'Mert Arslan', similarity: 88, fix: 'Yedek hedefinde alan kalmamıştı; eski yedekler silinip yedek elle yeniden alındı.', took: '1 sa 30 dk' },
  ],
  'Status of Most Recent Log Backups': [
    { id: 'ALM-2026-0415', when: '22.11.2026', who: 'Mert Arslan', similarity: 91, fix: 'Backint ajanının parolası değişmişti; güncellendi, log yedekleri yeniden başladı.', took: '30 dk' },
    { id: 'ALM-2026-0362', when: '05.10.2026', who: 'Hasan Koçak', similarity: 76, fix: 'Log yedek dizini doluydu; temizlenip genişletildi.', took: '50 dk' },
  ],
  'ASE Error Messages': [
    { id: 'ALM-2026-0372', when: '08.10.2026', who: 'Mert Arslan', similarity: 85, fix: 'number of locks yetersizdi; sp_configure ile artırıldı.', took: '25 dk' },
  ],
  'High Number of ABAP Short Dumps': [
    { id: 'ALM-2026-0418', when: '24.11.2026', who: 'Hasan Koçak', similarity: 80, fix: 'Dump\'lar tek bir Z raporundan geliyordu; ilgili BTC olayına bağlandı, geliştirici düzeltti.', took: '2 sa' },
  ],
};

const AI_CONF: Record<string, number> = {
  'Host not available': 86, 'ABAP Instance not available': 91, 'Java instance not available': 78, 'Database Unavailable': 84,
  'File System Full': 94, 'Status of Most Recent Data Backup': 82, 'Status of Most Recent Log Backups': 89, 'ASE Error Messages': 77,
  'High Number of ABAP Short Dumps': 73,
};

/** Liste kartında gösterilen öneri: ilk adım + güven + benzer vakalar */
export function solmanAi(a: SolmanAlert) {
  const steps = SOLMAN_CATALOG[a.name]?.steps ?? SCALE_DEFS[a.name]?.steps ?? [];
  const past = SOLMAN_HISTORY[a.name] ?? SCALE_DEFS[a.name]?.past ?? [];
  return { confidence: AI_CONF[a.name] ?? SCALE_DEFS[a.name]?.conf ?? 70, suggestion: past[0]?.fix ?? steps[0] ?? '', steps, past };
}

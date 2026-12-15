import { TENANTS } from './mock-tenants';
import type { Incident, IncidentStatus, Severity, SourceType, TimelineEntry } from './models';

/* ÖRNEK Basis kayıtları: müşteri portalında ve triage kuyruğunda görünür.
   Geçmişteki mesajlar müşteriye de açıktır; müşterinin anlayacağı dille yazılır. */

type Step = [time: string, who: 'sistem' | 'danisman' | 'musteri', text: string];
interface Row {
  to: string; sev: Severity; status: IncidentStatus; src: string; tcode: string; title: string; text: string; cause: string; fix: string[];
  users: number; count: number; sla: number; tech: Record<string, string>; log: Step[];
}
const LABEL: Partial<Record<IncidentStatus, string>> = { ASSIGNED: 'Danışmana Atandı', IN_PROGRESS: 'Danışman Müdahalesinde', SELF_SERVICE_READY: 'Müşteri Bilgisi Bekleniyor', RESOLVED: 'Çözüldü' };

const ROWS: Row[] = [
  { to: 'Bereket Tekstil', sev: 'P2', status: 'IN_PROGRESS', src: 'SM50', tcode: 'SM50', title: 'Diyalog iş süreçleri doldu, ekranlar geç açılıyor', text: 'Uzun süren bir rapor diyalog iş süreçlerinin çoğunu tutuyor. Kullanıcılar ekran geçişlerinde bekliyor.',
    cause: 'ZSD_SATIS_ANALIZ raporu 22 diyalog iş sürecini aynı anda kullanıyor.', fix: ["SM50'de uzun süren süreçleri ve kullanıcılarını belirleyin.", 'Raporu arka plana alın, gerekiyorsa süreci sonlandırın.', 'rdisp/max_wprun_time değerini kontrol edin.'], users: 64, count: 9, sla: 95,
    tech: { 'Dolu iş süreci': '27 / 30 DIA', 'En uzun süreç': '1.840 sn', 'Program': 'ZSD_SATIS_ANALIZ' }, log: [['13:22', 'sistem', 'Diyalog iş süreçlerinin %90’ı dolu.'], ['13:31', 'danisman', 'Yükü oluşturan satış raporu bulundu, çalışan kopyaları durduruluyor.']] },
  { to: 'Bereket Tekstil', sev: 'P2', status: 'SELF_SERVICE_READY', src: 'HANA Cockpit', tcode: 'DB13', title: 'Gece tam yedeği alınamadı', text: 'HANA tam yedeği, yedek diskinde yer kalmadığı için yarıda kesildi. Son başarılı yedek dün geceye ait.',
    cause: 'Yedek diskinde 120 GB boş alan var, tam yedek 310 GB yer istiyor.', fix: ['Yedek kataloğunda hata mesajını okuyun.', 'Saklama süresi dolan yedekleri silin.', 'Yedeği elle yeniden başlatın.'], users: 0, count: 1, sla: 210,
    tech: { 'Yedek türü': 'Tam veri yedeği', 'Gereken alan': '310 GB', 'Boş alan': '120 GB' }, log: [['02:14', 'sistem', 'Tam yedek tamamlanamadı: yedek diski dolu.'], ['08:40', 'danisman', '30 günden eski yedekleri silmemiz için onayınızı rica ederiz.']] },
  { to: 'Bereket Tekstil', sev: 'P3', status: 'ASSIGNED', src: 'STRUST', tcode: 'STRUST', title: 'SSL sertifikasının süresi 6 gün sonra doluyor', text: 'Sertifika yenilenmezse Fiori ekranları ve e-fatura bağlantısı güvenlik uyarısı verir.',
    cause: 'SSL sunucu sertifikası yenileme dönemine girdi.', fix: ['Yeni sertifika isteğini oluşturup imzalatın.', 'Sertifikayı STRUST içine yükleyin.', "ICM'i yeniden başlatın."], users: 180, count: 2, sla: 1320,
    tech: { 'Sertifika': 'SSL Server Standard', 'Kalan süre': '6 gün' }, log: [['07:00', 'sistem', 'Sertifika bitiş uyarısı alındı.'], ['09:15', 'danisman', 'Yeni sertifika isteği hazırlanıyor. Yükleme mesai dışında yapılacak, kesinti beklenmiyor.']] },
  { to: 'Bereket Tekstil', sev: 'P3', status: 'IN_PROGRESS', src: 'SM13', tcode: 'SM13', title: 'Güncelleme kayıtları işlenmeden kaldı', text: '14 güncelleme kaydı hata durumunda bekliyor. İlgili stok hareketleri raporlarda eksik görünebilir.',
    cause: 'Tablo alanı genişlerken güncelleme süreci kesintiye uğradı.', fix: ["SM13'te hatalı kayıtları listeleyin.", 'Nedeni giderdikten sonra kayıtları yeniden işleyin.'], users: 12, count: 14, sla: 260,
    tech: { 'Bekleyen kayıt': '14', 'Hata': 'HDB yazma hatası' }, log: [['11:48', 'sistem', '14 güncelleme kaydı hata durumunda.'], ['12:05', 'danisman', '9 kayıt yeniden işlendi, kalan 5 kayıt inceleniyor.'], ['12:20', 'musteri', 'Depo ekibi sayımı bekletiyor, bittiğinde haber verir misiniz?']] },
  { to: 'Bereket Tekstil', sev: 'P3', status: 'RESOLVED', src: 'SM12', tcode: 'SM12', title: 'Eski kilitler sipariş değişikliğini engelliyordu', text: 'Bağlantısı kopan iki kullanıcıdan kalan kilitler, siparişlerin değiştirilmesini engelliyordu.',
    cause: 'Kapanmayan oturumlar kilitleri serbest bırakmadı.', fix: ["SM12'de eski kilitleri bulun.", "Kullanıcının oturumu yoksa kilidi silin."], users: 7, count: 5, sla: 0,
    tech: { 'Kilitli tablo': 'VBAK', 'Kilit yaşı': '5 saat' }, log: [['10:02', 'sistem', '4 saatten eski kilit bulundu.'], ['10:25', 'danisman', 'Çözüldü: eski kilitler kaldırıldı, siparişler yeniden değiştirilebiliyor.']] },
  { to: 'Anadolu Enerji', sev: 'P3', status: 'IN_PROGRESS', src: 'ST06', tcode: 'ST06', title: 'Test sisteminde disk doluyor', text: 'Test sunucusunun diski %91 dolu. Canlı sistem etkilenmiyor.', cause: 'Eski transport ve izleme dosyaları birikti.', fix: ['Büyüyen dizini bulun.', 'Eski dosyaları arşivleyin.'], users: 0, count: 3, sla: 420,
    tech: { 'Dizin': '/usr/sap/trans', 'Doluluk': '%91' }, log: [['06:30', 'sistem', 'Disk doluluğu %90 sınırını geçti.'], ['10:10', 'danisman', 'Eski transport dosyaları arşivleniyor.']] },
  { to: 'Marmara Demir Çelik', sev: 'P2', status: 'IN_PROGRESS', src: 'SM58', tcode: 'SM58', title: 'Üretim verileri karşı sisteme geç gidiyor', text: 'RFC kuyruğunda 340 kayıt bekliyor. Üretim verileri MES sistemine gecikmeli ulaşıyor.', cause: 'Hedef sistemin bağlantı sınırı doldu.', fix: ["SM58'de hata metnini okuyun.", 'Bağlantı sınırını artırıp kuyruğu yeniden işleyin.'], users: 22, count: 340, sla: 130,
    tech: { 'Kuyruk': 'tRFC', 'Hedef': 'MES_PRD' }, log: [['12:40', 'sistem', 'RFC kuyruğu 300 kaydı geçti.'], ['12:58', 'danisman', 'Bağlantı sınırı artırıldı, kuyruk boşalıyor.']] },
  { to: 'Ege Gıda', sev: 'P3', status: 'RESOLVED', src: 'SMQ1', tcode: 'SMQ1', title: 'Çıkış kuyruğu durmuştu', text: 'Dış depo sistemine giden kuyruk tek bir hatalı kayıt yüzünden duruyordu.', cause: 'Kuyruğun başındaki kayıt hatalıydı.', fix: ['Hatalı kaydı ayırın.', 'Kuyruğu yeniden başlatın.'], users: 5, count: 48, sla: 0,
    tech: { 'Kuyruk': 'qRFC çıkış', 'Durum': 'SYSFAIL' }, log: [['08:12', 'sistem', 'Çıkış kuyruğu durdu.'], ['08:50', 'danisman', 'Çözüldü: hatalı kayıt ayrıldı, kuyruk yeniden çalışıyor.']] },
  { to: 'Karadeniz Lojistik', sev: 'P3', status: 'ASSIGNED', src: 'SP01', tcode: 'SP01', title: 'İrsaliyeler yazıcıdan çıkmıyor', text: 'Liman ofisindeki yazıcıya giden çıktı istekleri bekliyor.', cause: 'Yazıcı sunucusuna ulaşılamıyor.', fix: ['Çıktı isteğinin hata günlüğünü açın.', "SPAD'de yazıcı bağlantısını sınayın."], users: 9, count: 31, sla: 180,
    tech: { 'Yazıcı': 'LIMAN01', 'Bekleyen çıktı': '31' }, log: [['09:05', 'sistem', 'Çıktı istekleri bekliyor.'], ['09:20', 'danisman', 'Yazıcı bağlantısı kontrol ediliyor, çıktılar geçici olarak merkez yazıcıya yönlendirildi.']] },
  { to: 'Trakya Otomotiv', sev: 'P2', status: 'IN_PROGRESS', src: 'ST02', tcode: 'ST02', title: 'Program belleği yetersiz kalıyor', text: 'Program arabelleği sık boşaltılıyor, ilk açılan ekranlar yavaşlıyor.', cause: 'abap/buffersize değeri kullanım için küçük kalıyor.', fix: ["ST02'de swap sayısını inceleyin.", 'Bellek ayarını artırıp planlı yeniden başlatma yapın.'], users: 40, count: 6, sla: 150,
    tech: { 'Arabellek': 'Program', 'Swap': '18.400' }, log: [['10:45', 'sistem', 'Program arabelleğinde yüksek boşaltma.'], ['11:10', 'danisman', 'Yeni bellek ayarı hazırlandı, yeniden başlatma için uygun saat planlanıyor.']] },
  { to: 'Yıldızeli Kimya', sev: 'P3', status: 'ASSIGNED', src: 'STMS', tcode: 'STMS', title: 'Transport canlı sisteme aktarılamadı', text: 'Planlanan değişiklik paketi canlı sisteme geçmedi. Mevcut çalışma etkilenmiyor.', cause: 'Paketteki bir nesne bağımlı olduğu transporttan önce aktarıldı.', fix: ['Aktarım günlüğünü inceleyin.', 'Eksik transportu ekleyip sırayı düzeltin.'], users: 0, count: 1, sla: 360,
    tech: { 'Dönüş kodu': '8' }, log: [['07:35', 'sistem', 'Transport 8 koduyla sonlandı.'], ['09:00', 'danisman', 'Eksik paket belirlendi, aktarım bu akşam yinelenecek.']] },
  { to: 'Orion İlaç', sev: 'P3', status: 'SELF_SERVICE_READY', src: 'SU01', tcode: 'SU01', title: 'Arayüz kullanıcısı kilitlendi', text: 'Laboratuvar arayüzünün kullanıcısı yanlış parola denemeleri yüzünden kilitlendi.', cause: 'Karşı sistemde eski parola kayıtlı.', fix: ['Karşı sistemdeki parolayı güncelletin.', 'Kullanıcının kilidini açın.'], users: 3, count: 25, sla: 200,
    tech: { 'Kullanıcı türü': 'Sistem' }, log: [['08:22', 'sistem', 'Arayüz kullanıcısı kilitlendi.'], ['08:45', 'danisman', 'Laboratuvar sistemindeki parolanın güncellendiğini onaylar mısınız? Ardından kilidi açacağız.']] },
  { to: 'Göksu Hidrolik', sev: 'P3', status: 'RESOLVED', src: 'SMICM', tcode: 'SMICM', title: 'Web ekranları açılmıyordu', text: 'Web servisi durduğu için Fiori ekranları açılmıyordu.', cause: 'ICM bağlantı sınırı doldu.', fix: ['ICM durumunu kontrol edin.', 'Servisi yeniden başlatın.'], users: 28, count: 4, sla: 0,
    tech: { 'Servis': 'HTTPS' }, log: [['09:30', 'sistem', 'HTTPS servisi yanıt vermiyor.'], ['09:48', 'danisman', 'Çözüldü: servis yeniden başlatıldı, bağlantı sınırı artırıldı.']] },
];

export const BASIS_INCIDENTS: Incident[] = ROWS.map((r, n) => {
  const t = TENANTS.find(x => x.short_name === r.to)!, who = t.consultants['BASIS'].primary;
  const actor = { sistem: 'BTC Sentinel', danisman: who, musteri: 'Key User' };
  const kind: Record<Step[1], TimelineEntry['kind']> = { sistem: 'system', danisman: 'consultant', musteri: 'customer' };
  return {
    incident_id: `INC-2026-${8521 + n}`, tenant_id: t.tenant_id, tenant_name: t.company_name, fingerprint_hash: `sha256:${(0xb45150 + n * 7001).toString(16)}`,
    severity: r.sev, priority_score: ({ P1: 88, P2: 64, P3: 38, P4: 18 })[r.sev] - n % 6, status: r.status, status_label: LABEL[r.status]!, source_type: r.src as SourceType, module: 'BASIS', tcode: r.tcode,
    short_title: r.title, friendly_description: r.text, occurrence_count: r.count, affected_users: r.users, first_seen_at: `2026-12-03T${r.log[0][0]}:00`, last_seen_at: `2026-12-03T${r.log.at(-1)![0]}:00`, sla_remaining_minutes: r.sla,
    assigned_consultant: { name: who, role: 'Basis Uzmanı', active_tickets: 3 }, itsm_ticket: `SMAM-${44160 + n}`, general_info: { 'Kaynak': r.src }, sap_technical: { 'Kaynak': r.src, ...r.tech }, call_stack: [],
    ai_analysis: { confidence_score: 84 + n % 11, predicted_module: 'BASIS', error_type: 'Altyapı', root_cause_summary: r.cause, suggested_objects: [r.tcode], self_service_possible: false, key_user_self_service: r.fix, rag_matches: [] },
    timeline: r.log.map(([time, w, action]): TimelineEntry => ({ time, actor: actor[w], action, kind: kind[w] })),
  };
});

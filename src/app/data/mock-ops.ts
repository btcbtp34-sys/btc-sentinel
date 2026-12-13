import { Alert, ChatSession, DedupRule, IgnoreRule, RagDocument } from './models';
import { SCALE_ALERTS } from './mock-scale';

export const ALERTS: Alert[] = [
  { id: 'ALR-9012', time: '17:19', tenant_id: 'TNT-1005', tenant_name: 'Trakya Otomotiv', level: 'critical', layer: 'Agent → SAP', message: 'SAP RFC_PING 4/4 başarısız. SAP sistemi erişilemiyor (RFC_COMMUNICATION_FAILURE).' },
  { id: 'ALR-9011', time: '17:18', tenant_id: 'TNT-1003', tenant_name: 'Ege Gıda', level: 'critical', layer: 'Core → Agent', message: 'Agent heartbeat kesildi (3 periyot / 280 sn). Yerel tampon devrede olabilir.' },
  { id: 'ALR-9010', time: '17:16', tenant_id: 'TNT-1004', tenant_name: 'Karadeniz Lojistik', level: 'warning', layer: 'Sessizlik', message: 'Mesai saatinde 21 dakikadır sıfır kayıt akışı. SAP ping OK – dispatcher job (Z_SENTINEL_DISPATCH) kontrol edilmeli.' },
  { id: 'ALR-9009', time: '17:12', tenant_id: 'TNT-1002', tenant_name: 'Marmara Demir Çelik', level: 'warning', layer: 'Kuyruk', message: 'Yerel SQLite kuyruğu 318 kayda ulaştı (eşik: 250). Merkeze gönderim yavaş – VPN gecikmesi 1.840 ms.' },
  { id: 'ALR-9004', time: '16:40', tenant_id: 'TNT-1001', tenant_name: 'Anadolu Enerji', level: 'info', layer: 'Kuyruk', message: 'Kuyruk normale döndü (0 kayıt). 1.240 tamponlanmış kayıt FIFO sırasıyla iletildi.', acknowledged_by: 'Hasan Koçak' },
  { id: 'ALR-8998', time: '15:05', tenant_id: 'TNT-1002', tenant_name: 'Marmara Demir Çelik', level: 'info', layer: 'Core → Agent', message: 'Agent v1.4.2 güncellemesi başarıyla uygulandı, heartbeat yeniden kuruldu.', acknowledged_by: 'Mert Arslan' },
  ...SCALE_ALERTS,
];

export const CHAT_SESSIONS: ChatSession[] = [
  { id: 'CHAT-901', title: 'Bugünün en sık hataları', date: 'Bugün 17:02', messages: [] },
  { id: 'CHAT-887', title: 'IDoc fatura hataları', date: 'Dün 09:14', messages: [] },
  { id: 'CHAT-870', title: 'Kasım SLA raporu', date: '01 Ara', messages: [] },
  { id: 'CHAT-861', title: 'M7 021 stok hatası', date: '28 Kas', messages: [] },
];

export const QUICK_QUESTIONS = [
  'Bugün en çok tekrar eden 3 SAP hatamız hangisi ve hangilerini biz çözebiliriz?',
  'Bu hafta modül bazında kaç tekil olay oluştu?',
  'M7 021 stok yetersiz hatasını nasıl çözerim?',
  'Dün geceki fatura aktarım hatası çözüldü mü, kim ilgileniyor?',
];

/** Prototip için anahtar kelime → hazır yanıt eşlemesi (Text-to-SQL / RAG simülasyonu) */
export const CANNED_ANSWERS: { keywords: string[]; answer: Omit<import('./models').ChatMessage, 'role'> }[] = [
  {
    keywords: ['en çok', 'tekrar eden', 'top'],
    answer: {
      mode: 'HYBRID',
      text: 'Bugün toplam **4.820** ham sistem logu **14** tekil vakaya indirgendi. En sık tekrar eden ilk 3 olay aşağıdadır; bunlardan **IDoc Status 51 (MM)** hatasını danışman beklemeden **BD87** üzerinden kendiniz çözebilirsiniz:',
      table: [
        { 'Olay ID': 'INC-2026-8491', 'Modül / T-Code': 'SD / VF01', 'Tekrar': '142x', 'Durum': 'Danışman Onayında', 'Self-Servis': 'Hayır (ABAP)' },
        { 'Olay ID': 'INC-2026-8492', 'Modül / T-Code': 'MM / WE02', 'Tekrar': '37x', 'Durum': 'Çözüm Hazır', 'Self-Servis': 'Evet (BD87)' },
        { 'Olay ID': 'INC-2026-8494', 'Modül / T-Code': 'MM / ME21N', 'Tekrar': '24x', 'Durum': 'Danışmana Atandı', 'Self-Servis': 'Hayır (Uyarlama)' },
      ],
      sql: "SELECT incident_id, module, tcode, occurrence_count, status\nFROM incidents\nWHERE tenant_id = :tenant_id      -- API Gateway tarafından zorlanır\n  AND DATE(last_seen_at) = CURRENT_DATE\nORDER BY occurrence_count DESC\nLIMIT 3;",
    },
  },
  {
    keywords: ['modül', 'hafta', 'dağılım'],
    answer: {
      mode: 'TEXT_TO_SQL',
      text: 'Son 7 günde modül bazında oluşan **tekil olay** sayıları:',
      bars: [{ label: 'SD', value: 32 }, { label: 'MM', value: 36 }, { label: 'FI', value: 24 }, { label: 'ABAP', value: 15 }, { label: 'BASIS', value: 16 }, { label: 'PP', value: 10 }],
      sql: "SELECT module, COUNT(*) AS incident_count\nFROM incidents\nWHERE tenant_id = :tenant_id\n  AND first_seen_at >= NOW() - INTERVAL '7 days'\nGROUP BY module\nORDER BY incident_count DESC;",
    },
  },
  {
    keywords: ['m7 021', 'stok', 'yetersiz'],
    answer: {
      mode: 'RAG',
      text: '**M7 021 – Yetersiz Stok** hatası çoğunlukla mal girişi tamamlanmadan çıkış hareketi denendiğinde oluşur. Danışman beklemeden şu adımları izleyebilirsiniz:',
      steps: [
        '**MMBE** işlem kodu ile ilgili malzemenin depo bazındaki tahditsiz stok miktarını kontrol edin.',
        'Stok eksikse **MIGO** ile 101 hareketli mal girişini (sipariş referanslı) tamamlayın.',
        'Hata IDoc kaynaklıysa **BD87** ile Status 51 IDoc\'ları seçip **İşle (Process)** butonuna basın.',
        'Sorun devam ederse **MMPV** ile kayıt döneminin açık olduğunu doğrulayın.',
      ],
      references: ['Geçmiş Vaka INC-2026-7940 (%98 benzerlik)', 'SAP Note 1786371 – M7021 during goods issue', 'BTC Bilgi Bankası: MM-KB-014 IDoc yeniden işleme'],
      actions: true,
    },
  },
  {
    keywords: ['fatura', 'dün', 'gece', 'kim'],
    answer: {
      mode: 'HYBRID',
      text: 'Fatura aktarım hatası (**INC-2026-8491**, VF01 e-Fatura BAdI) henüz **çözülmedi**. Vaka **Burak Demirci** (Kıdemli SD / e-Dönüşüm) üzerinde; SLA bitimine **38 dk** kaldı. Geçici çözüm olarak **ZF8** fatura türü kullanılabilir.',
      table: [
        { 'Zaman': '09:14', 'Aktör': 'BTC Sentinel Agent', 'Olay': 'İlk ST22 dökümü yakalandı' },
        { 'Zaman': '09:15', 'Aktör': 'AI Triage', 'Olay': 'SD (%96) – Burak Demirci\'ye atandı' },
        { 'Zaman': '10:02', 'Aktör': 'Burak Demirci', 'Olay': 'Geçici çözüm paylaşıldı (ZF8)' },
      ],
      sql: "SELECT i.incident_id, i.status, c.name, i.sla_remaining_minutes\nFROM incidents i JOIN consultants c ON c.id = i.assigned_consultant_id\nWHERE i.tenant_id = :tenant_id AND i.tcode IN ('VF01','VF02')\n  AND i.first_seen_at >= CURRENT_DATE - 1;",
    },
  },
];

export const RAG_DOCS: RagDocument[] = [
  { id: 'KB-1201', title: 'INC-2026-5102 – e-Fatura BAdI field-symbol kontrolü', source: 'Çözülmüş Vaka', module: 'SD', anonymized: true, status: 'İndekslendi', chunks: 6, updated: '02 Ara 2026' },
  { id: 'KB-1198', title: 'INC-2026-7940 – IDoc Status 51 BD87 yeniden işleme', source: 'Çözülmüş Vaka', module: 'MM', anonymized: true, status: 'İndekslendi', chunks: 4, updated: '30 Kas 2026' },
  { id: 'KB-1190', title: 'S/4HANA Dönem Sonu Kapanış Rehberi v3.pdf', source: 'PDF Doküman', module: 'FI', anonymized: false, status: 'İndekslendi', chunks: 148, updated: '25 Kas 2026' },
  { id: 'KB-1187', title: 'SAP Note 1786371 – M7021 during goods issue', source: 'SAP Note', module: 'MM', anonymized: false, status: 'İndekslendi', chunks: 3, updated: '22 Kas 2026' },
  { id: 'KB-1211', title: 'INC-2026-8485 – ACDOCA PACKAGE SIZE optimizasyonu', source: 'Çözülmüş Vaka', module: 'FI', anonymized: true, status: 'Kuyrukta', chunks: 0, updated: 'Bugün' },
  { id: 'KB-1209', title: 'HANA Log Volume Full – Basis Runbook.docx', source: 'Wiki', module: 'BASIS', anonymized: false, status: 'Hata', chunks: 0, updated: 'Bugün' },
];

export const DEDUP_RULES: DedupRule[] = [
  { id: 'R-01', source: 'ST22', fields: ['tenant_id', 'runtime_error', 'program_name', 'line_number'], window_min: 1440, active: true },
  { id: 'R-02', source: 'IDOC', fields: ['tenant_id', 'message_type', 'status', 'msg_class', 'msg_no'], window_min: 720, active: true },
  { id: 'R-03', source: 'SM37', fields: ['tenant_id', 'job_name', 'runtime_error'], window_min: 1440, active: true },
  { id: 'R-04', source: 'SM21', fields: ['tenant_id', 'message_id', 'tcode'], window_min: 240, active: true },
  { id: 'R-05', source: 'SRT_MONI', fields: ['tenant_id', 'interface', 'http_status'], window_min: 120, active: false },
  { id: 'R-06', source: 'SOLMAN', fields: ['tenant_id', 'alert_name', 'managed_object'], window_min: 1440, active: true },
];

export const IGNORE_RULES: IgnoreRule[] = [
  { code: 'TIME_OUT (SE38 / SA38 test)', source: 'ST22', reason: 'Geliştirici test çalıştırmaları', tenant: 'Tümü' },
  { code: 'IDoc Status 64 (Hazır)', source: 'IDOC', reason: 'Hata değil – işlem bekliyor', tenant: 'Tümü' },
  { code: 'SM21 – BZY / Logon kilidi', source: 'SM21', reason: 'Güvenlik ekibi ayrı izliyor', tenant: 'Marmara Demir Çelik' },
];

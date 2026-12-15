import { Consultant, Tenant } from './models';
import { SCALE_TENANTS } from './mock-scale';

const days = ['27 Kas', '28 Kas', '29 Kas', '30 Kas', '01 Ara', '02 Ara', '03 Ara'];
const trend = (raw: number[], uniq: number[]) => days.map((d, i) => ({ day: d, raw: raw[i], unique: uniq[i] }));

export const TENANTS: Tenant[] = [
  {
    tenant_id: 'TNT-1001',
    company_name: 'Anadolu Enerji Üretim A.Ş.',
    short_name: 'Anadolu Enerji',
    sap_system_id: 'PRD (S/4HANA 2023 FPS01)',
    sla_tier: '7/24 Kritik Destek',
    business_hours: '08:30 - 18:30',
    api_key_masked: 'sk_live_9f84••••••••c2a1',
    consultants: {
      FI: { primary: 'Erkan Aktürk', backup: 'Selin Yıldız' },
      MM: { primary: 'Şevval Kaya', backup: 'Onur Çelik' },
      SD: { primary: 'Burak Demirci', backup: 'Selin Yıldız' },
      BASIS: { primary: 'Mert Arslan', backup: 'Hasan Koçak' },
    },
    agent_health: {
      agent_id: 'AGT-ANADOLU-01', agent_version: '1.4.2', status: 'ONLINE',
      last_heartbeat: '2026-12-03T17:19:42Z', heartbeat_age_sec: 18,
      sap_rfc_ping: 'OK', sap_latency_ms: 22, sqlite_spool_count: 0, sqlite_spool_mb: 0.4,
      last_data_flow: '17:19:30', silence_alert: false,
    },
    kpi_summary: {
      raw_logs_24h: 4820, deduplicated_incidents_24h: 14, noise_reduction_pct: 99.7,
      open_p1_p2: 2, open_p1_p2_delta_pct: -33, sla_compliance_pct: 98.4, avg_resolution_min: 42,
    },
    trend_7d: trend([3120, 2890, 1210, 940, 3980, 4410, 4820], [11, 9, 4, 3, 13, 12, 14]),
    module_stats: [
      { module: 'FI', open: 3, resolved: 21 }, { module: 'MM', open: 2, resolved: 34 },
      { module: 'SD', open: 4, resolved: 28 }, { module: 'PP', open: 1, resolved: 9 },
      { module: 'BASIS', open: 1, resolved: 15 }, { module: 'ABAP', open: 3, resolved: 12 },
    ],
    top_tcodes: [
      { tcode: 'VF01', description: 'Faturalama Belgesi Yarat', category: 'Kod Hatası', occurrence_count: 142, incident_id: 'INC-2026-8491' },
      { tcode: 'WE02', description: 'IDoc Görüntüle (Mal Hareketi)', category: 'Kullanıcı Hatası', occurrence_count: 37, incident_id: 'INC-2026-8492' },
      { tcode: 'ME21N', description: 'Satınalma Siparişi Yarat', category: 'Uyarlama', occurrence_count: 24, incident_id: 'INC-2026-8494' },
      { tcode: 'MIGO', description: 'Mal Hareketi', category: 'Kullanıcı Hatası', occurrence_count: 18, incident_id: 'INC-2026-8495' },
      { tcode: 'F110', description: 'Otomatik Ödeme Programı', category: 'Altyapı', occurrence_count: 3, incident_id: 'INC-2026-8485' },
    ],
  },
  {
    tenant_id: 'TNT-1002',
    company_name: 'Marmara Demir Çelik San. A.Ş.',
    short_name: 'Marmara Demir Çelik',
    sap_system_id: 'P01 (ECC 6.0 EHP8)',
    sla_tier: 'Mesai İçi + Kritik P1',
    business_hours: '08:00 - 18:00',
    api_key_masked: 'sk_live_3c11••••••••e4a2',
    consultants: {
      FI: { primary: 'Selin Yıldız', backup: 'Erkan Aktürk' },
      MM: { primary: 'Onur Çelik', backup: 'Şevval Kaya' },
      PP: { primary: 'Gökhan Ersoy', backup: 'Onur Çelik' },
      BASIS: { primary: 'Ayşe Demir', backup: 'Deniz Aksoy' },
    },
    agent_health: {
      agent_id: 'AGT-MARMARA-01', agent_version: '1.4.2', status: 'WARNING',
      last_heartbeat: '2026-12-03T17:16:10Z', heartbeat_age_sec: 212,
      sap_rfc_ping: 'OK', sap_latency_ms: 48, sqlite_spool_count: 318, sqlite_spool_mb: 14.2,
      last_data_flow: '17:16:05', silence_alert: false,
      warning_reason: 'Merkez VPN gecikmesi nedeniyle yerel SQLite kuyruğunda 318 kayıt tamponlanıyor.',
    },
    kpi_summary: {
      raw_logs_24h: 2150, deduplicated_incidents_24h: 9, noise_reduction_pct: 99.5,
      open_p1_p2: 1, open_p1_p2_delta_pct: 0, sla_compliance_pct: 96.1, avg_resolution_min: 55,
    },
    trend_7d: trend([1840, 1920, 610, 420, 2010, 2230, 2150], [8, 7, 2, 2, 9, 10, 9]),
    module_stats: [
      { module: 'FI', open: 1, resolved: 14 }, { module: 'MM', open: 3, resolved: 22 },
      { module: 'PP', open: 2, resolved: 31 }, { module: 'BASIS', open: 1, resolved: 7 },
      { module: 'ABAP', open: 2, resolved: 6 },
    ],
    top_tcodes: [
      { tcode: 'CO11N', description: 'Üretim Onayı', category: 'Uyarlama', occurrence_count: 88, incident_id: 'INC-2026-8488' },
      { tcode: 'MIGO', description: 'Mal Hareketi', category: 'Kullanıcı Hatası', occurrence_count: 41, incident_id: 'INC-2026-8488' },
      { tcode: 'FB60', description: 'Satıcı Faturası Kaydet', category: 'Uyarlama', occurrence_count: 12, incident_id: 'INC-2026-8488' },
    ],
  },
  {
    tenant_id: 'TNT-1003',
    company_name: 'Ege Gıda ve Tarım Ürünleri A.Ş.',
    short_name: 'Ege Gıda',
    sap_system_id: 'EGP (S/4HANA 2022 FPS02)',
    sla_tier: '7/24 Kritik Destek',
    business_hours: '07:30 - 19:30',
    api_key_masked: 'sk_live_7b20••••••••c8d9',
    consultants: {
      SD: { primary: 'Burak Demirci', backup: 'Ayşe Polat' },
      MM: { primary: 'Ayşe Polat', backup: 'Şevval Kaya' },
      BASIS: { primary: 'Mert Arslan', backup: 'Hasan Koçak' },
    },
    agent_health: {
      agent_id: 'AGT-EGE-01', agent_version: '1.3.9', status: 'OFFLINE',
      last_heartbeat: '2026-12-03T17:15:02Z', heartbeat_age_sec: 280,
      sap_rfc_ping: 'OK', sap_latency_ms: null, sqlite_spool_count: 0, sqlite_spool_mb: 1.1,
      last_data_flow: '17:14:55', silence_alert: false,
      warning_reason: 'Heartbeat kaybı (3 periyot). Agent sunucusuna merkezden erişilemiyor; yerel tampon devrede olabilir.',
    },
    kpi_summary: {
      raw_logs_24h: 6310, deduplicated_incidents_24h: 21, noise_reduction_pct: 99.6,
      open_p1_p2: 3, open_p1_p2_delta_pct: 50, sla_compliance_pct: 94.8, avg_resolution_min: 61,
    },
    trend_7d: trend([5100, 4880, 3020, 2950, 5700, 6020, 6310], [17, 15, 9, 8, 19, 20, 21]),
    module_stats: [
      { module: 'SD', open: 5, resolved: 40 }, { module: 'MM', open: 3, resolved: 25 },
      { module: 'FI', open: 1, resolved: 18 }, { module: 'CPI', open: 2, resolved: 11 },
      { module: 'BASIS', open: 1, resolved: 6 },
    ],
    top_tcodes: [
      { tcode: 'VA01', description: 'Satış Siparişi Yarat', category: 'Entegrasyon', occurrence_count: 214, incident_id: 'INC-2026-8490' },
      { tcode: 'VL02N', description: 'Teslimat Değiştir', category: 'Uyarlama', occurrence_count: 63, incident_id: 'INC-2026-8490' },
    ],
  },
  {
    tenant_id: 'TNT-1004',
    company_name: 'Karadeniz Lojistik ve Liman İşl. A.Ş.',
    short_name: 'Karadeniz Lojistik',
    sap_system_id: 'KLP (S/4HANA 2021 FPS03)',
    sla_tier: 'Mesai İçi Standart',
    business_hours: '08:30 - 17:30',
    api_key_masked: 'sk_live_1a77••••••••90fe',
    consultants: {
      FI: { primary: 'Selin Yıldız', backup: 'Erkan Aktürk' },
      SD: { primary: 'Ayşe Polat', backup: 'Burak Demirci' },
      BASIS: { primary: 'Murat Kılıç', backup: 'Elif Taş' },
    },
    agent_health: {
      agent_id: 'AGT-KARADENIZ-01', agent_version: '1.4.2', status: 'ONLINE',
      last_heartbeat: '2026-12-03T17:19:50Z', heartbeat_age_sec: 10,
      sap_rfc_ping: 'OK', sap_latency_ms: 31, sqlite_spool_count: 0, sqlite_spool_mb: 0.2,
      last_data_flow: '16:58:12', silence_alert: true,
      warning_reason: 'Mesai saatinde 21 dakikadır sıfır kayıt akışı (normal: ~40 kayıt/15 dk). SAP ping başarılı – dispatcher job kontrol edilmeli.',
    },
    kpi_summary: {
      raw_logs_24h: 980, deduplicated_incidents_24h: 6, noise_reduction_pct: 99.4,
      open_p1_p2: 0, open_p1_p2_delta_pct: -100, sla_compliance_pct: 99.1, avg_resolution_min: 37,
    },
    trend_7d: trend([1020, 1110, 300, 280, 1150, 1080, 980], [5, 6, 1, 1, 6, 7, 6]),
    module_stats: [
      { module: 'FI', open: 1, resolved: 12 }, { module: 'SD', open: 1, resolved: 9 },
      { module: 'BASIS', open: 0, resolved: 5 },
    ],
    top_tcodes: [
      { tcode: 'FB01', description: 'Belge Kaydet', category: 'Kullanıcı Hatası', occurrence_count: 22, incident_id: 'INC-2026-8493' },
    ],
  },
  {
    tenant_id: 'TNT-1005',
    company_name: 'Trakya Otomotiv Yan Sanayi A.Ş.',
    short_name: 'Trakya Otomotiv',
    sap_system_id: 'TOP (S/4HANA 2023 FPS00)',
    sla_tier: '7/24 Kritik Destek',
    business_hours: '00:00 - 24:00 (3 vardiya)',
    api_key_masked: 'sk_live_5d02••••••••a71b',
    consultants: {
      PP: { primary: 'Gökhan Ersoy', backup: 'Onur Çelik' },
      MM: { primary: 'Onur Çelik', backup: 'Ayşe Polat' },
      BASIS: { primary: 'Mert Arslan', backup: 'Hasan Koçak' },
    },
    agent_health: {
      agent_id: 'AGT-TRAKYA-01', agent_version: '1.4.2', status: 'WARNING',
      last_heartbeat: '2026-12-03T17:19:38Z', heartbeat_age_sec: 22,
      sap_rfc_ping: 'FAIL', sap_latency_ms: null, sqlite_spool_count: 12, sqlite_spool_mb: 0.6,
      last_data_flow: '17:07:41', silence_alert: true,
      warning_reason: 'SAP RFC_PING 4 denemede yanıt vermedi (RFC_COMMUNICATION_FAILURE). SAP sistemi erişilemez olabilir.',
    },
    kpi_summary: {
      raw_logs_24h: 3540, deduplicated_incidents_24h: 11, noise_reduction_pct: 99.7,
      open_p1_p2: 2, open_p1_p2_delta_pct: 100, sla_compliance_pct: 97.2, avg_resolution_min: 48,
    },
    trend_7d: trend([3300, 3410, 3120, 2980, 3600, 3720, 3540], [10, 12, 9, 8, 11, 12, 11]),
    module_stats: [
      { module: 'PP', open: 3, resolved: 44 }, { module: 'MM', open: 2, resolved: 19 },
      { module: 'BASIS', open: 2, resolved: 8 }, { module: 'ABAP', open: 1, resolved: 7 },
    ],
    top_tcodes: [
      { tcode: 'MD01N', description: 'MRP Çalıştır (MRP Live)', category: 'Altyapı', occurrence_count: 9, incident_id: 'INC-2026-8496' },
      { tcode: 'CO11N', description: 'Üretim Onayı', category: 'Uyarlama', occurrence_count: 31, incident_id: 'INC-2026-8496' },
    ],
  },
  ...SCALE_TENANTS,
];

export const CONSULTANTS: Consultant[] = [
  { name: 'Burak Demirci', role: 'Kıdemli SD / e-Dönüşüm Danışmanı', modules: ['SD'], active_tickets: 3, capacity: 6 },
  { name: 'Şevval Kaya', role: 'MM / Lojistik Danışmanı', modules: ['MM'], active_tickets: 2, capacity: 6 },
  { name: 'Erkan Aktürk', role: 'Kıdemli FI / CO Danışmanı', modules: ['FI', 'CO'], active_tickets: 4, capacity: 6 },
  { name: 'Selin Yıldız', role: 'FI / CO Danışmanı', modules: ['FI', 'CO'], active_tickets: 1, capacity: 6 },
  { name: 'Onur Çelik', role: 'MM / PP Danışmanı', modules: ['MM', 'PP'], active_tickets: 5, capacity: 6 },
  { name: 'Gökhan Ersoy', role: 'Kıdemli PP / QM Danışmanı', modules: ['PP'], active_tickets: 2, capacity: 5 },
  { name: 'Ayşe Polat', role: 'SD / MM Danışmanı', modules: ['SD', 'MM'], active_tickets: 3, capacity: 6 },
  { name: 'Mert Arslan', role: 'Kıdemli Basis / HANA Uzmanı', modules: ['BASIS'], active_tickets: 2, capacity: 5 },
  { name: 'Hasan Koçak', role: 'Basis / Güvenlik Uzmanı', modules: ['BASIS'], active_tickets: 1, capacity: 5 },
  { name: 'Emre Şahin', role: 'Basis Danışmanı', modules: ['BASIS'], active_tickets: 2, capacity: 5 },
  { name: 'Ayşe Demir', role: 'Kıdemli Basis / HANA Uzmanı', modules: ['BASIS'], active_tickets: 3, capacity: 5 },
  { name: 'Deniz Aksoy', role: 'Basis Danışmanı', modules: ['BASIS'], active_tickets: 2, capacity: 5 },
  { name: 'Kerem Güneş', role: 'Basis Danışmanı', modules: ['BASIS'], active_tickets: 1, capacity: 5 },
  { name: 'Murat Kılıç', role: 'Kıdemli Basis / Güvenlik Uzmanı', modules: ['BASIS'], active_tickets: 2, capacity: 5 },
  { name: 'Elif Taş', role: 'Basis Danışmanı', modules: ['BASIS'], active_tickets: 1, capacity: 5 },
  { name: 'Can Özdemir', role: 'Kıdemli ABAP / CPI Geliştirici', modules: ['ABAP', 'CPI'], active_tickets: 4, capacity: 5 },
];

import { Incident, Tenant } from './models';

/** Teknik başlıkların yerine iş diliyle yazılmış kısa başlıklar */
export const PLAIN_TITLES: Record<string, string> = {
  'INC-2026-8491': 'İhracat faturaları kesilemiyor',
  'INC-2026-8492': 'Depodan gelen 37 mal çıkışı kaydedilemedi',
  'INC-2026-8485': 'Gece çalışan kur farkı işi yarıda kaldı',
  'INC-2026-8494': 'Yeni şirket kodunda masraf yerli sipariş açılamıyor',
  'INC-2026-8495': 'Kapalı döneme mal girişi denendi',
  'INC-2026-8488': 'Haddehanede üretim onayları kaydedilemiyor',
  'INC-2026-8490': 'Bayi portalı siparişleri SAP\'ye gelmiyor',
  'INC-2026-8493': 'Satıcı hesabına doğrudan kayıt denendi',
  'INC-2026-8496': 'SAP sistemine ulaşılamıyor',
  'INC-2026-8497': 'Soğuk zincir ürünlerinde teslimat çıkışı yapılamıyor',
};

export const plainTitle = (i: Incident) => PLAIN_TITLES[i.incident_id] ?? i.short_title;

export type CustomerState = 'you' | 'btc' | 'done';

/** Müşteri için 3 basit durum */
export function customerState(i: Incident): CustomerState {
  if (i.status === 'RESOLVED' || i.status === 'CLOSED') return 'done';
  if (i.status === 'SELF_SERVICE_READY') return 'you';
  return 'btc';
}

export const CUSTOMER_STATE_LABEL: Record<CustomerState, string> = {
  you: 'Sizin adımınız bekleniyor',
  btc: 'BTC ilgileniyor',
  done: 'Çözüldü',
};

export const urgencyLabel = (s: string) => ({ P1: 'Acil', P2: 'Önemli', P3: 'Normal', P4: 'Düşük' } as Record<string, string>)[s];

export type Health = 'ok' | 'warn' | 'crit';

/** Bir müşterinin bağlantı sağlığını tek cümleyle anlatır */
export function tenantHealth(t: Tenant): { level: Health; title: string; detail: string } {
  const a = t.agent_health;
  if (a.sap_rfc_ping === 'FAIL')
    return { level: 'crit', title: "SAP'ye ulaşılamıyor", detail: 'SAP sistemi ping\'lere yanıt vermiyor. Müşterinin Basis ekibine otomatik mail gitti.' };
  if (a.status === 'OFFLINE')
    return { level: 'crit', title: 'Bağlantı koptu', detail: `Müşteri ortamındaki Agent ${Math.floor(a.heartbeat_age_sec / 60)} dakikadır sinyal göndermiyor. Veri kaybı yok, kayıtlar müşteri tarafında bekliyor.` };
  if (a.silence_alert)
    return { level: 'warn', title: 'Veri akışı durdu', detail: 'Mesai saatinde 21 dakikadır hiç kayıt gelmedi, ama SAP ayakta. SAP içindeki gönderici iş kontrol edilmeli.' };
  if (a.sqlite_spool_count >= 250)
    return { level: 'warn', title: 'Veriler gecikmeli geliyor', detail: `${a.sqlite_spool_count} kayıt müşteri tarafında sırada bekliyor. Ağ bağlantısı yavaş.` };
  return { level: 'ok', title: 'Her şey yolunda', detail: 'SAP ayakta, veriler düzenli geliyor.' };
}

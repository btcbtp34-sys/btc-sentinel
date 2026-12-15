import { CONSULTANTS, TENANTS } from './mock-tenants';
import { Consultant, Tenant } from './models';
import { SapSystem } from './systems';

/* =========================================================================
   Organizasyon verisi: danışmanlar, ekipler, yetkiler, nöbet planı, kritik
   hata kuralları, çağrı listesi ve müşteri kullanıcıları. Adlar, telefonlar
   ve adresler uydurmadır.
   ========================================================================= */

export type OrgRole = 'ADMIN' | 'LIDER' | 'DANISMAN';
/** Telefon ve e-postanın tek kaynağı. Kayıt silinmez, pasife alınır. */
export interface OrgConsultant extends Consultant { id: string; email: string; phone: string; orgRole: OrgRole; active: boolean; }
export interface Team { id: string; name: string; desc: string; kind: 'BASIS' | 'UYGULAMA'; leadId: string | null; memberIds: string[]; }
/** Ekip bağı olmadan kişiye özel firma yetkisi; bitiş günü (dahil) boşsa kalıcıdır */
export interface DirectAccess { id: string; consultantId: string; customerId: string; expiresAt: string | null; }
/** weekend: hafta sonunun cumartesi günü (YYYY-AA-GG). customerIds: nöbetçinin o hafta sonu baktığı müşteriler; bir ekipte birden çok nöbetçi olabilir. */
export interface Shift { weekend: string; teamId: string; consultantId: string; customerIds: string[]; }
export type MatchType = 'CONTAINS' | 'EXACT';
export interface CriticalRule { id: string; name: string; key: string; match: MatchType; env: 'PRD' | 'ALL'; customerId: string | null; cooldownMin: number; active: boolean; }
export interface CallEntry { c1: string | null; c2: string | null; }
/** Portal girişi ve kritik hata e-postası alıcıları tek listede */
export interface CustomerUser { id: string; customerId: string; name: string; email: string; portal: boolean; mails: boolean; type: 'TO' | 'CC'; active: boolean; }
export interface AuditEntry { at: number; who: string; text: string; via?: string; }

export interface OrgState {
  consultants: OrgConsultant[];
  teams: Team[];
  customerTeams: Record<string, string[]>;
  access: DirectAccess[];
  shifts: Shift[];
  /** Nöbet penceresi: cuma başlangıç, pazartesi bitiş saati */
  window: { start: string; end: string };
  rules: CriticalRule[];
  calls: Record<string, CallEntry>;
  users: CustomerUser[];
  audit: AuditEntry[];
  newTenants: Tenant[];
  newSystems: SapSystem[];
  /** Çıkarılan sistemler: "tenant:SID" */
  removedSystems: string[];
}

export const asciiSlug = (s: string) => s.toLocaleLowerCase('tr').replace(/[ıİ]/g, 'i').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ş/g, 's').replace(/ö/g, 'o').replace(/ç/g, 'c').replace(/[^a-z0-9]+/g, '.').replace(/^\.|\.$/g, '');

const pad = (n: number) => String(n).padStart(2, '0');
export const isoDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const fromIso = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
/** Ayın cumartesileri (ay: "YYYY-AA") */
export function weekendsOf(month: string): string[] {
  const [y, m] = month.split('-').map(Number);
  const out: string[] = [];
  for (let d = new Date(y, m - 1, 1); d.getMonth() === m - 1; d = addDays(d, 1)) if (d.getDay() === 6) out.push(isoDay(d));
  return out;
}
/** İçinde bulunulan ya da sıradaki nöbetin cumartesisi (pazar → dünkü cumartesi) */
export const comingWeekend = (now: Date) => isoDay(addDays(now, now.getDay() === 0 ? -1 : 6 - now.getDay()));

export const BLANK_TREND = TENANTS[0].trend_7d.map(p => ({ day: p.day, raw: 0, unique: 0 }));

export function seedOrg(now = new Date()): OrgState {
  const consultants: OrgConsultant[] = [
    ...CONSULTANTS.map((c, i): OrgConsultant => ({
      ...c, id: `C-${pad(i + 1)}`, email: `${asciiSlug(c.name)}@btc.com.tr`, phone: `+90 500 000 00 ${pad(i + 11)}`, active: true,
      orgRole: ['Mert Arslan', 'Ayşe Demir', 'Murat Kılıç', 'Erkan Aktürk'].includes(c.name) ? 'LIDER' : 'DANISMAN',
    })),
    { id: 'C-90', name: 'Zeynep Aydın', role: 'Operasyon Yöneticisi', modules: [], active_tickets: 0, capacity: 1, email: 'zeynep.aydin@btc.com.tr', phone: '+90 500 000 00 90', orgRole: 'ADMIN', active: true },
  ];
  const id = (n: string) => consultants.find(c => c.name === n)!.id;

  const teams: Team[] = [
    { id: 'T-A', name: 'Basis Ekip A', desc: '7/24 kritik destek müşterileri', kind: 'BASIS', leadId: id('Mert Arslan'), memberIds: [id('Mert Arslan'), id('Hasan Koçak'), id('Emre Şahin')] },
    { id: 'T-B', name: 'Basis Ekip B', desc: 'Mesai içi + kritik P1 müşterileri', kind: 'BASIS', leadId: id('Ayşe Demir'), memberIds: [id('Ayşe Demir'), id('Deniz Aksoy'), id('Kerem Güneş')] },
    { id: 'T-C', name: 'Basis Ekip C', desc: 'Mesai içi standart müşteriler', kind: 'BASIS', leadId: id('Murat Kılıç'), memberIds: [id('Murat Kılıç'), id('Elif Taş')] },
    { id: 'T-U', name: 'Uygulama Ekibi', desc: 'FI, CO, SD, MM, PP ve ABAP', kind: 'UYGULAMA', leadId: id('Erkan Aktürk'),
      memberIds: ['Erkan Aktürk', 'Selin Yıldız', 'Burak Demirci', 'Şevval Kaya', 'Onur Çelik', 'Gökhan Ersoy', 'Ayşe Polat', 'Can Özdemir'].map(id) },
  ];

  // Hizmet paketi ekibi belirler; ilk 5 müşteri uygulama desteği de alır. Biri bilerek ekipsiz.
  const customerTeams: Record<string, string[]> = {};
  TENANTS.forEach((t, i) => {
    const base = t.sla_tier.startsWith('7/24') ? 'T-A' : t.sla_tier.includes('P1') ? 'T-B' : 'T-C';
    customerTeams[t.tenant_id] = t.short_name === 'Göksu Hidrolik' ? [] : i < 5 ? [base, 'T-U'] : [base];
  });
  const cust = (n: string) => TENANTS.find(t => t.short_name === n)!.tenant_id;

  // Nöbet: bu hafta sonundan itibaren 5 hafta dolu; A ekibinde müşteriler iki nöbetçiye bölünür, B ekibinin 3. haftası bilerek boş
  const rota: Record<string, string[]> = {
    'T-A': [id('Hasan Koçak'), id('Emre Şahin'), id('Mert Arslan')], 'T-B': [id('Deniz Aksoy'), id('Kerem Güneş'), id('Ayşe Demir')], 'T-C': [id('Elif Taş'), id('Murat Kılıç')],
  };
  const first = fromIso(comingWeekend(now));
  const shifts: Shift[] = [];
  for (let w = -3; w < 5; w++) for (const [teamId, people] of Object.entries(rota)) {
    if (teamId === 'T-B' && w === 2) continue;
    const weekend = isoDay(addDays(first, w * 7)), who = (n: number) => people[(((w + n) % people.length) + people.length) % people.length];
    const own = Object.keys(customerTeams).filter(c => customerTeams[c].includes(teamId));
    const some = teamId === 'T-A' ? [cust('Bereket Tekstil'), cust('Trakya Otomotiv')] : own;
    shifts.push({ weekend, teamId, consultantId: who(0), customerIds: some });
    if (some.length < own.length) shifts.push({ weekend, teamId, consultantId: who(1), customerIds: own.filter(c => !some.includes(c)) });
  }

  const calls: Record<string, CallEntry> = {};
  TENANTS.forEach(t => {
    const b = t.consultants['BASIS'];
    calls[t.tenant_id] = { c1: id(b.primary), c2: id(b.backup) };
  });
  calls[cust('Delta Çimento')].c2 = null;
  delete calls[cust('Simurg Yazılım')];
  delete calls[cust('Göksu Hidrolik')];

  const users: CustomerUser[] = TENANTS.flatMap((t): CustomerUser[] => {
    const domain = `${asciiSlug(t.short_name).split('.')[0]}.example`;
    const u = (n: number, name: string, local: string, portal: boolean, type: 'TO' | 'CC'): CustomerUser =>
      ({ id: `U-${t.tenant_id.slice(4)}-${n}`, customerId: t.tenant_id, name, email: `${local}@${domain}`, portal, mails: true, type, active: true });
    return [u(1, 'Ahmet Yılmaz', 'ahmet.yilmaz', true, 'TO'), u(2, 'SAP Destek Grubu', 'sap-destek', false, 'TO'), u(3, 'Nilgün Ateş', 'nilgun.ates', false, 'CC')];
  });

  return {
    consultants, teams, customerTeams, shifts, calls, users,
    window: { start: '18:00', end: '08:30' },
    access: [
      { id: 'DA-1', consultantId: id('Emre Şahin'), customerId: cust('Yıldızeli Kimya'), expiresAt: isoDay(addDays(now, 7)) },
      { id: 'DA-2', consultantId: id('Elif Taş'), customerId: cust('Orion İlaç'), expiresAt: null },
      { id: 'DA-3', consultantId: id('Kerem Güneş'), customerId: cust('Nova Elektronik'), expiresAt: isoDay(addDays(now, -2)) },
    ],
    rules: [
      { id: 'KR-01', name: 'Sunucu yanıt vermiyor', key: 'Yanıt yok', match: 'CONTAINS', env: 'PRD', customerId: null, cooldownMin: 30, active: true },
      { id: 'KR-02', name: 'Agent bağlantısı kesildi', key: 'Bağlantı yok', match: 'CONTAINS', env: 'PRD', customerId: null, cooldownMin: 30, active: true },
      { id: 'KR-03', name: 'ABAP bellek yetersiz', key: 'TSV_TNEW_PAGE_ALLOC_FAILED', match: 'CONTAINS', env: 'PRD', customerId: null, cooldownMin: 15, active: true },
      { id: 'KR-04', name: 'Veritabanı SQL hatası', key: 'DBIF_RSQL_SQL_ERROR', match: 'CONTAINS', env: 'PRD', customerId: null, cooldownMin: 15, active: true },
      { id: 'KR-05', name: 'HANA log alanı doldu', key: 'Log volume full', match: 'CONTAINS', env: 'ALL', customerId: null, cooldownMin: 30, active: true },
      { id: 'KR-06', name: 'Program zaman aşımı', key: 'TIME_OUT', match: 'EXACT', env: 'PRD', customerId: null, cooldownMin: 60, active: false },
    ],
    audit: [
      { at: +now - 26 * 60000, who: 'Zeynep Aydın', text: 'Emre Şahin için Yıldızeli Kimya özel yetkisi tanımlandı.' },
      { at: +now - 190 * 60000, who: 'Zeynep Aydın', text: 'KR-06 Program zaman aşımı kuralı pasife alındı.' },
      { at: +now - 26 * 3600000, who: 'Ayşe Demir', text: 'Basis Ekip B nöbet planı güncellendi.' },
    ],
    newTenants: [], newSystems: [], removedSystems: [],
  };
}

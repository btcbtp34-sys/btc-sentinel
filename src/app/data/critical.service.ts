import { Injectable, computed, inject, untracked } from '@angular/core';
import { TENANTS } from './mock-tenants';
import { OrgService, stored } from './org.service';
import { CriticalRule, OrgConsultant } from './org-seed';
import { SentinelDataService } from './sentinel-data.service';
import { Env } from './systems';

export type CritStatus = 'ACIK' | 'USTLENILDI' | 'ISLEMDE' | 'MUSTERI' | 'COZULDU';
export type CallState = 'ARANIYOR_1' | 'ONAY_1' | 'ARANIYOR_2' | 'ONAY_2' | 'ULASILAMADI' | 'DURDURULDU' | 'LISTE_YOK';
export interface CallStep { at: number; step: 1 | 2; consultantId: string | null; phone: string; result: string; tone: 'wait' | 'ok' | 'bad' | 'skip'; }
export interface Activity { at: number; who: string; kind: 'SISTEM' | 'USTLENDI' | 'ISLEM' | 'COZULDU' | 'IC_NOT' | 'DEVIR' | 'MUSTERI'; text: string; visible: boolean; via?: string; }
export interface MailLog { at: number; to: string[]; cc: string[]; subject: string; body: string; ok: boolean; }
export interface CriticalTicket {
  id: string; customerId: string; sid: string; env: Env; ruleId: string; key: string; summary: string; source: string;
  status: CritStatus; ownerId: string | null; createdAt: number; resolvedAt?: number; count: number; alarmId?: string;
  call: CallState; callLog: CallStep[]; activities: Activity[]; mails: MailLog[];
}

/** BTC ekibinin ve müşterinin gördüğü durum adları */
export const CRIT_STATUS: Record<CritStatus, { label: string; customer: string; tone: string }> = {
  ACIK: { label: 'Açık', customer: 'Açık', tone: 'red' },
  USTLENILDI: { label: 'Üzerine alındı', customer: 'İnceleniyor', tone: 'blue' },
  ISLEMDE: { label: 'İşlemde', customer: 'İşlemde', tone: 'violet' },
  MUSTERI: { label: 'Müşteri bekleniyor', customer: 'Sizden bilgi bekleniyor', tone: 'amber' },
  COZULDU: { label: 'Çözüldü', customer: 'Çözüldü', tone: 'green' },
};
export const CALL_LABEL: Record<CallState, { label: string; tone: string }> = {
  ARANIYOR_1: { label: 'Danışman 1 aranıyor', tone: 'amber' },
  ONAY_1: { label: 'Danışman 1 onayladı', tone: 'green' },
  ARANIYOR_2: { label: 'Danışman 2 aranıyor', tone: 'amber' },
  ONAY_2: { label: 'Danışman 2 onayladı', tone: 'green' },
  ULASILAMADI: { label: 'Ulaşılamadı', tone: 'red' },
  DURDURULDU: { label: 'Ekrandan üstlenildi', tone: 'gray' },
  LISTE_YOK: { label: 'Çağrı listesi yok', tone: 'red' },
};
export const isRinging = (t: CriticalTicket) => t.call === 'ARANIYOR_1' || t.call === 'ARANIYOR_2';
export const isUnreached = (t: CriticalTicket) => t.status !== 'COZULDU' && !t.ownerId && (t.call === 'ULASILAMADI' || t.call === 'LISTE_YOK');
export const ago = (ms: number) => {
  const m = Math.max(0, Math.floor(ms / 60000));
  return m < 1 ? '1 dk altı' : m < 60 ? `${m} dk` : m < 1440 ? `${Math.floor(m / 60)} sa ${m % 60} dk` : `${Math.floor(m / 1440)} gün ${Math.floor((m % 1440) / 60)} sa`;
};

const KEY = 'btc-sentinel-critical-v3';
const norm = (s: string) => s.trim().toLocaleLowerCase('tr');
export const ruleHits = (r: Pick<CriticalRule, 'match' | 'key'>, text: string) => (r.match === 'EXACT' ? norm(text) === norm(r.key) : norm(text).includes(norm(r.key)));

/** Kritik hatalar: kural eşleştirme, çağrı sırası (her zaman şirket listesi), üstlenme, işlem ve müşteri e-postası */
@Injectable({ providedIn: 'root' })
export class CriticalService {
  private org = inject(OrgService);
  private data = inject(SentinelDataService);
  readonly all = stored<CriticalTicket[]>(KEY, () => this.seed());

  /** Oturumun görebildiği kayıtlar. Üstlenilen kayıt, nöbet ya da yetki bitse de kapanana kadar sahibinde kalır. */
  readonly visible = computed(() => {
    const me = this.data.session()?.consultantId, scope = this.data.scope();
    return this.all().filter(t => scope.has(t.customerId) || (!!me && t.ownerId === me && t.status !== 'COZULDU'));
  });
  readonly open = computed(() => this.visible().filter(t => t.status !== 'COZULDU'));
  readonly unreached = computed(() => this.visible().filter(isUnreached));

  reset() { this.all.set(this.seed()); }
  private get me(): OrgConsultant | null { return this.org.consultant(this.data.session()?.consultantId); }
  private find(id: string) { return this.all().find(t => t.id === id)!; }
  private patch(id: string, f: (t: CriticalTicket) => Partial<CriticalTicket>) { this.all.update(l => l.map(t => (t.id === id ? { ...t, ...f(t) } : t))); }
  private stopCall(t: CriticalTicket, why: string): Partial<CriticalTicket> {
    return isRinging(t) ? { call: 'DURDURULDU', callLog: this.endRing(t, why, 'skip') } : {};
  }
  customerName(id: string) { return this.data.tenantById(id)?.short_name ?? id; }

  /** Kaydı devralabilecek kişiler: aynı müşteriye yetkisi olan etkin Basis danışmanları */
  eligible(t: CriticalTicket) { return this.org.consultants().filter(c => c.active && c.modules.includes('BASIS') && c.id !== t.ownerId && this.org.scopeOf(c.id).has(t.customerId)); }

  /* ---- Üzerine al / işlem / devir ---- */
  claim(id: string) {
    const me = this.me, t = this.find(id);
    if (!me || t.status === 'COZULDU') return;
    const via = this.org.viaOf(me.id, t.customerId);
    this.patch(id, x => ({
      ownerId: me.id, status: 'USTLENILDI', ...this.stopCall(x, 'Arama durduruldu: ekrandan üstlenildi'),
      activities: [...x.activities, { at: Date.now(), who: me.name, kind: 'USTLENDI', text: 'Kaydı üzerine aldı, inceleme başladı.', visible: true, via }],
    }));
    if (t.alarmId) this.data.assignSolman(t.alarmId, me.name);
    this.org.log(me.name, `${id} kaydını üzerine aldı (${this.customerName(t.customerId)}).`, via);
    this.mail(id, 'Müdahale başladı', `Tespit edilen hata: ${t.summary}\n${me.name} kaydı üzerine aldı ve müdahaleye başladı.`);
  }

  addAction(id: string, text: string, status: CritStatus, toCustomer: boolean) {
    const me = this.me, t = this.find(id);
    if (!me) return;
    const via = this.org.viaOf(me.id, t.customerId), at = Date.now();
    if (!toCustomer) {
      this.patch(id, x => ({ activities: [...x.activities, { at, who: me.name, kind: 'IC_NOT', text, visible: false, via }] }));
      this.data.notify('Müşteri bu notu görmez, e-posta gitmedi.', 'success', 'Ekip içi not eklendi');
      return;
    }
    const done = status === 'COZULDU';
    this.patch(id, x => ({ status, ...(done ? { resolvedAt: at } : {}), activities: [...x.activities, { at, who: me.name, kind: done ? 'COZULDU' : 'ISLEM', text, visible: true, via }] }));
    if (done && t.alarmId) this.data.closeSolman(t.alarmId, me.name);
    this.org.log(me.name, `${id} için işlem girdi: ${CRIT_STATUS[status].label}.`, via);
    this.mail(id, done ? 'Kayıt çözüldü' : 'Güncelleme', `${text}\nDurum: ${CRIT_STATUS[status].customer}`);
  }

  reassign(id: string, toId: string) {
    const to = this.org.consultant(toId), t = this.find(id), by = this.data.me();
    if (!to) return;
    this.patch(id, x => ({
      ownerId: toId, status: x.status === 'ACIK' ? 'USTLENILDI' : x.status, ...this.stopCall(x, 'Arama durduruldu: kayıt atandı'),
      activities: [...x.activities, { at: Date.now(), who: by, kind: 'DEVIR', text: `Kayıt ${to.name} danışmanına devredildi.`, visible: true }],
    }));
    if (t.alarmId) this.data.assignSolman(t.alarmId, to.name);
    this.org.log(by, `${id} kaydını ${to.name} danışmanına devretti.`);
    this.data.notify(`${id} artık ${to.name} üzerinde.`, 'success', 'Devredildi');
  }
  ownedOpen(consultantId: string) { return this.all().filter(t => t.ownerId === consultantId && t.status !== 'COZULDU'); }
  /** Danışman pasife alınırken açık kayıtları devreder ya da havuza düşürür */
  release(fromId: string, toId: string | null) {
    const to = this.org.consultant(toId);
    for (const t of this.ownedOpen(fromId)) this.patch(t.id, x => ({
      ownerId: to?.id ?? null, status: to ? x.status : 'ACIK',
      activities: [...x.activities, { at: Date.now(), who: this.data.me(), kind: 'DEVIR', text: to ? `Kayıt ${to.name} danışmanına devredildi.` : 'Kayıt yeniden atama bekliyor.', visible: !!to }],
    }));
  }
  customerMessage(id: string, who: string, text: string) {
    this.patch(id, x => ({ activities: [...x.activities, { at: Date.now(), who, kind: 'MUSTERI', text, visible: true }] }));
  }

  /* ---- Çağrı sırası ---- */
  callAck(id: string) {
    this.patch(id, t => (isRinging(t) ? { call: t.call === 'ARANIYOR_1' ? 'ONAY_1' : 'ONAY_2', callLog: this.endRing(t, "Açtı, 1'e basıp onayladı", 'ok') } : {}));
  }
  callFail(id: string, reason: string) {
    const t = this.find(id);
    if (!isRinging(t)) return;
    const log = this.endRing(t, reason, 'bad');
    this.patch(id, () => (t.call === 'ARANIYOR_1' ? this.ring(t.customerId, log, 2) : { call: 'ULASILAMADI', callLog: log }));
    if (this.find(id).call === 'ULASILAMADI') this.escalate(id);
  }
  /** Süren aramayı sonuçlandırır */
  private endRing(t: CriticalTicket, result: string, tone: CallStep['tone']): CallStep[] {
    return t.callLog.map(s => (s.tone === 'wait' ? { ...s, at: Date.now(), result, tone } : s));
  }
  /** Sıradaki geçerli kişiyi arar; pasif ya da telefonsuz kişi denenmeden atlanır */
  private ring(customerId: string, log: CallStep[], from: 1 | 2): Pick<CriticalTicket, 'call' | 'callLog'> {
    const e = this.org.callOf(customerId), at = Date.now();
    if (!e.c1 && !e.c2) return { call: 'LISTE_YOK', callLog: log };
    const out = [...log];
    for (const step of ([1, 2] as const).filter(s => s >= from)) {
      const c = this.org.consultant(step === 1 ? e.c1 : e.c2);
      if (c?.active && c.phone) return { call: step === 1 ? 'ARANIYOR_1' : 'ARANIYOR_2', callLog: [...out, { at, step, consultantId: c.id, phone: c.phone, result: 'Aranıyor…', tone: 'wait' }] };
      out.push({ at, step, consultantId: c?.id ?? null, phone: c?.phone ?? '', result: !c ? 'Tanımlı değil, atlandı' : !c.active ? 'Pasif danışman, atlandı' : 'Telefonu yok, atlandı', tone: 'skip' });
    }
    return { call: 'ULASILAMADI', callLog: out };
  }
  private escalate(id: string) {
    const t = this.find(id), teamIds = this.org.customerTeams()[t.customerId] ?? [];
    const leads = this.org.teams().filter(x => x.kind === 'BASIS' && teamIds.includes(x.id)).map(x => this.org.consultant(x.leadId)?.name).filter(Boolean);
    const who = [...leads, 'Backoffice'].join(' ve ');
    this.patch(id, x => ({ activities: [...x.activities, { at: Date.now(), who: 'BTC Sentinel', kind: 'SISTEM', text: `Aranacak kişilere ulaşılamadı. ${who} için acil e-posta gönderildi.`, visible: false }] }));
    this.data.notify(`${who} acil e-posta ile uyarıldı.`, 'error', `${id}: ulaşılamadı`);
  }

  /* ---- Alarm → kural → kayıt ---- */
  match(text: string, env: Env, customerId: string) {
    return this.org.rules().find(r => r.active && (r.env === 'ALL' || env === 'PRD') && (!r.customerId || r.customerId === customerId) && ruleHits(r, text)) ?? null;
  }
  /** Gelen alarmı işler (Kritik Hata Kuralları ekranındaki deneme alanı da bunu çağırır) */
  ingest(a: { customerId: string; sid: string; env: Env; source: string; text: string }): { rule: CriticalRule | null; ticket: CriticalTicket | null; merged: boolean } {
    const rule = this.match(a.text, a.env, a.customerId);
    if (!rule) return { rule: null, ticket: null, merged: false };
    const now = Date.now();
    // Bekleme süresi içinde aynı sistem ve kural: yeniden aranmaz, mevcut kayda eklenir
    const same = this.all().find(t => t.customerId === a.customerId && t.sid === a.sid && t.ruleId === rule.id && t.status !== 'COZULDU' && now - t.createdAt < rule.cooldownMin * 60000);
    if (same) {
      this.patch(same.id, t => ({ count: t.count + 1 }));
      return { rule, ticket: this.find(same.id), merged: true };
    }
    const id = this.org.nextId('KRT-', this.all().map(t => t.id));
    const t: CriticalTicket = {
      id, customerId: a.customerId, sid: a.sid, env: a.env, ruleId: rule.id, key: rule.key, summary: rule.name, source: a.source, status: 'ACIK', ownerId: null, createdAt: now, count: 1,
      ...this.ring(a.customerId, [], 1),
      activities: [{ at: now, who: 'BTC Sentinel', kind: 'SISTEM', text: `Kritik hata algılandı: ${a.text}`, visible: true }], mails: [],
    };
    this.all.update(l => [t, ...l]);
    if (isUnreached(t)) this.escalate(id);
    return { rule, ticket: this.find(id), merged: false };
  }

  /* ---- Müşteri e-postası ---- */
  private compose(t: CriticalTicket, title: string, text: string, at: number): MailLog {
    const to = this.org.usersOf(t.customerId).filter(u => u.active && u.mails && u.email);
    const owner = this.org.consultant(t.ownerId);
    return {
      at, ok: to.length > 0, to: to.filter(u => u.type === 'TO').map(u => u.email), cc: to.filter(u => u.type === 'CC').map(u => u.email),
      // Konu sabit kalır: müşterinin kutusunda tek yazışma zinciri oluşur
      subject: `[BTC Sentinel #${t.id}] ${this.customerName(t.customerId)} (${t.sid}-${t.env}) - Kritik Sistem Uyarısı`,
      body: `Merhaba,\n\n${title}\nKayıt no: ${t.id}\nSistem: ${t.sid} / ${t.env}\n\n${text}${owner ? `\n\nİlgilenen danışman: ${owner.name} (${owner.email})` : ''}\n\nBTC Sentinel`,
    };
  }
  private mail(id: string, title: string, text: string) {
    const m = this.compose(this.find(id), title, text, Date.now());
    this.patch(id, t => ({ mails: [...t.mails, m] }));
    if (m.ok) this.data.notify(`${[...m.to, ...m.cc].join(', ')} (örnek gönderim)`, 'success', 'Müşteriye e-posta gitti');
    else this.data.notify('Bu müşteride bildirim alıcısı yok. Backoffice, Müşteriler ekranından ekleyin.', 'error', 'E-posta gönderilemedi');
  }

  /* ---- Örnek kayıtlar ---- */
  private seed(): CriticalTicket[] {
    return untracked(() => {
      const now = Date.now(), min = 60000;
      type Log = [step: 1 | 2, after: number, result: string, tone: CallStep['tone']];
      type Act = [after: number, who: string, kind: Activity['kind'], text: string, visible?: boolean];
      const mk = (n: number, customer: string, ruleId: string, source: string, text: string, age: number, call: CallState, log: Log[], status: CritStatus = 'ACIK', owner = '', acts: Act[] = [], extra: Partial<CriticalTicket> = {}): CriticalTicket => {
        const customerId = TENANTS.find(t => t.short_name === customer)!.tenant_id, rule = this.org.rules().find(r => r.id === ruleId);
        const createdAt = now - age * min, e = this.org.callOf(customerId);
        const t: CriticalTicket = {
          id: `KRT-${n}`, customerId, env: 'PRD', sid: this.org.systems().find(s => s.tenant_id === customerId && s.env === 'PRD')?.sid ?? '', ruleId, key: rule?.key ?? '', summary: rule?.name ?? '', source,
          status, ownerId: this.org.byName(owner)?.id ?? null, createdAt, count: 1 + (n % 4), call,
          callLog: log.map(([step, m, result, tone]) => { const p = this.org.consultant(step === 1 ? e.c1 : e.c2); return { at: createdAt + m * min, step, consultantId: p?.id ?? null, phone: p?.phone ?? '', result, tone }; }),
          activities: [{ at: createdAt, who: 'BTC Sentinel', kind: 'SISTEM', text: `Kritik hata algılandı: ${text}`, visible: true },
            ...acts.map(([m, who, kind, x, visible = true]): Activity => ({ at: createdAt + m * min, who, kind, text: x, visible, ...(this.org.byName(who) ? { via: 'Ekip' } : {}) }))],
          mails: [], ...extra,
        };
        t.mails = t.activities.filter(a => a.visible && ['USTLENDI', 'ISLEM', 'COZULDU'].includes(a.kind))
          .map(a => this.compose(t, a.kind === 'USTLENDI' ? 'Müdahale başladı' : a.kind === 'COZULDU' ? 'Kayıt çözüldü' : 'Güncelleme', a.text, a.at));
        return t;
      };
      const ok = "Açtı, 1'e basıp onayladı", none = 'Yanıt vermedi', took = 'Kaydı üzerine aldı, inceleme başladı.';
      return [
        mk(1049, 'Bereket Tekstil', 'KR-01', 'SAP Sağlık', 'SAP uygulama sunucusu: Yanıt yok (RFC ping 4/4 başarısız)', 4, 'ARANIYOR_1', [[1, 0, 'Aranıyor…', 'wait']], 'ACIK', '', [], { alarmId: 'SM-3121' }),
        mk(1048, 'Nova Elektronik', 'KR-02', 'Agent', 'Sentinel Agent: Bağlantı yok (7 dakikadır sinyal gelmiyor)', 9, 'ARANIYOR_2', [[1, 0, none, 'bad'], [2, 1, 'Aranıyor…', 'wait']], 'ACIK', '', [], { alarmId: 'SM-3122' }),
        mk(1047, 'Simurg Yazılım', 'KR-04', 'ST22', 'DBIF_RSQL_SQL_ERROR, program SAPLSBAL_DB', 17, 'LISTE_YOK', []),
        mk(1046, 'Yıldızeli Kimya', 'KR-03', 'ST22', 'TSV_TNEW_PAGE_ALLOC_FAILED, program ZFI_MIZAN', 26, 'ULASILAMADI', [[1, 0, none, 'bad'], [2, 1, 'Telesekreter: onay tuşuna basılmadı', 'bad']], 'ACIK', '',
          [[2, 'BTC Sentinel', 'SISTEM', 'Aranacak kişilere ulaşılamadı. Ayşe Demir ve Backoffice için acil e-posta gönderildi.', false]]),
        mk(1045, 'Anadolu Enerji', 'KR-03', 'ST22', 'TSV_TNEW_PAGE_ALLOC_FAILED, program RFUMSV00', 52, 'ONAY_1', [[1, 0, ok, 'ok']], 'ISLEMDE', 'Emre Şahin', [
          [6, 'Emre Şahin', 'USTLENDI', took],
          [18, 'Emre Şahin', 'IC_NOT', 'ST02: genişletilmiş bellek %98 dolu. ztta/roll_extension değişikliği için takım lideri onayı gerekiyor.', false],
          [31, 'Emre Şahin', 'ISLEM', 'Belleği dolduran KDV raporu durduruldu. Bellek ayarı yapıldıktan sonra yeniden çalıştırılacak.'],
        ]),
        mk(1044, 'Trakya Otomotiv', 'KR-01', 'SAP Sağlık', 'SAP RFC_PING: Yanıt yok (RFC_COMMUNICATION_FAILURE)', 74, 'ONAY_2', [[1, 0, 'Hat meşgul', 'bad'], [2, 1, ok, 'ok']], 'USTLENILDI', 'Hasan Koçak', [[5, 'Hasan Koçak', 'USTLENDI', took]]),
        mk(1043, 'Karadeniz Lojistik', 'KR-04', 'ST22', 'DBIF_RSQL_SQL_ERROR, program SAPMV45A', 130, 'ONAY_1', [[1, 0, ok, 'ok']], 'MUSTERI', 'Elif Taş', [
          [8, 'Elif Taş', 'USTLENDI', took], [40, 'Elif Taş', 'ISLEM', 'Veritabanı bağlantısını yenilemek için 10 dakikalık kesinti gerekiyor. Uygun saati bildirmenizi rica ederiz.'],
        ]),
        mk(1042, 'Bereket Tekstil', 'KR-04', 'ST22', 'DBIF_RSQL_SQL_ERROR, program ZMM_STOK_RAPOR', 1510, 'ONAY_1', [[1, 0, ok, 'ok']], 'COZULDU', 'Mert Arslan', [
          [4, 'Mert Arslan', 'USTLENDI', took], [22, 'Mert Arslan', 'ISLEM', 'Hatanın stok raporundaki sorgudan geldiği bulundu, rapor geçici olarak kapatıldı.'],
          [25, 'Mert Arslan', 'IC_NOT', 'Sorgu indeks kullanmıyor, ABAP ekibine iletildi.', false], [68, 'Mert Arslan', 'COZULDU', 'Sorgu düzeltildi, rapor yeniden açıldı. Hata tekrarlamadı.'],
        ], { resolvedAt: now - 1442 * min }),
        mk(1041, 'Ege Gıda', 'KR-05', 'HANA Cockpit', 'HANA: Log volume full, yedekleme durdu', 2960, 'ONAY_1', [[1, 0, ok, 'ok']], 'COZULDU', 'Mert Arslan', [
          [3, 'Mert Arslan', 'USTLENDI', took], [35, 'Mert Arslan', 'COZULDU', 'Log alanı boşaltıldı, yedekleme yeniden başlatıldı.'],
        ], { resolvedAt: now - 2925 * min }),
        mk(1040, 'Bereket Tekstil', 'KR-05', 'HANA Cockpit', 'HANA: Log volume full, doluluk %96', 3010, 'ONAY_1', [[1, 0, ok, 'ok']], 'MUSTERI', 'Emre Şahin', [
          [5, 'Emre Şahin', 'USTLENDI', took], [24, 'Emre Şahin', 'ISLEM', 'Log alanında geçici yer açıldı, kayıt girişi devam ediyor.'],
          [26, 'Emre Şahin', 'IC_NOT', 'Log yedekleri 15 dakikada bir alınmıyor, backint ayarı kontrol edilecek.', false], [90, 'Emre Şahin', 'ISLEM', 'Kalıcı çözüm için diskin 200 GB büyütülmesi gerekiyor. Onayınızı ve uygun saati rica ederiz.'],
        ]),
        mk(1039, 'Bereket Tekstil', 'KR-03', 'ST22', 'TSV_TNEW_PAGE_ALLOC_FAILED, program RSBTCPRIDX', 7300, 'ONAY_2', [[1, 0, none, 'bad'], [2, 1, ok, 'ok']], 'COZULDU', 'Hasan Koçak', [
          [6, 'Hasan Koçak', 'USTLENDI', took], [41, 'Hasan Koçak', 'ISLEM', 'Belleği dolduran gece işi durduruldu.'], [115, 'Hasan Koçak', 'COZULDU', 'Bellek ayarı artırıldı, iş yeniden çalıştırıldı ve sorunsuz bitti.'],
        ], { resolvedAt: now - 7185 * min }),
        mk(1038, 'Anadolu Enerji', 'KR-02', 'Agent', 'Sentinel Agent: Bağlantı yok (VPN kesintisi)', 11600, 'ONAY_1', [[1, 0, ok, 'ok']], 'COZULDU', 'Mert Arslan', [
          [4, 'Mert Arslan', 'USTLENDI', took], [38, 'Mert Arslan', 'COZULDU', 'VPN bağlantısı yenilendi, izleme verileri yeniden geliyor.'],
        ], { resolvedAt: now - 11562 * min }),
      ];
    });
  }
}

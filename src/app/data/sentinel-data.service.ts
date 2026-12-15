import { Injectable, computed, inject, signal } from '@angular/core';
import { OrgService, Scope } from './org.service';
import { ALERTS, CANNED_ANSWERS, DEDUP_RULES, IGNORE_RULES, RAG_DOCS } from './mock-ops';
import { INCIDENTS } from './mock-incidents';
import { SOLMAN_ALERTS, SolmanAlert } from './solman';
import { systemRows } from './systems';
import { Alert, ChatMessage, Incident, IncidentStatus, Tenant } from './models';

/** Dört ayrı giriş: müşteri, danışman, takım lideri ve backoffice */
export type Role = 'customer' | 'consultant' | 'lead' | 'backoffice';
export interface Session {
  role: Role; name: string; title: string; initials: string; email: string;
  /** Müşteri kullanıcısının şirketi */
  tenantId?: string;
  /** BTC çalışanının danışman kaydı (bkz. OrgService) */
  consultantId?: string;
  /** Demo saati: nöbet senaryosu için */
  demoAt?: number;
}

export const ROLE_INFO: Record<Role, { label: string; app: string; desc: string; icon: string; home: string; login: string; areas: string[] }> = {
  customer: { label: 'Müşteri', app: 'Müşteri Portalı', desc: 'SAP sistemlerinizin durumunu ve kritik hataları izleyin.', icon: 'building', home: '/portal/izleme', login: '/giris/musteri', areas: ['portal'] },
  consultant: { label: 'Danışman', app: 'Danışman Ekranı', desc: 'Sorumlu olduğunuz müşterilerin kayıtlarını yönetin.', icon: 'monitor', home: '/merkez/kritik', login: '/giris/danisman', areas: ['home', 'merkez', 'portal'] },
  lead: { label: 'Takım lideri', app: 'Takım Lideri Ekranı', desc: 'Ekibinizin yükünü, nöbetini ve müşterilerini izleyin.', icon: 'users', home: '/', login: '/giris/takim-lideri', areas: ['home', 'merkez', 'ekip', 'portal'] },
  backoffice: { label: 'Backoffice', app: 'Backoffice', desc: 'Ekipleri, yetkileri, nöbeti ve kritik hata kurallarını yönetin.', icon: 'settings', home: '/backoffice', login: '/giris/backoffice', areas: ['backoffice', 'home', 'merkez', 'portal'] },
};
const SESSION_KEY = 'btc-sentinel-session-v3';

/**
 * Prototip veri katmanı. Gerçek sistemde BTC Sentinel Core REST API'si (tenant_id filtresi
 * API Gateway'de zorlanır) bu servisin yerini alır.
 */
@Injectable({ providedIn: 'root' })
export class SentinelDataService {
  private readonly org = inject(OrgService);

  /** Oturum (prototip: tarayıcıda saklanır) */
  readonly session = signal<Session | null>(this.loadSession());
  readonly me = computed(() => this.session()?.name ?? '');

  /** Oturumun görebildiği müşteriler. Aşağıdaki bütün listeler bu kapsama göre süzülür. */
  readonly scope = computed<Scope>(() => {
    const s = this.session();
    if (s?.consultantId) return this.org.scopeOf(s.consultantId);
    const own = new Set<string>(s?.tenantId ? [s.tenantId] : []);
    return { all: false, onCall: false, team: own, direct: new Set<string>(), has: id => own.has(id) };
  });
  /** Müşteri filtresi: boş = hepsi, '@ekip' = kendi ekibim, '@ozel' = özel yetkililerim, yoksa müşteri kimliği */
  inTenant(filter: string, id: string) {
    const s = this.scope();
    return !filter || (filter === '@ekip' ? s.team.has(id) : filter === '@ozel' ? s.direct.has(id) : filter === id);
  }
  /** Kısayollar yalnızca bir şeyi daraltıyorsa gösterilir */
  readonly canFocus = computed(() => { const s = this.scope(); return !!s.team.size && (s.all || s.direct.size > 0); });

  readonly tenants = computed<Tenant[]>(() => { const s = this.scope(); return this.org.tenants().filter(t => s.has(t.tenant_id)); });
  private readonly allIncidents = signal<Incident[]>(INCIDENTS);
  private readonly allAlerts = signal<Alert[]>(ALERTS);
  private staffName() { const s = this.session(); return s?.consultantId ? s.name : ''; }
  private active = (i: Incident) => !['AI_TRIAGED', 'RESOLVED', 'CLOSED'].includes(i.status);
  /** Üzerinde olan kayıt, müşteri kapsamı dışında kalsa da kişide görünmeye devam eder */
  readonly incidents = computed(() => { const s = this.scope(), me = this.staffName(); return this.allIncidents().filter(i => s.has(i.tenant_id) || (!!me && this.active(i) && i.assigned_consultant.name === me)); });
  readonly alerts = computed(() => { const s = this.scope(); return this.allAlerts().filter(a => s.has(a.tenant_id)); });
  /** Atama yapılabilecek (etkin) danışmanlar */
  readonly consultants = computed(() => this.org.consultants().filter(c => c.active && c.orgRole !== 'ADMIN'));
  readonly ragDocs = signal(RAG_DOCS);
  readonly dedupRules = signal(DEDUP_RULES);
  readonly ignoreRules = signal(IGNORE_RULES);
  /** Müşteri SolMan'lerinden gelen e-posta alarmları (tekilleştirilmiş) */
  private readonly allSolman = signal(SOLMAN_ALERTS);
  readonly solman = computed(() => { const s = this.scope(), me = this.staffName(); return this.allSolman().filter(a => s.has(a.tenant_id) || (!!me && !a.closed && a.acknowledged_by === me)); });

  /** SAP sistemleri ve olağan ölçümleri; canlı oynama metrics.ts > liveRow ile eklenir */
  readonly systems = computed(() => { const s = this.scope(); return this.org.systems().filter(x => s.has(x.tenant_id)); });
  readonly systemRows = computed(() => systemRows(this.systems(), this.tenants()));

  /** Müşteri portalında oturum açmış kiracı (Tenant Isolation simülasyonu) */
  readonly currentTenantId = signal(this.session()?.tenantId ?? 'TNT-1001');
  readonly currentTenant = computed(() => this.tenants().find(t => t.tenant_id === this.currentTenantId()) ?? this.tenants()[0] ?? this.org.tenants()[0]);
  readonly tenantIncidents = computed(() => this.incidents().filter(i => i.tenant_id === this.currentTenant().tenant_id));

  private loadSession(): Session | null {
    try {
      const s: Session | null = JSON.parse(localStorage.getItem(SESSION_KEY) ?? 'null');
      if (!s || !ROLE_INFO[s.role] || (s.role === 'customer' ? !s.tenantId : !this.org.consultant(s.consultantId)?.active)) return null;
      this.org.demoAt.set(s.demoAt ?? null);
      return s;
    } catch { return null; }
  }

  login(s: Session) {
    this.org.demoAt.set(s.demoAt ?? null);
    this.session.set(s);
    localStorage.setItem(SESSION_KEY, JSON.stringify(s));
    this.currentTenantId.set(s.tenantId ?? this.tenants()[0]?.tenant_id ?? 'TNT-1001');
  }

  logout() {
    this.session.set(null);
    this.org.demoAt.set(null);
    localStorage.removeItem(SESSION_KEY);
  }

  /** Müşteri rolleri yalnızca kendi şirketini görür; BTC ekibi kapsamındaki müşterilerden seçebilir */
  readonly tenantLocked = computed(() => !this.session()?.consultantId);

  readonly toasts = signal<{ id: number; type: 'success' | 'info' | 'warn' | 'error'; title: string; text: string }[]>([]);
  private toastId = 0;

  notify(text: string, type: 'success' | 'info' | 'warn' | 'error' = 'success', title = 'Tamam') {
    const id = ++this.toastId;
    this.toasts.update(t => [...t, { id, type, title, text }]);
    setTimeout(() => this.toasts.update(t => t.filter(x => x.id !== id)), 4800);
  }

  tenantById(id: string) { return this.org.tenants().find(t => t.tenant_id === id); }

  updateIncident(id: string, patch: Partial<Incident>) {
    this.allIncidents.update(list => list.map(i => (i.incident_id === id ? { ...i, ...patch } : i)));
  }

  setStatus(id: string, status: IncidentStatus, label: string, actor: string, action: string) {
    const inc = this.allIncidents().find(i => i.incident_id === id);
    if (!inc) return;
    this.updateIncident(id, {
      status, status_label: label,
      timeline: [...inc.timeline, { time: this.now(), actor, action, kind: actor.includes('Key User') ? 'customer' : 'consultant' }],
    });
  }

  addComment(id: string, actor: string, text: string, kind: 'customer' | 'consultant') {
    const inc = this.allIncidents().find(i => i.incident_id === id);
    if (!inc) return;
    this.updateIncident(id, { timeline: [...inc.timeline, { time: this.now(), actor, action: text, kind }] });
  }

  /** Olayı atar; olaya bağlı, sahipsiz alarm da aynı kişiye geçer */
  reassign(id: string, consultantName: string) {
    this.setConsultant(id, consultantName);
    const linked = this.allSolman().find(a => a.incident_id === id && !a.closed && a.acknowledged_by !== consultantName);
    if (linked) this.ackSolman(linked.id, consultantName);
  }
  private setConsultant(id: string, consultantName: string) {
    const c = this.consultants().find(x => x.name === consultantName);
    const inc = this.allIncidents().find(i => i.incident_id === id);
    if (!c || !inc) return;
    this.updateIncident(id, {
      assigned_consultant: { name: c.name, role: c.role, active_tickets: c.active_tickets + 1 },
      status: 'ASSIGNED', status_label: 'Danışmana Atandı',
      timeline: [...inc.timeline, { time: this.now(), actor: 'Operasyon', action: `Vaka ${c.name} danışmanına yeniden atandı.`, kind: 'consultant' }],
    });
  }

  acknowledgeAlert(id: string, who: string) {
    this.allAlerts.update(list => list.map(a => (a.id === id ? { ...a, acknowledged_by: who } : a)));
  }

  acknowledgeSolman(id: string, who: string) {
    this.allSolman.update(list => list.map(a => (a.id === id || a.parent_id === id ? { ...a, acknowledged_by: who } : a)));
  }

  /** Sistem alarmı işlemleri (kök alarm + bağlı alarmlar birlikte) */
  private patchSolman(id: string, f: (a: SolmanAlert) => Partial<SolmanAlert>) {
    this.allSolman.update(list => list.map(a => (a.id === id || a.parent_id === id ? { ...a, ...f(a) } : a)));
  }
  assignSolman(id: string, who: string) {
    this.ackSolman(id, who);
    const inc = this.allIncidents().find(i => i.incident_id === this.allSolman().find(a => a.id === id)?.incident_id);
    if (inc?.status === 'AI_TRIAGED') this.setConsultant(inc.incident_id, who);
  }
  private ackSolman(id: string, who: string) {
    this.patchSolman(id, a => ({ acknowledged_by: who, notes: a.id === id ? [...(a.notes ?? []), { time: this.now(), who: 'Operasyon', text: `${who} atandı.` }] : a.notes }));
  }
  noteSolman(id: string, who: string, text: string) {
    this.allSolman.update(list => list.map(a => (a.id === id ? { ...a, notes: [...(a.notes ?? []), { time: this.now(), who, text }] } : a)));
  }
  closeSolman(id: string, who: string) {
    this.patchSolman(id, a => ({ closed: true, acknowledged_by: a.acknowledged_by ?? who, notes: a.id === id ? [...(a.notes ?? []), { time: this.now(), who, text: 'Kapatıldı.' }] : a.notes }));
  }

  /** Danışman pasife alınırken açık olay ve alarmları devreder (to boşsa yeniden atama bekler) */
  openOf(name: string) {
    return this.allIncidents().filter(i => this.active(i) && i.assigned_consultant.name === name).length
      + this.allSolman().filter(a => !a.parent_id && !a.closed && a.acknowledged_by === name).length;
  }
  handover(from: string, to: string | null) {
    for (const i of this.allIncidents().filter(x => this.active(x) && x.assigned_consultant.name === from))
      if (to) this.setConsultant(i.incident_id, to); else this.updateIncident(i.incident_id, { status: 'AI_TRIAGED', status_label: 'Danışman Onayında' });
    this.allSolman.update(l => l.map(a => (!a.closed && a.acknowledged_by === from ? { ...a, acknowledged_by: to ?? undefined, in_progress: to ? a.in_progress : false } : a)));
  }

  /** Müşteri (canlı izleme) notları */
  readonly tenantNotes = signal<Record<string, { time: string; who: string; text: string }[]>>({});
  noteTenant(id: string, who: string, text: string) {
    this.tenantNotes.update(m => ({ ...m, [id]: [...(m[id] ?? []), { time: this.now(), who, text }] }));
  }

  /** Chatbot simülasyonu – anahtar kelime eşleşmesi */
  answer(question: string): ChatMessage {
    const q = question.toLocaleLowerCase('tr');
    const hit = CANNED_ANSWERS.map(a => ({ a, score: a.keywords.filter(k => q.includes(k)).length }))
      .sort((x, y) => y.score - x.score)[0];
    if (hit && hit.score > 0) return { role: 'bot', ...hit.a.answer };
    return {
      role: 'bot', mode: 'RAG',
      text: `Bu soruyu **${this.currentTenant().short_name}** izole veri alanında aradım ancak yüksek güvenle eşleşen bir sonuç bulamadım. Sorunuzu bir BTC danışmanına aktarabilirim veya hazır soru şablonlarından birini deneyebilirsiniz.`,
      actions: true,
    };
  }

  now() {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }
}

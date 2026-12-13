import { Injectable, computed, signal } from '@angular/core';
import { ALERTS, CANNED_ANSWERS, DEDUP_RULES, IGNORE_RULES, RAG_DOCS } from './mock-ops';
import { INCIDENTS } from './mock-incidents';
import { CONSULTANTS, TENANTS } from './mock-tenants';
import { SOLMAN_ALERTS, SolmanAlert } from './solman';
import { SYSTEMS, systemRows } from './systems';
import { Alert, ChatMessage, Incident, IncidentStatus, Tenant } from './models';

/** Prototip rolleri */
export type Role = 'customer' | 'ops';
export interface Session { role: Role; name: string; title: string; initials: string; email: string; tenantId?: string; }

export const ROLE_INFO: Record<Role, { label: string; desc: string; icon: string; home: string; areas: string[] }> = {
  customer: { label: 'Müşteri', desc: 'Şirketinizin SAP olaylarını izleyin', icon: 'building', home: '/portal/genel-bakis', areas: ['portal'] },
  ops: { label: 'BTC Operasyon', desc: 'Tüm müşterileri izleyin, olayları atayın', icon: 'monitor', home: '/merkez/izleme', areas: ['home', 'merkez', 'portal'] },
};
const SESSION_KEY = 'btc-sentinel-session';

/**
 * Prototip veri katmanı. Gerçek sistemde BTC Sentinel Core REST API'si (tenant_id filtresi
 * API Gateway'de zorlanır) bu servisin yerini alır.
 */
@Injectable({ providedIn: 'root' })
export class SentinelDataService {
  readonly tenants = signal<Tenant[]>(TENANTS);
  readonly incidents = signal<Incident[]>(INCIDENTS);
  readonly alerts = signal<Alert[]>(ALERTS);
  readonly consultants = signal(CONSULTANTS);
  readonly ragDocs = signal(RAG_DOCS);
  readonly dedupRules = signal(DEDUP_RULES);
  readonly ignoreRules = signal(IGNORE_RULES);
  /** Müşteri SolMan'lerinden gelen e-posta alarmları (tekilleştirilmiş) */
  readonly solman = signal(SOLMAN_ALERTS);

  /** SAP sistemleri ve anlık ölçümleri */
  readonly systems = signal(SYSTEMS);
  readonly systemRows = computed(() => systemRows(this.systems(), this.tenants()));
  /** Prototip: yeni ölçüm gelmiş gibi CPU ve belleği birkaç puan oynatır */
  refreshTelemetry() {
    const j = (v: number) => Math.max(3, Math.min(99, v + Math.round(Math.random() * 8 - 4)));
    this.systems.update(l => l.map(s => ({ ...s, cpu: j(s.cpu), mem: j(s.mem) })));
  }

  /** Müşteri portalında oturum açmış kiracı (Tenant Isolation simülasyonu) */
  readonly currentTenantId = signal(this.loadSession()?.tenantId ?? 'TNT-1001');
  readonly currentTenant = computed(() => this.tenants().find(t => t.tenant_id === this.currentTenantId())!);
  readonly tenantIncidents = computed(() => this.incidents().filter(i => i.tenant_id === this.currentTenantId()));

  /** Oturum (prototip: tarayıcıda saklanır) */
  readonly session = signal<Session | null>(this.loadSession());

  private loadSession(): Session | null {
    try {
      const s = JSON.parse(localStorage.getItem(SESSION_KEY) ?? 'null');
      // Eski 'basis' rolü kaldırıldı: müşteri ekranı olarak açılır
      if (s && s.role !== 'ops') return { ...s, role: 'customer' };
      // Demo operasyon kullanıcısının adı değişti: açık kalan eski oturumlar da yeni adı gösterir
      return s && { ...s, name: 'Hasan Koçak', initials: 'HK', email: 'hasan.kocak@btc.com.tr' };
    } catch { return null; }
  }

  login(s: Session) {
    this.session.set(s);
    localStorage.setItem(SESSION_KEY, JSON.stringify(s));
    if (s.tenantId) this.currentTenantId.set(s.tenantId);
  }

  logout() {
    this.session.set(null);
    localStorage.removeItem(SESSION_KEY);
  }

  /** Müşteri rolleri yalnızca kendi şirketini görür; BTC operasyon müşteri seçebilir */
  readonly tenantLocked = computed(() => this.session()?.role !== 'ops');

  readonly toasts = signal<{ id: number; type: 'success' | 'info' | 'warn' | 'error'; title: string; text: string }[]>([]);
  private toastId = 0;

  notify(text: string, type: 'success' | 'info' | 'warn' | 'error' = 'success', title = 'Tamam') {
    const id = ++this.toastId;
    this.toasts.update(t => [...t, { id, type, title, text }]);
    setTimeout(() => this.toasts.update(t => t.filter(x => x.id !== id)), 3800);
  }

  tenantById(id: string) { return this.tenants().find(t => t.tenant_id === id); }

  updateIncident(id: string, patch: Partial<Incident>) {
    this.incidents.update(list => list.map(i => (i.incident_id === id ? { ...i, ...patch } : i)));
  }

  setStatus(id: string, status: IncidentStatus, label: string, actor: string, action: string) {
    const inc = this.incidents().find(i => i.incident_id === id);
    if (!inc) return;
    this.updateIncident(id, {
      status, status_label: label,
      timeline: [...inc.timeline, { time: this.now(), actor, action, kind: actor.includes('Key User') ? 'customer' : 'consultant' }],
    });
  }

  addComment(id: string, actor: string, text: string, kind: 'customer' | 'consultant') {
    const inc = this.incidents().find(i => i.incident_id === id);
    if (!inc) return;
    this.updateIncident(id, { timeline: [...inc.timeline, { time: this.now(), actor, action: text, kind }] });
  }

  /** Olayı atar; olaya bağlı, sahipsiz alarm da aynı kişiye geçer */
  reassign(id: string, consultantName: string) {
    this.setConsultant(id, consultantName);
    const linked = this.solman().find(a => a.incident_id === id && !a.closed && a.acknowledged_by !== consultantName);
    if (linked) this.ackSolman(linked.id, consultantName);
  }
  private setConsultant(id: string, consultantName: string) {
    const c = this.consultants().find(x => x.name === consultantName);
    const inc = this.incidents().find(i => i.incident_id === id);
    if (!c || !inc) return;
    this.updateIncident(id, {
      assigned_consultant: { name: c.name, role: c.role, active_tickets: c.active_tickets + 1 },
      status: 'ASSIGNED', status_label: 'Danışmana Atandı',
      timeline: [...inc.timeline, { time: this.now(), actor: 'Operasyon', action: `Vaka ${c.name} danışmanına yeniden atandı.`, kind: 'consultant' }],
    });
  }

  acknowledgeAlert(id: string, who: string) {
    this.alerts.update(list => list.map(a => (a.id === id ? { ...a, acknowledged_by: who } : a)));
  }

  acknowledgeSolman(id: string, who: string) {
    this.solman.update(list => list.map(a => (a.id === id || a.parent_id === id ? { ...a, acknowledged_by: who } : a)));
  }

  /** Sistem alarmı işlemleri (kök alarm + bağlı alarmlar birlikte) */
  private patchSolman(id: string, f: (a: SolmanAlert) => Partial<SolmanAlert>) {
    this.solman.update(list => list.map(a => (a.id === id || a.parent_id === id ? { ...a, ...f(a) } : a)));
  }
  assignSolman(id: string, who: string) {
    this.ackSolman(id, who);
    const inc = this.incidents().find(i => i.incident_id === this.solman().find(a => a.id === id)?.incident_id);
    if (inc?.status === 'AI_TRIAGED') this.setConsultant(inc.incident_id, who);
  }
  private ackSolman(id: string, who: string) {
    this.patchSolman(id, a => ({ acknowledged_by: who, notes: a.id === id ? [...(a.notes ?? []), { time: this.now(), who: 'Operasyon', text: `${who} atandı.` }] : a.notes }));
  }
  noteSolman(id: string, who: string, text: string) {
    this.solman.update(list => list.map(a => (a.id === id ? { ...a, notes: [...(a.notes ?? []), { time: this.now(), who, text }] } : a)));
  }
  closeSolman(id: string, who: string) {
    this.patchSolman(id, a => ({ closed: true, acknowledged_by: a.acknowledged_by ?? who, notes: a.id === id ? [...(a.notes ?? []), { time: this.now(), who, text: 'Kapatıldı.' }] : a.notes }));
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

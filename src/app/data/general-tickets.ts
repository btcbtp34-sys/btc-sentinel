import { Alert, Incident, Severity, Tenant } from './models';
import { plainTitle, tenantHealth } from './plain';
import { SolmanAlert, groupSolman, normalizeTime, solmanCount, solmanInsight, solmanSeverity, solmanTitle } from './solman';

/**
 * Genel ticket: tek bir kök nedenden (ör. SAP sunucusu çöktü, Agent bağlantısı koptu)
 * etkilenen tüm kayıtları (sistem alarmı, olay, agent alarmı) tek çatı altında toplar.
 * Gerçek sistemde Core'daki korelasyon motoru üretir; prototipte mevcut bağlantılardan türetilir.
 */
export interface GtItem { kind: 'alarm' | 'olay' | 'agent'; id: string; title: string; sub: string; sev: Severity; done: boolean; root?: boolean; }
export interface GeneralTicket {
  id: string; sev: Severity; title: string; cause: string; tenantId: string; tenantName: string;
  since: string; owner?: string; items: GtItem[];
}

const alertSev = (a: Alert): Severity => (a.level === 'critical' ? 'P1' : a.level === 'warning' ? 'P2' : 'P4');
const incDone = (i: Incident) => i.status === 'RESOLVED' || i.status === 'CLOSED';

export function buildGeneralTickets(tenants: Tenant[], solman: SolmanAlert[], incidents: Incident[], alerts: Alert[]): GeneralTicket[] {
  const out: GeneralTicket[] = [];
  const covered = new Set<string>();
  const short = (id: string) => tenants.find(t => t.tenant_id === id)?.short_name ?? id;
  const alarmItem = (a: SolmanAlert, root = false): GtItem =>
    ({ kind: 'alarm', id: a.id, title: solmanTitle(a), sub: `Sistem alarmı · ${solmanCount(a)}`, sev: solmanSeverity(a), done: !!a.closed, root });
  const incItem = (i: Incident): GtItem =>
    ({ kind: 'olay', id: i.incident_id, title: plainTitle(i), sub: `Olay · ${i.module} · ${i.affected_users} kullanıcı`, sev: i.severity, done: incDone(i) });
  const agentItem = (a: Alert): GtItem =>
    ({ kind: 'agent', id: a.id, title: a.message, sub: `Agent alarmı · ${a.layer} · ${a.time}`, sev: alertSev(a), done: !!a.acknowledged_by });

  // 1) Bağlı alarmları ya da olayı olan SolMan kök alarmları
  for (const g of groupSolman(solman)) {
    const r = g.root;
    const incIds = new Set([r.incident_id, ...g.children.map(c => c.incident_id)].filter(Boolean));
    // Tek alarm ve onun olayı aynı kayıttır, ortak sorun sayılmaz
    if (!g.children.length && (!incIds.size || r.source)) continue;
    const availability = r.category === 'Availability';
    if (availability) covered.add(r.tenant_id);
    out.push({
      id: 'GT-' + r.id.replace(/\D/g, ''), sev: solmanSeverity(r), title: solmanTitle(r), cause: solmanInsight(r), tenantId: r.tenant_id, tenantName: short(r.tenant_id),
      since: normalizeTime(r.start_time_raw), owner: r.acknowledged_by,
      items: [
        alarmItem(r, true),
        ...g.children.map(c => alarmItem(c)),
        ...incidents.filter(i => incIds.has(i.incident_id)).map(incItem),
        // Sistem erişilemiyorsa Agent'ın SAP'ye ulaşamama alarmı da aynı sorundur
        ...(availability ? alerts.filter(a => a.tenant_id === r.tenant_id && a.layer === 'Agent → SAP').map(agentItem) : []),
      ],
    });
  }

  // 2) Bağlantı sorunları: Agent kopuksa müşterinin açık olayları güncellenemez, hepsi etkilenir
  for (const t of tenants) {
    const h = tenantHealth(t);
    if (h.level === 'ok' || covered.has(t.tenant_id)) continue;
    const al = alerts.filter(a => a.tenant_id === t.tenant_id && a.level !== 'info');
    const inc = h.level === 'crit' ? incidents.filter(i => i.tenant_id === t.tenant_id && !incDone(i)) : [];
    if (al.length + inc.length < 2) continue; // tek kayıtlık sorun "genel" sayılmaz
    out.push({
      id: 'GT-' + t.tenant_id.replace(/\D/g, ''), sev: h.level === 'crit' ? 'P1' : 'P2', title: h.title, cause: h.detail, tenantId: t.tenant_id, tenantName: t.short_name,
      since: al[al.length - 1]?.time ?? '', items: [...al.map(agentItem), ...inc.map(incItem)],
    });
  }

  const rank: Record<string, number> = { P1: 0, P2: 1, P3: 2, P4: 3 };
  return out
    .sort((a, b) => Number(a.items.every(x => x.done)) - Number(b.items.every(x => x.done)) || rank[a.sev] - rank[b.sev] || b.items.length - a.items.length);
}

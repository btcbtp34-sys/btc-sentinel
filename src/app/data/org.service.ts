import { Injectable, computed, effect, signal } from '@angular/core';
import { TENANTS } from './mock-tenants';
import { Tenant } from './models';
import {
  AuditEntry, BLANK_TREND, CallEntry, CriticalRule, CustomerUser, DirectAccess, OrgConsultant, OrgState, Shift, Team, addDays, comingWeekend, fromIso, isoDay, seedOrg, weekendsOf,
} from './org-seed';
import { SapSystem, SYSTEMS } from './systems';

const KEY = 'btc-sentinel-org-v2';

/** Bir kullanıcının görebildiği müşteriler (Ekip ∪ Özel yetki; nöbetçi yalnızca kendisine verilenleri, yönetici hepsini görür) */
export interface Scope { all: boolean; onCall: boolean; team: Set<string>; direct: Set<string>; has(id: string): boolean; }

/** Tarayıcıda saklanan sinyal; aynı anda açık başka sekmedeki değişikliği de alır */
export function stored<T>(key: string, seed: () => T) {
  const read = (raw: string | null): T | null => { try { return raw ? JSON.parse(raw) : null; } catch { return null; } };
  const s = signal<T>(read(localStorage.getItem(key)) ?? seed());
  effect(() => { const v = JSON.stringify(s()); if (localStorage.getItem(key) !== v) localStorage.setItem(key, v); });
  window.addEventListener('storage', e => { const v = e.key === key ? read(e.newValue) : null; if (v) s.set(v); });
  return s;
}

/** Organizasyon, yetki ve nöbet verisi. Gerçek sistemde Core REST API'si bu servisin yerini alır. */
@Injectable({ providedIn: 'root' })
export class OrgService {
  private readonly state = stored<OrgState>(KEY, seedOrg);
  readonly consultants = computed(() => this.state().consultants);
  readonly teams = computed(() => this.state().teams);
  readonly customerTeams = computed(() => this.state().customerTeams);
  readonly access = computed(() => this.state().access);
  readonly shifts = computed(() => this.state().shifts);
  readonly window = computed(() => this.state().window);
  readonly rules = computed(() => this.state().rules);
  readonly calls = computed(() => this.state().calls);
  readonly users = computed(() => this.state().users);
  readonly audit = computed(() => this.state().audit);
  readonly tenants = computed<Tenant[]>(() => [...TENANTS, ...this.state().newTenants]);
  readonly systems = computed<SapSystem[]>(() => {
    const gone = new Set(this.state().removedSystems);
    return [...SYSTEMS, ...this.state().newSystems].filter(s => !gone.has(`${s.tenant_id}:${s.sid}`));
  });

  /** Gerçek saat (30 sn'de bir) ve demo saati: nöbet senaryosu hafta içinde de denenebilsin diye */
  readonly realNow = signal(Date.now());
  readonly demoAt = signal<number | null>(null);
  readonly now = computed(() => this.demoAt() ?? this.realNow());

  constructor() { setInterval(() => this.realNow.set(Date.now()), 30000); }

  private patch(p: Partial<OrgState>) { this.state.update(s => ({ ...s, ...p })); }
  reset() { this.state.set(seedOrg()); }
  log(who: string, text: string, via?: string) { this.patch({ audit: [{ at: Date.now(), who, text, via } as AuditEntry, ...this.state().audit].slice(0, 200) }); }

  /* ---- Danışman ve ekip ---- */
  consultant(id: string | null | undefined) { return this.consultants().find(c => c.id === id) ?? null; }
  byName(name: string) { return this.consultants().find(c => c.name === name) ?? null; }
  team(id: string) { return this.teams().find(t => t.id === id) ?? null; }
  teamsOf(consultantId: string) { return this.teams().filter(t => t.leadId === consultantId || t.memberIds.includes(consultantId)); }
  saveConsultant(c: OrgConsultant) {
    const l = this.consultants();
    this.patch({ consultants: l.some(x => x.id === c.id) ? l.map(x => (x.id === c.id ? c : x)) : [...l, c] });
  }
  saveTeam(t: Team) {
    const lead = t.leadId && !t.memberIds.includes(t.leadId) ? { ...t, memberIds: [t.leadId, ...t.memberIds] } : t;
    const l = this.teams();
    this.patch({ teams: l.some(x => x.id === t.id) ? l.map(x => (x.id === t.id ? lead : x)) : [...l, lead] });
  }
  nextId(prefix: string, ids: string[]) { return `${prefix}${Math.max(0, ...ids.filter(i => i.startsWith(prefix)).map(i => Number(i.slice(prefix.length)) || 0)) + 1}`; }

  /* ---- Müşteri ---- */
  customersOfTeam(teamId: string) { return this.tenants().filter(t => (this.customerTeams()[t.tenant_id] ?? []).includes(teamId)); }
  setCustomerTeams(id: string, teamIds: string[]) { this.patch({ customerTeams: { ...this.customerTeams(), [id]: teamIds } }); }
  unassigned = computed(() => this.tenants().filter(t => !(this.customerTeams()[t.tenant_id] ?? []).length));
  addCustomer(name: string, company: string, tier: string): string {
    const id = `TNT-${Math.max(...this.tenants().map(t => Number(t.tenant_id.slice(4)))) + 1}`;
    const t: Tenant = {
      tenant_id: id, company_name: company || name, short_name: name, sap_system_id: 'Sistem tanımlanmadı', sla_tier: tier, business_hours: '08:30 - 18:00', api_key_masked: 'Henüz üretilmedi', consultants: {},
      agent_health: { agent_id: `AGT-${id.slice(4)}-01`, agent_version: '1.4.2', status: 'ONLINE', last_heartbeat: new Date().toISOString(), heartbeat_age_sec: 10, sap_rfc_ping: 'OK', sap_latency_ms: 25, sqlite_spool_count: 0, sqlite_spool_mb: 0, last_data_flow: 'şimdi', silence_alert: false },
      kpi_summary: { raw_logs_24h: 0, deduplicated_incidents_24h: 0, noise_reduction_pct: 0, open_p1_p2: 0, open_p1_p2_delta_pct: 0, sla_compliance_pct: 100, avg_resolution_min: 0 },
      trend_7d: BLANK_TREND, module_stats: [], top_tcodes: [],
    };
    this.patch({ newTenants: [...this.state().newTenants, t], customerTeams: { ...this.customerTeams(), [id]: [] } });
    return id;
  }
  addSystem(s: SapSystem) {
    const key = `${s.tenant_id}:${s.sid}`;
    const st = this.state();
    this.patch({
      removedSystems: st.removedSystems.filter(k => k !== key),
      newSystems: SYSTEMS.some(x => `${x.tenant_id}:${x.sid}` === key) ? st.newSystems : [...st.newSystems.filter(x => `${x.tenant_id}:${x.sid}` !== key), s],
      newTenants: s.env === 'PRD' ? st.newTenants.map(t => (t.tenant_id === s.tenant_id ? { ...t, sap_system_id: `${s.sid} (${s.product})` } : t)) : st.newTenants,
    });
  }
  removeSystem(tenantId: string, sid: string) {
    const key = `${tenantId}:${sid}`;
    this.patch({ newSystems: this.state().newSystems.filter(x => `${x.tenant_id}:${x.sid}` !== key), removedSystems: [...this.state().removedSystems, key] });
  }
  usersOf(customerId: string) { return this.users().filter(u => u.customerId === customerId); }
  saveUser(u: CustomerUser) { const l = this.users(); this.patch({ users: l.some(x => x.id === u.id) ? l.map(x => (x.id === u.id ? u : x)) : [...l, u] }); }
  removeUser(id: string) { this.patch({ users: this.users().filter(u => u.id !== id) }); }

  /* ---- Yetki ---- */
  addAccess(a: Omit<DirectAccess, 'id'>) {
    const rest = this.access().filter(x => !(x.consultantId === a.consultantId && x.customerId === a.customerId));
    this.patch({ access: [{ ...a, id: this.nextId('DA-', this.access().map(x => x.id)) }, ...rest] });
  }
  removeAccess(id: string) { this.patch({ access: this.access().filter(a => a.id !== id) }); }
  expired(a: DirectAccess) { return !!a.expiresAt && a.expiresAt < isoDay(new Date(this.now())); }

  /** Tek erişim hesabı: bütün operasyon ekranları bundan beslenir */
  scopeOf(consultantId: string): Scope {
    const mine = new Set(this.teamsOf(consultantId).map(t => t.id));
    const team = new Set(Object.entries(this.customerTeams()).filter(([, ids]) => ids.some(i => mine.has(i))).map(([c]) => c));
    const direct = new Set(this.access().filter(a => a.consultantId === consultantId && !this.expired(a)).map(a => a.customerId));
    if (this.consultant(consultantId)?.orgRole === 'ADMIN') return { all: true, onCall: false, team, direct, has: () => true };
    // Nöbet süresince yalnızca o nöbette kendisine verilen müşteriler görünür
    const duty = this.activeShifts(consultantId);
    if (!duty.length) return { all: false, onCall: false, team, direct, has: id => team.has(id) || direct.has(id) };
    const given = new Set(duty.flatMap(s => s.customerIds)), only = (s: Set<string>) => new Set([...s].filter(i => given.has(i)));
    return { all: false, onCall: true, team: only(team), direct: only(direct), has: id => given.has(id) };
  }
  /** İşlemin hangi yetkiyle yapıldığı (denetim izi) */
  viaOf(consultantId: string, customerId: string): string {
    const s = this.scopeOf(consultantId);
    if (s.onCall && s.has(customerId)) return 'Nöbetçi yetkisi';
    if (s.team.has(customerId)) return 'Ekip';
    if (s.direct.has(customerId)) return 'Özel yetki';
    return s.all ? 'Yönetici' : 'Devam eden kayıt';
  }

  /* ---- Nöbet ---- */
  span(weekend: string): [number, number] {
    const sat = fromIso(weekend), w = this.window();
    const at = (d: Date, hm: string) => { const [h, m] = hm.split(':').map(Number); return +new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m); };
    return [at(addDays(sat, -1), w.start), at(addDays(sat, 2), w.end)];
  }
  activeShifts(consultantId: string) {
    const n = this.now();
    return this.shifts().filter(s => { if (s.consultantId !== consultantId) return false; const [a, b] = this.span(s.weekend); return a <= n && n <= b; });
  }
  nextShift(consultantId: string) {
    return this.shifts().filter(s => s.consultantId === consultantId && this.span(s.weekend)[1] >= this.realNow()).sort((a, b) => a.weekend.localeCompare(b.weekend))[0] ?? null;
  }
  shiftsAt(teamId: string, weekend: string) { return this.shifts().filter(s => s.teamId === teamId && s.weekend === weekend); }
  /** Müşterinin o hafta sonundaki nöbetçisi (pasifse sayılmaz) */
  dutyOf(teamId: string, weekend: string, customerId: string) {
    const c = this.consultant(this.shiftsAt(teamId, weekend).find(s => s.customerIds.includes(customerId))?.consultantId);
    return c?.active ? c : null;
  }
  /** Müşterileri o hafta sonu için bir nöbetçiye verir; boş kişi = nöbetçisiz */
  assignDuty(teamId: string, weekend: string, customerIds: string[], consultantId: string | null) {
    const here = (s: Shift) => s.teamId === teamId && s.weekend === weekend;
    const left = this.shifts().map(s => (here(s) ? { ...s, customerIds: s.customerIds.filter(c => !customerIds.includes(c)) } : s));
    const has = left.some(s => here(s) && s.consultantId === consultantId);
    const next = !consultantId ? left : has ? left.map(s => (here(s) && s.consultantId === consultantId ? { ...s, customerIds: [...s.customerIds, ...customerIds] } : s)) : [...left, { weekend, teamId, consultantId, customerIds }];
    this.patch({ shifts: next.filter(s => s.customerIds.length) });
  }
  uncovered(teamId: string, weekend: string) { return this.customersOfTeam(teamId).filter(t => !this.dutyOf(teamId, weekend, t.tenant_id)); }
  setWindow(w: { start: string; end: string }) { if (w.start && w.end) this.patch({ window: w }); }
  isPast(weekend: string) { return this.span(weekend)[1] < this.realNow(); }
  /** Sıradaki 5 hafta sonunda nöbetçisi olmayan müşterisi bulunan Basis ekipleri */
  gaps = computed(() => {
    const first = fromIso(comingWeekend(new Date(this.realNow())));
    return [0, 1, 2, 3, 4].map(w => isoDay(addDays(first, w * 7))).flatMap(weekend => this.teams().filter(t => t.kind === 'BASIS').flatMap(team => {
      const left = this.uncovered(team.id, weekend);
      return left.length ? [{ weekend, team, text: left.length === this.customersOfTeam(team.id).length ? 'nöbetçi yok' : `${left.map(t => t.short_name).join(', ')} için nöbetçi yok` }] : [];
    }));
  });
  weekends = weekendsOf;

  /* ---- Kritik hata kuralları ve çağrı listesi ---- */
  saveRule(r: CriticalRule) { const l = this.rules(); this.patch({ rules: l.some(x => x.id === r.id) ? l.map(x => (x.id === r.id ? r : x)) : [...l, r] }); }
  removeRule(id: string) { this.patch({ rules: this.rules().filter(r => r.id !== id) }); }
  callOf(customerId: string): CallEntry { return this.calls()[customerId] ?? { c1: null, c2: null }; }
  setCall(customerId: string, e: CallEntry) { this.patch({ calls: { ...this.calls(), [customerId]: e } }); }
  /** Satır durumu: ok | backup (yedek yok) | passive | phone | missing */
  callState(customerId: string): 'ok' | 'backup' | 'passive' | 'phone' | 'missing' {
    const e = this.callOf(customerId);
    if (!e.c1) return 'missing';
    const p = [e.c1, e.c2].filter(Boolean).map(i => this.consultant(i));
    if (p.some(c => !c?.active)) return 'passive';
    if (p.some(c => !c?.phone)) return 'phone';
    return e.c2 ? 'ok' : 'backup';
  }
  callIssues = computed(() => this.tenants().filter(t => this.callState(t.tenant_id) !== 'ok'));

  /** Pasife almadan önce kontrol edilecek bağlar */
  linksOf(consultantId: string) {
    return {
      leads: this.teams().filter(t => t.leadId === consultantId),
      calls: this.tenants().filter(t => { const e = this.callOf(t.tenant_id); return e.c1 === consultantId || e.c2 === consultantId; }),
      shifts: this.shifts().filter(s => s.consultantId === consultantId && !this.isPast(s.weekend)).sort((a, b) => a.weekend.localeCompare(b.weekend)),
    };
  }
  /** Pasife alır; verilen kişileri yerine koyar (boş bırakılırsa kayıt boşa çıkar ve uyarı olur) */
  deactivate(id: string, to: { lead: string | null; call: string | null; shift: string | null }) {
    const s = this.state();
    const calls = Object.fromEntries(Object.entries(s.calls).map(([c, e]) => {
      let c1 = e.c1 === id ? to.call : e.c1, c2 = e.c2 === id ? to.call : e.c2;
      if (c1 === c2) c2 = null;
      if (!c1) { c1 = c2; c2 = null; }
      return [c, { c1, c2 }];
    }));
    const past = (w: string) => this.isPast(w), moved = s.shifts.filter(x => x.consultantId === id && !past(x.weekend));
    this.patch({
      calls,
      consultants: s.consultants.map(c => (c.id === id ? { ...c, active: false } : c)),
      teams: s.teams.map(t => ({ ...t, leadId: t.leadId === id ? to.lead : t.leadId, memberIds: t.leadId === id && to.lead && !t.memberIds.includes(to.lead) ? [...t.memberIds, to.lead] : t.memberIds })),
      shifts: s.shifts.filter(x => x.consultantId !== id || past(x.weekend)),
    });
    // Yerine geçen kişi o hafta sonu zaten nöbetçiyse müşteriler tek nöbette birleşir
    if (to.shift) for (const x of moved) this.assignDuty(x.teamId, x.weekend, x.customerIds, to.shift);
  }
}

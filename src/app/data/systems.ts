import { AgentStatus, Tenant } from './models';
import { Health, tenantHealth } from './plain';
import { SCALE_SYSTEMS } from './mock-scale';

/* Müşterilerin SAP sistemleri (PRD / QAS / DEV) ve anlık sunucu ölçümleri.
   Ölçümler prototip verisidir; gerçek sistemde Agent'tan gelir. */

export type Env = 'PRD' | 'QAS' | 'DEV';
export const ENVS: Env[] = ['PRD', 'QAS', 'DEV'];
export interface SapSystem { tenant_id: string; sid: string; env: Env; product: string; cpu: number; mem: number; disk: number;
  /** QAS / DEV için bağlantı durumu (PRD'ninki müşterinin Agent'ından gelir) */
  agent?: AgentStatus; sap?: SapState;
}

const land = (tenant_id: string, product: string, rows: [string, Env, number, number, number][]): SapSystem[] =>
  rows.map(([sid, env, cpu, mem, disk]) => ({ tenant_id, product, sid, env, cpu, mem, disk }));

export const SYSTEMS: SapSystem[] = [
  ...land('TNT-1001', 'S/4HANA 2023', [['PRD', 'PRD', 62, 71, 58], ['QAS', 'QAS', 42, 48, 91], ['DEV', 'DEV', 35, 44, 52]]),
  ...land('TNT-1002', 'ECC 6.0', [['P01', 'PRD', 74, 79, 97], ['Q01', 'QAS', 55, 53, 48], ['D01', 'DEV', 28, 39, 93]]),
  ...land('TNT-1003', 'S/4HANA 2022', [['EGP', 'PRD', 51, 57, 44], ['EGQ', 'QAS', 46, 50, 61], ['EGD', 'DEV', 33, 41, 38]]),
  ...land('TNT-1004', 'S/4HANA 2021', [['KLP', 'PRD', 48, 66, 72], ['KLQ', 'QAS', 31, 42, 55], ['KLD', 'DEV', 27, 36, 92]]),
  ...land('TNT-1005', 'S/4HANA 2023', [['TOP', 'PRD', 12, 18, 88], ['TOQ', 'QAS', 44, 52, 63], ['TOD', 'DEV', 38, 47, 49]]),
  ...SCALE_SYSTEMS,
];

export type SapState = 'up' | 'down' | 'unknown';
export interface SystemRow extends SapSystem { tenant: Tenant; agent: AgentStatus; sap: SapState; level: Health; backlog: number; }

/** Canlı sistem bağlantı durumunu Agent'tan alır; QAS/DEV sorunu en fazla uyarıdır */
export function systemRows(systems: SapSystem[], tenants: Tenant[]): SystemRow[] {
  return systems.flatMap(s => {
    const tenant = tenants.find(t => t.tenant_id === s.tenant_id);
    if (!tenant) return [];
    const a = tenant.agent_health;
    const prd = s.env === 'PRD';
    const full = Math.max(s.cpu, s.mem, s.disk) >= 90;
    const conn: Health = prd ? tenantHealth(tenant).level : s.agent === 'OFFLINE' || s.sap === 'down' ? 'warn' : 'ok';
    return [{
      ...s, tenant,
      agent: prd ? a.status : s.agent ?? 'ONLINE' as AgentStatus,
      sap: !prd ? s.sap ?? (s.agent === 'OFFLINE' ? 'unknown' : 'up') : a.sap_rfc_ping === 'FAIL' ? 'down' : a.sap_latency_ms === null ? 'unknown' : 'up' as SapState,
      level: conn === 'ok' && full ? 'warn' : conn,
      backlog: prd ? a.sqlite_spool_count : 0,
    }];
  });
}

export const prdSid = (tenantId: string) => SYSTEMS.find(s => s.tenant_id === tenantId && s.env === 'PRD')?.sid ?? '';
export const metricTone = (v: number) => (v >= 95 ? 'red' : v >= 85 ? 'amber' : '');

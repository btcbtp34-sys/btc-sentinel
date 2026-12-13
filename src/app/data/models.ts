// BTC Sentinel – veri modeli (PostgreSQL tabloları ile birebir: tenants, agent_heartbeats,
// incidents, ai_triage_results, incident_activities)

export type AgentStatus = 'ONLINE' | 'WARNING' | 'OFFLINE';
export type Severity = 'P1' | 'P2' | 'P3' | 'P4';
export type SourceType = 'ST22' | 'SM37' | 'IDOC' | 'SM21' | 'SRT_MONI' | 'SOLMAN'
  | 'SolMan' | 'Sentinel Agent' | 'SM59' | 'ST06' | 'HANA Cockpit' | 'STRUST';
export type SapModule = 'FI' | 'CO' | 'MM' | 'SD' | 'PP' | 'BASIS' | 'ABAP' | 'CPI';
export type IncidentStatus =
  | 'AI_TRIAGED'
  | 'SELF_SERVICE_READY'
  | 'IN_PROGRESS'
  | 'ASSIGNED'
  | 'RESOLVED'
  | 'CLOSED';

export interface AgentHealth {
  agent_id: string;
  agent_version: string;
  status: AgentStatus;
  last_heartbeat: string;
  heartbeat_age_sec: number;
  sap_rfc_ping: 'OK' | 'FAIL';
  sap_latency_ms: number | null;
  sqlite_spool_count: number;
  sqlite_spool_mb: number;
  last_data_flow: string;
  silence_alert: boolean;
  warning_reason?: string;
}

export interface KpiSummary {
  raw_logs_24h: number;
  deduplicated_incidents_24h: number;
  noise_reduction_pct: number;
  open_p1_p2: number;
  open_p1_p2_delta_pct: number;
  sla_compliance_pct: number;
  avg_resolution_min: number;
}

export interface TrendPoint { day: string; raw: number; unique: number; }
export interface ModuleStat { module: SapModule; open: number; resolved: number; }
export interface TopTcode {
  tcode: string;
  description: string;
  category: 'Kullanıcı Hatası' | 'Uyarlama' | 'Entegrasyon' | 'Kod Hatası' | 'Altyapı';
  occurrence_count: number;
  incident_id: string;
}

export interface Tenant {
  tenant_id: string;
  company_name: string;
  short_name: string;
  sap_system_id: string;
  sla_tier: string;
  business_hours: string;
  api_key_masked: string;
  consultants: Record<string, { primary: string; backup: string }>;
  agent_health: AgentHealth;
  kpi_summary: KpiSummary;
  trend_7d: TrendPoint[];
  module_stats: ModuleStat[];
  top_tcodes: TopTcode[];
}

export interface Consultant {
  name: string;
  role: string;
  modules: SapModule[];
  active_tickets: number;
  capacity: number;
}

export interface RagMatch {
  similar_ticket_id: string;
  tenant_label: string;
  similarity_pct: number;
  resolution_note: string;
}

export interface AiAnalysis {
  confidence_score: number;
  predicted_module: SapModule;
  error_type: string;
  root_cause_summary: string;
  suggested_objects: string[];
  key_user_self_service: string[];
  self_service_possible: boolean;
  rag_matches: RagMatch[];
}

export interface TimelineEntry { time: string; actor: string; action: string; kind?: 'system' | 'ai' | 'consultant' | 'customer'; }

export interface Incident {
  incident_id: string;
  tenant_id: string;
  tenant_name: string;
  fingerprint_hash: string;
  severity: Severity;
  priority_score: number;
  status: IncidentStatus;
  status_label: string;
  source_type: SourceType;
  module: SapModule;
  tcode: string;
  short_title: string;
  friendly_description: string;
  occurrence_count: number;
  affected_users: number;
  first_seen_at: string;
  last_seen_at: string;
  sla_remaining_minutes: number;
  assigned_consultant: { name: string; role: string; active_tickets: number };
  itsm_ticket: string;
  general_info: Record<string, string>;
  sap_technical: Record<string, string>;
  call_stack: string[];
  ai_analysis: AiAnalysis;
  timeline: TimelineEntry[];
}

export interface Alert {
  id: string;
  time: string;
  tenant_id: string;
  tenant_name: string;
  level: 'critical' | 'warning' | 'info';
  layer: 'Agent → SAP' | 'Core → Agent' | 'Kuyruk' | 'Sessizlik';
  message: string;
  acknowledged_by?: string;
}

export interface ChatMessage {
  role: 'user' | 'bot';
  text: string;
  mode?: 'TEXT_TO_SQL' | 'RAG' | 'HYBRID';
  table?: Record<string, string>[];
  bars?: { label: string; value: number }[];
  steps?: string[];
  references?: string[];
  sql?: string;
  actions?: boolean;
}

export interface ChatSession { id: string; title: string; date: string; messages: ChatMessage[]; }

export interface RagDocument {
  id: string;
  title: string;
  source: 'Çözülmüş Vaka' | 'PDF Doküman' | 'SAP Note' | 'Wiki';
  module: SapModule;
  anonymized: boolean;
  status: 'İndekslendi' | 'Kuyrukta' | 'Hata';
  chunks: number;
  updated: string;
}

export interface DedupRule {
  id: string;
  source: SourceType;
  fields: string[];
  window_min: number;
  active: boolean;
}

export interface IgnoreRule { code: string; source: SourceType; reason: string; tenant: string; }

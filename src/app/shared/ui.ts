import { Pipe, PipeTransform } from '@angular/core';
import { AgentStatus, IncidentStatus, Severity } from '../data/models';

/** **kalın** işaretlemesini <strong> etiketine çevirir (chatbot yanıtları için). */
@Pipe({ name: 'md', standalone: true })
export class MdPipe implements PipeTransform {
  transform(v: string | undefined): string {
    if (!v) return '';
    const esc = v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    return esc.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  }
}

/** 38 → "38 dk", 145 → "2 sa 25 dk" */
@Pipe({ name: 'mins', standalone: true })
export class MinutesPipe implements PipeTransform {
  transform(m: number): string {
    if (m <= 0) return '—';
    if (m < 60) return `${m} dk`;
    return `${Math.floor(m / 60)} sa ${m % 60} dk`;
  }
}

/** ISO → "17:18" */
@Pipe({ name: 'hhmm', standalone: true })
export class HhmmPipe implements PipeTransform {
  transform(iso: string): string {
    return iso?.substring(11, 16) ?? '';
  }
}

@Pipe({ name: 'keys', standalone: true })
export class KeyValuesPipe implements PipeTransform {
  transform(o: Record<string, string>) { return Object.entries(o ?? {}); }
}

export const sevClass = (s: Severity) => ({ P1: 'tag-crit', P2: 'tag-warn', P3: 'tag-info', P4: 'tag-neutral' })[s];

export const statusClass = (s: IncidentStatus) =>
  ({
    AI_TRIAGED: 'tag-ai', SELF_SERVICE_READY: 'tag-ok', IN_PROGRESS: 'tag-info',
    ASSIGNED: 'tag-info', RESOLVED: 'tag-ok-solid', CLOSED: 'tag-neutral',
  })[s];

export const agentClass = (s: AgentStatus) => ({ ONLINE: 'ok', WARNING: 'warn', OFFLINE: 'crit' })[s];
export const agentLabel = (s: AgentStatus) => ({ ONLINE: 'Çevrimiçi', WARNING: 'Uyarı', OFFLINE: 'Heartbeat Kaybı' })[s];

export const slaClass = (m: number) => (m <= 0 ? 'muted' : m < 30 ? 'crit' : m < 90 ? 'warn' : 'ok');

export const fmt = (n: number) => n.toLocaleString('tr-TR');

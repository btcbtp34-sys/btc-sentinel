import { IncidentStatus, Severity } from '../data/models';

/** Tasarım sistemindeki renk tonları: .tag.green, .ic.blue vb. */
export type Tone = 'green' | 'blue' | 'amber' | 'red' | 'gray' | 'purple' | 'navy';

export const MODULE_COLORS: Record<string, string> = {
  FI: '#0b1f4b', CO: '#3b5488', MM: '#6b82b0', SD: '#22417c', PP: '#9fb0d0', BASIS: '#55688f', ABAP: '#8592ad', CPI: '#c3cde2',
};

export const CATEGORY_TONE: Record<string, Tone> = {
  'Kullanıcı Hatası': 'green', Uyarlama: 'blue', Entegrasyon: 'purple', 'Kod Hatası': 'red', Altyapı: 'amber',
};

export const sevInfo = (s: Severity): { label: string; tone: Tone; icon: string } =>
  ({
    P1: { label: 'Acil', tone: 'red', icon: 'siren' },
    P2: { label: 'Önemli', tone: 'amber', icon: 'alert' },
    P3: { label: 'Normal', tone: 'blue', icon: 'info' },
    P4: { label: 'Düşük', tone: 'gray', icon: 'minus' },
  } as const)[s];

export const statusInfo = (s: IncidentStatus): { label: string; tone: Tone; icon: string } =>
  ({
    AI_TRIAGED: { label: 'Atama bekliyor', tone: 'purple', icon: 'sparkles' },
    ASSIGNED: { label: 'Danışmana atandı', tone: 'blue', icon: 'userCheck' },
    IN_PROGRESS: { label: 'Çalışılıyor', tone: 'blue', icon: 'wrench' },
    SELF_SERVICE_READY: { label: 'Sizin adımınız', tone: 'green', icon: 'thumbsUp' },
    RESOLVED: { label: 'Çözüldü', tone: 'gray', icon: 'checkCircle' },
    CLOSED: { label: 'Kapandı', tone: 'gray', icon: 'checkCircle' },
  } as const)[s];

export const slaTone = (m: number): Tone => (m <= 0 ? 'gray' : m < 30 ? 'red' : m < 90 ? 'amber' : 'green');

export const fmtMin = (m: number) => (m <= 0 ? '—' : m < 60 ? `${m} dk` : `${Math.floor(m / 60)} sa ${m % 60} dk`);

export const initials = (n: string) => n.split(' ').map(w => w[0]).join('').slice(0, 2).toLocaleUpperCase('tr');

/** Grafik renkleri: lacivert + altın */
export const CH = { navy: '#0b1f4b', navy2: '#1a3366', navyLight: '#cfd6e4', navyHover: '#b2bdd3', gold: '#3f62c4', goldLight: '#cfd6e4' };

/** Chart.js ortak seçenekleri */
export function chartOpts(extra: any = {}) {
  const base: any = {
    responsive: true,
    maintainAspectRatio: false,
    // Tek, kısa bir açılış animasyonu (öğeler sırayla oynamaz)
    animation: { duration: 500, easing: 'easeOutQuart' },
    plugins: {
      legend: { position: 'bottom', labels: { usePointStyle: true, pointStyle: 'circle', boxWidth: 8, boxHeight: 7, padding: 16, color: '#7d889c', font: { family: "'IBM Plex Sans Variable', 'Segoe UI', sans-serif", size: 12 } } },
      tooltip: { backgroundColor: '#0b1f4b', padding: 12, cornerRadius: 6, titleFont: { family: "'IBM Plex Sans Variable', 'Segoe UI', sans-serif", weight: '600' }, bodyFont: { family: "'IBM Plex Sans Variable', 'Segoe UI', sans-serif" }, boxPadding: 4 },
    },
  };
  return {
    ...base, ...extra,
    plugins: { ...base.plugins, ...(extra.plugins ?? {}), legend: { ...base.plugins.legend, ...(extra.plugins?.legend ?? {}) } },
  };
}

export const axis = (title?: string, grid = true) => ({
  title: title ? { display: true, text: title, color: '#98a2b3', font: { family: "'IBM Plex Sans Variable', 'Segoe UI', sans-serif", size: 11 } } : undefined,
  grid: grid ? { color: 'rgba(125,136,156,.16)', drawTicks: false } : { display: false },
  border: { display: false },
  ticks: { color: '#98a2b3', padding: 8, font: { family: "'IBM Plex Sans Variable', 'Segoe UI', sans-serif", size: 11 } },
});

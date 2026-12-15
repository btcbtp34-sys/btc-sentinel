import { SystemRow } from './systems';

/* Portal grafikleri için örnek ölçümler. Aynı sistem ve saat için hep aynı değeri üretir,
   serinin sonu sistem tablosundaki anlık değere bağlanır. Gerçek sistemde Agent'tan gelir. */

export type RangeKey = 'live' | '1h' | '24h' | '7d' | '30d';
export const RANGES: { key: RangeKey; label: string; min: number; step: number }[] = [
  { key: 'live', label: 'Canlı', min: 3, step: 1 / 30 },
  { key: '1h', label: '1 saat', min: 60, step: 2 },
  { key: '24h', label: '24 saat', min: 1440, step: 30 },
  { key: '7d', label: '7 gün', min: 10080, step: 180 },
  { key: '30d', label: '30 gün', min: 43200, step: 720 },
];
export const rangeOf = (k: RangeKey) => RANGES.find(r => r.key === k)!;
const MIN = 60000;

function hash(s: string) { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 13; h = Math.imul(h, 1540483477); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; }
/** Yumuşak gürültü, -1..1 */
function noise(key: string, x: number) { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return (hash(key + i) * (1 - u) + hash(key + (i + 1)) * u) * 2 - 1; }
/** Mesai yoğunluğu, 0..1 (hafta sonu düşük) */
function busy(t: number) { const d = new Date(t), h = d.getHours() + d.getMinutes() / 60, b = Math.exp(-((h - 13.5) ** 2) / 18); return d.getDay() % 6 === 0 ? b * 0.25 : b; }

export function timesOf(k: RangeKey, now: number) {
  const r = rangeOf(k), step = Math.round(r.step * MIN), end = Math.floor(now / step) * step, n = Math.round(r.min / r.step);
  const l = Array.from({ length: n }, (_, i) => end - (n - 1 - i) * step);
  return end < now && k !== 'live' ? [...l, now] : l;
}
export function timeLabel(k: RangeKey, t: number) {
  if (k === 'live') return new Date(t).toLocaleTimeString('tr-TR');
  const d = new Date(t), hm = d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  return k === '1h' || k === '24h' ? hm : k === '7d' ? `${d.toLocaleDateString('tr-TR', { weekday: 'short' })} ${hm}` : d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });
}

interface Spec { key: string; end: number; amp: number; day?: number; min?: number; max?: number; digits?: number; gapMin?: number; /** Canlı aralıktaki oynama payı */ live: number; }
/** Canlı değer yalnızca zamana bağlıdır: kart, tablo ve grafik aynı anda aynı sayıyı gösterir, geçmiş noktalar kaymaz */
const wave = (key: string, t: number) => 0.6 * noise(key + 'l', t / 13000) + 0.4 * noise(key + 'm', t / 3700);
/** Uyarı sınırları aşılmaz; kartın rengi ve durum cümlesi oynamadan etkilenmez */
const BANDS = [0, 85, 90, 95, 100];
const inBand = (base: number, v: number) => { const i = BANDS.findIndex((b, n) => base >= b && base < BANDS[n + 1]); return Math.round(Math.min(BANDS[i + 1] - 1, Math.max(BANDS[i], 2, v))); };
const CPU_LIVE = 22, RAM_LIVE = 5;
/** Agent düzenli veri gönderiyorsa ölçümler akar */
export const isLive = (r: SystemRow) => r.agent === 'ONLINE' && !noOs(r);
export function liveRow(r: SystemRow, t: number): SystemRow {
  return isLive(r) ? { ...r, cpu: inBand(r.cpu, r.cpu + CPU_LIVE * wave(idOf(r) + 'cpu', t)), mem: inBand(r.mem, r.mem + RAM_LIVE * wave(idOf(r) + 'ram', t)) } : r;
}

function series(times: number[], now: number, s: Spec): (number | null)[] {
  if (times.length > 1 && times[1] - times[0] < 10000) return times.map(t => (s.gapMin ? null : Math.round(Math.min(s.max ?? Infinity, Math.max(s.min ?? 0, s.end + s.live * wave(s.key, t))))));
  const raw = (t: number) => s.amp * (0.6 * noise(s.key + 'a', t / (170 * MIN)) + 0.4 * noise(s.key + 'b', t / (7 * MIN))) + (s.day ?? 0) * (busy(t) - 0.5);
  const off = s.end - raw(now);
  return times.map(t => {
    if (s.gapMin && now - t < s.gapMin * MIN) return null;
    // Anlık değere yakınken tam ona, geriye gittikçe olağan seviyeye döner
    const near = Math.exp(-(now - t) / (180 * MIN));
    const v = raw(t) + off * near + s.end * (1 - near);
    const k = 10 ** (s.digits ?? 0);
    return Math.round(Math.min(s.max ?? Infinity, Math.max(s.min ?? 0, v)) * k) / k;
  });
}

const idOf = (r: SystemRow) => `${r.tenant_id}/${r.sid}/`;
/** Agent kopuksa hiçbir ölçüm, SAP yanıt vermiyorsa yalnızca SAP ölçümleri gelmez */
const osGap = (r: SystemRow) => (r.agent === 'OFFLINE' ? 9 : noOs(r) ? 38 : 0);
const sapGap = (r: SystemRow) => (r.sap === 'up' ? 0 : r.agent === 'OFFLINE' ? 9 : 38);
export const noOs = (r: SystemRow) => r.agent === 'OFFLINE' || (!r.cpu && !r.mem);
/** Ölçüm kesildiyse grafiğin geçmişi olağan seviyeden çizilir */
const cpuOf = (r: SystemRow) => r.cpu || 44, memOf = (r: SystemRow) => r.mem || 61;
export const noSap = (r: SystemRow) => r.sap !== 'up';

/* ---- Kaynak kullanımı ---- */
export const osSeries = (r: SystemRow, times: number[], now: number) => (isLive(r) && times[1] - times[0] < 10000 ? { cpu: times.map(t => liveRow(r, t).cpu), ram: times.map(t => liveRow(r, t).mem) } : {
  cpu: series(times, now, { key: idOf(r) + 'cpu', live: 0, end: cpuOf(r), amp: 13, day: 26, min: 3, max: 99, gapMin: osGap(r) }),
  ram: series(times, now, { key: idOf(r) + 'ram', live: 0, end: memOf(r), amp: 5, day: 8, min: 8, max: 99, gapMin: osGap(r) }),
});
export function hanaMemory(r: SystemRow, times: number[], now: number) {
  const limit = r.env === 'PRD' ? (r.product.startsWith('ECC') ? 384 : 512) : 256;
  const end = Math.round(limit * Math.min(0.94, 0.3 + memOf(r) / 160));
  const used = series(times, now, { key: idOf(r) + 'hana', live: limit * 0.015, end, amp: limit * 0.05, day: limit * 0.09, min: 20, max: limit * 0.97, gapMin: osGap(r) });
  const peak = used.map((v, i) => (v === null ? null : Math.min(limit, Math.round((times[1] - times[0] < 10000 ? end : v) + limit * (0.025 + 0.045 * hash(idOf(r) + 'pk' + Math.floor(times[i] / (30 * MIN))))))));
  return { limit, used, peak };
}
export function disks(r: SystemRow) {
  const k = idOf(r), full = Math.floor(hash(k + 'full') * 4), size = r.env === 'PRD' ? [2048, 512, 200, 150] : [1024, 256, 120, 100];
  return ['/hana/data', '/hana/log', '/usr/sap', '/sapmnt'].map((path, i) => {
    const pct = i === full ? r.disk : Math.round(r.disk * (0.45 + 0.4 * hash(k + path)));
    return { path, pct, total: size[i], used: Math.round((size[i] * pct) / 100) };
  });
}

/* ---- Performans ---- */
export function responseTimes(r: SystemRow, times: number[], now: number) {
  const load = 1 + Math.max(0, cpuOf(r) - 50) / 60, g = sapGap(r), k = idOf(r);
  const mk = (n: string, base: number) => series(times, now, { key: k + n, end: Math.round(base * load * (0.9 + 0.2 * hash(k + n))), live: base * 0.22, amp: base * 0.3, day: base * 0.4, min: base * 0.3, gapMin: g });
  return { dialog: mk('dia', 620), rfc: mk('rfc', 310), db: mk('db', 170) };
}
export function workProcesses(r: SystemRow) {
  const down = noSap(r), k = idOf(r);
  return ([['DIA', 'Diyalog', r.env === 'PRD' ? 30 : 12, 0.95], ['BGD', 'Arka plan', r.env === 'PRD' ? 12 : 5, 0.8], ['UPD', 'Güncelleme', r.env === 'PRD' ? 6 : 2, 0.35]] as const)
    .map(([type, name, total, f]) => ({ type, name, total, busy: down ? 0 : Math.min(total, Math.round((total * r.cpu * f * (0.85 + 0.3 * hash(k + type))) / 100)) }));
}
export function activeUsers(r: SystemRow, now: number) {
  const cap = r.env === 'PRD' ? 120 + Math.round(hash(idOf(r) + 'u') * 160) : 14;
  const at = (t: number) => Math.round(cap * (0.06 + 0.94 * busy(t)) * (0.94 + 0.06 * noise(idOf(r) + 'u', t / (20 * MIN))));
  let peak = 0;
  for (let t = now - 1440 * MIN; t <= now - (noSap(r) ? 38 * MIN : 0); t += 20 * MIN) peak = Math.max(peak, at(t));
  return { now: noSap(r) ? 0 : at(now), peak: Math.max(peak, noSap(r) ? 0 : at(now)) };
}
/** İş ve dump kayıtları saniyelik akmaz; canlı aralıkta son 24 saat gösterilir */
export const logRange = (k: RangeKey): RangeKey => (k === 'live' ? '24h' : k);
export interface JobRow { name: string; program: string; state: 'iptal' | 'uzun'; start: number; min: number; note: string; }
const JOBS: [string, string, string][] = [
  ['ZFI_MIZAN_GECE', 'ZFI_MIZAN', 'Bellek yetersiz kaldı'], ['ZSD_SEVK_AKTAR', 'ZSD_SEVK_001', 'Karşı sistem yanıt vermedi'], ['RBDAPP01_ORDERS', 'RBDAPP01', 'Kayıt başka kullanıcıda kilitli'],
  ['ZMM_STOK_RAPOR', 'ZMM_STOK_RAPOR', 'Veritabanı sorgusu zaman aşımına uğradı'], ['SAP_REORG_SPOOL', 'RSPO1041', 'Yetki eksik'], ['ZPP_MRP_GECE', 'RMMRP000', 'Çalışma süresi sınırı aşıldı'],
];
export function jobs(r: SystemRow, key: RangeKey, now: number): JobRow[] {
  const k = logRange(key);
  const from = now - rangeOf(k).min * MIN, id = idOf(r), day = 1440 * MIN, out: JobRow[] = [];
  for (let d = 0; d < 30; d++) JOBS.forEach(([name, program, note], i) => {
    const base = new Date(now - d * day); base.setHours(1 + i * 3, Math.floor(hash(id + name) * 50), 0, 0);
    if (+base < now - 60 * MIN && +base >= from && hash(id + name + base.toDateString()) < (r.env === 'PRD' ? 0.05 : 0.025)) out.push({ name, program, note, state: 'iptal', start: +base, min: 2 + Math.floor(hash(name + d) * 40) });
  });
  if (r.cpu >= 50 && !noSap(r)) { const j = JOBS[Math.floor(hash(id + 'run') * JOBS.length)], min = 95 + Math.floor(hash(id + 'len') * 120); out.push({ name: j[0], program: j[1], state: 'uzun', start: Math.floor(now / (10 * MIN)) * 10 * MIN - min * MIN, min, note: `Olağan süresi ${Math.round(min / 3)} dk` }); }
  return out.sort((a, b) => b.start - a.start);
}
/** Dump'lar saat saat üretilir; bütün aralıklar aynı kayıtları sayar */
function dumpTimes(r: SystemRow, from: number, now: number) {
  const k = idOf(r) + 'st22', hour = 60 * MIN, rate = (r.env === 'PRD' ? 5 + memOf(r) / 12 : 3) / 24, out: number[] = [];
  for (let h = Math.floor(from / hour) * hour; h <= now; h += hour) {
    const n = Math.floor(rate * (0.4 + 2.2 * busy(h)) * 2 * hash(k + h) + hash(k + 'r' + h));
    for (let i = 0; i < n; i++) { const t = h + hash(k + h + '/' + i) * hour; if (t >= from && t <= now) out.push(t); }
  }
  return out;
}
export function dumps(r: SystemRow, key: RangeKey, now: number) {
  const k = logRange(key);
  const hm = k === '1h' || k === '24h', step = (k === '1h' ? 5 : 60) * MIN, n = k === '1h' ? 12 : k === '24h' ? 24 : k === '7d' ? 7 : 30;
  const day = (i: number) => { const d = new Date(now); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - i); return +d; };
  const times = Array.from({ length: n }, (_, i) => (hm ? Math.floor(now / step) * step - (n - 1 - i) * step : day(n - 1 - i)));
  const ev = dumpTimes(r, times[0], now - (noSap(r) ? sapGap(r) * MIN : 0));
  return { times, counts: times.map((t, i) => ev.filter(e => e >= t && e < (times[i + 1] ?? Infinity)).length) };
}

/* ---- Bileşen sağlığı ---- */
export type CompState = 'up' | 'down' | 'unknown';
export function components(r: SystemRow): { key: string; name: string; state: CompState; note: string }[] {
  const u = r.agent === 'OFFLINE' || r.sap === 'unknown', app: CompState = u ? 'unknown' : r.sap === 'down' ? 'down' : 'up', base: CompState = u ? 'unknown' : 'up';
  return [
    { key: 'ASCS', name: 'Merkezi servisler', state: base, note: 'Mesaj ve kilit sunucusu' },
    { key: 'PAS', name: 'Birincil uygulama sunucusu', state: app, note: 'Kullanıcı girişleri ve işlemler' },
    ...(r.env === 'PRD' ? [{ key: 'AAS', name: 'Ek uygulama sunucusu', state: app, note: 'Yük dağıtımı' }] : []),
    { key: 'HANA DB', name: 'Veritabanı', state: base, note: 'Kayıtlar ve sorgular' },
  ];
}
/** Son 24 saat, yarım saatlik dilimler */
export function uptime(r: SystemRow, now: number) {
  const cur: CompState = noSap(r) ? (r.sap === 'down' ? 'down' : 'unknown') : 'up', bad = noSap(r) ? (r.agent === 'OFFLINE' ? 1 : 2) : 0;
  const cells = Array.from({ length: 48 }, (_, i) => ({ from: now - (48 - i) * 30 * MIN, state: (i >= 48 - bad ? cur : 'up') as CompState }));
  const lost = cur === 'up' ? 0 : sapGap(r);
  return { cells, pct: Math.round((1 - lost / 1440) * 1000) / 10, lost };
}

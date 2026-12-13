export interface RowGroup<T> { key: string; rows: T[]; }

/** Satırları anahtara göre gruplar; grup sırası satırların geliş sırasıdır (en öncelikli kayıt hangi gruptaysa o üstte) */
export function groupRows<T>(rows: T[], key: ((r: T) => string) | null): RowGroup<T>[] {
  if (!key) return [{ key: '', rows }];
  const m = new Map<string, T[]>();
  for (const r of rows) { const k = key(r); m.has(k) ? m.get(k)!.push(r) : m.set(k, [r]); }
  return [...m].map(([k, rs]) => ({ key: k, rows: rs }));
}

/** Kümeye ekler / kümeden çıkarır (kapalı gruplar için) */
export const toggled = (s: Set<string>, k: string) => { const n = new Set(s); n.has(k) ? n.delete(k) : n.add(k); return n; };

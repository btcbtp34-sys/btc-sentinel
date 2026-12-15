import { initials } from '../shared/format';
import { OrgService } from './org.service';
import { OrgRole } from './org-seed';
import { Role, Session } from './sentinel-data.service';

const ROLE_OF: Record<OrgRole, Role> = { ADMIN: 'backoffice', LIDER: 'lead', DANISMAN: 'consultant' };

/** BTC çalışanı oturumu. onShift: demo saati kişinin sıradaki nöbetinin cumartesi 11:00'ine alınır. */
export function staffSession(org: OrgService, id: string, onShift = false): Session | null {
  const c = org.consultant(id);
  if (!c?.active) return null;
  const shift = onShift ? org.nextShift(id) : null;
  return {
    role: ROLE_OF[c.orgRole], consultantId: c.id, name: c.name, title: c.role, initials: initials(c.name), email: c.email,
    ...(shift ? { demoAt: org.span(shift.weekend)[0] + 17 * 3600000 } : {}),
  };
}

/** Müşteri oturumu: portal girişi açık ilk kullanıcı */
export function customerSession(org: OrgService, tenantId: string): Session | null {
  const u = org.usersOf(tenantId).find(x => x.portal && x.active);
  return u ? { role: 'customer', tenantId, name: u.name, title: 'SAP Yöneticisi', initials: initials(u.name), email: u.email } : null;
}

/** Profil menüsündeki hızlı geçişler: her yetki senaryosu tek tıkla denenebilir */
export function quickAccounts(org: OrgService): { label: string; note: string; icon: string; session: Session }[] {
  const staff = (name: string, onShift = false) => { const c = org.byName(name); return c ? staffSession(org, c.id, onShift) : null; };
  const shop = org.tenants().find(t => t.short_name === 'Bereket Tekstil');
  return [
    { label: 'Backoffice', note: 'Tam yetki ve yönetim', icon: 'settings', session: staff('Zeynep Aydın') },
    { label: 'Takım lideri', note: 'Basis Ekip A', icon: 'users', session: staff('Mert Arslan') },
    { label: 'Danışman', note: 'Kendi ekibi ve özel yetkileri', icon: 'user', session: staff('Emre Şahin') },
    { label: 'Danışman, nöbette', note: 'Hafta sonu, kendisine verilen müşteriler', icon: 'calendar', session: staff('Hasan Koçak', true) },
    { label: 'Müşteri', note: 'Bereket Tekstil', icon: 'building', session: shop ? customerSession(org, shop.tenant_id) : null },
  ].filter((x): x is { label: string; note: string; icon: string; session: Session } => !!x.session);
}

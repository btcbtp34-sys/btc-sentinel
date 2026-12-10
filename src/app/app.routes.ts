import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './data/auth.guard';

export const routes: Routes = [
  { path: 'giris', canActivate: [guestGuard], loadComponent: () => import('./pages/login.page').then(m => m.LoginPage), title: 'Giriş · BTC Sentinel' },

  { path: '', canActivate: [authGuard], data: { area: 'home' }, loadComponent: () => import('./pages/home.page').then(m => m.HomePage), title: 'Başlangıç · BTC Sentinel' },

  // Müşteri Portalı (BTC Sentinel Portal)
  { path: 'portal', redirectTo: 'portal/genel-bakis', pathMatch: 'full' },
  { path: 'portal/genel-bakis', canActivate: [authGuard], data: { area: 'portal' }, loadComponent: () => import('./pages/portal/overview.page').then(m => m.OverviewPage), title: 'Genel Bakış · Müşteri Portalı' },
  { path: 'portal/olaylar', canActivate: [authGuard], data: { area: 'portal' }, loadComponent: () => import('./pages/portal/incidents.page').then(m => m.IncidentsPage), title: 'Olaylar · Müşteri Portalı' },
  { path: 'portal/olaylar/:id', canActivate: [authGuard], data: { area: 'portal' }, loadComponent: () => import('./pages/portal/incident.page').then(m => m.IncidentPage), title: 'Olay · Müşteri Portalı' },
  { path: 'portal/asistan', canActivate: [authGuard], data: { area: 'portal' }, loadComponent: () => import('./pages/portal/assistant.page').then(m => m.AssistantPage), title: 'Asistan · Müşteri Portalı' },

  // Operasyon Merkezi (BTC Sentinel Core)
  { path: 'merkez', redirectTo: 'merkez/izleme', pathMatch: 'full' },
  { path: 'merkez/izleme', canActivate: [authGuard], data: { area: 'merkez' }, loadComponent: () => import('./pages/merkez/monitor.page').then(m => m.MonitorPage), title: 'Canlı İzleme · Operasyon' },
  { path: 'merkez/izleme/:id', canActivate: [authGuard], data: { area: 'merkez' }, loadComponent: () => import('./pages/merkez/tenant-detail.page').then(m => m.TenantDetailPage), title: 'Müşteri · Canlı İzleme' },
  { path: 'merkez/alarmlar', canActivate: [authGuard], data: { area: 'merkez' }, loadComponent: () => import('./pages/merkez/alarms.page').then(m => m.AlarmsPage), title: 'Sistem Alarmları · Operasyon' },
  { path: 'merkez/alarmlar/:id', canActivate: [authGuard], data: { area: 'merkez' }, loadComponent: () => import('./pages/merkez/alarm-detail.page').then(m => m.AlarmDetailPage), title: 'Alarm · Sistem Alarmları' },
  { path: 'merkez/triage', canActivate: [authGuard], data: { area: 'merkez' }, loadComponent: () => import('./pages/merkez/triage.page').then(m => m.TriagePage), title: 'Triage Kuyruğu · Operasyon' },
  { path: 'merkez/triage/:id', canActivate: [authGuard], data: { area: 'merkez' }, loadComponent: () => import('./pages/merkez/triage-detail.page').then(m => m.TriageDetailPage), title: 'Olay · Triage' },
  { path: 'merkez/yonetim', canActivate: [authGuard], data: { area: 'merkez' }, loadComponent: () => import('./pages/merkez/admin.page').then(m => m.AdminPage), title: 'Yönetim · Operasyon' },
  { path: 'merkez/yonetim/musteri/:id', canActivate: [authGuard], data: { area: 'merkez' }, loadComponent: () => import('./pages/merkez/tenant-settings.page').then(m => m.TenantSettingsPage), title: 'Müşteri ayarları · Yönetim' },

  // Müşteri sunucusundaki BTC Sentinel Agent'ın yerel ekranı
  { path: 'agent', canActivate: [authGuard], data: { area: 'agent' }, loadComponent: () => import('./pages/agent/agent.page').then(m => m.AgentPage), title: 'Agent Konsolu · BTC Sentinel' },

  { path: '**', redirectTo: 'giris' },
];

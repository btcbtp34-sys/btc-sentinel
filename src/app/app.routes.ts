import { inject } from '@angular/core';
import { Router, Routes } from '@angular/router';
import { authGuard, guestGuard } from './data/auth.guard';

export const routes: Routes = [
  { path: 'giris', canActivate: [guestGuard], loadComponent: () => import('./pages/login.page').then(m => m.LoginPage), title: 'Giriş · BTC Sentinel' },
  // Her rolün kendi giriş ekranı: musteri, danisman, takim-lideri, backoffice
  { path: 'giris/:kapi', canActivate: [guestGuard], loadComponent: () => import('./pages/login.page').then(m => m.LoginPage), title: 'Giriş · BTC Sentinel' },

  { path: '', canActivate: [authGuard], data: { area: 'home' }, loadComponent: () => import('./pages/home.page').then(m => m.HomePage), title: 'Genel Bakış · BTC Sentinel' },

  // Müşteri Portalı (BTC Sentinel Portal)
  { path: 'portal', redirectTo: 'portal/izleme', pathMatch: 'full' },
  { path: 'portal/izleme', canActivate: [authGuard], data: { area: 'portal' }, loadComponent: () => import('./pages/portal/overview.page').then(m => m.OverviewPage), title: 'Canlı İzleme · Müşteri Portalı' },
  { path: 'portal/kritik', canActivate: [authGuard], data: { area: 'portal' }, loadComponent: () => import('./pages/portal/critical.page').then(m => m.PortalCriticalPage), title: 'Kritik Hatalar · Müşteri Portalı' },
  { path: 'portal/kaynak', canActivate: [authGuard], data: { area: 'portal' }, loadComponent: () => import('./pages/portal/resources.page').then(m => m.ResourcesPage), title: 'Kaynak Kullanımı · Müşteri Portalı' },
  { path: 'portal/performans', canActivate: [authGuard], data: { area: 'portal' }, loadComponent: () => import('./pages/portal/performance.page').then(m => m.PerformancePage), title: 'Performans · Müşteri Portalı' },
  // Eski bağlantılar
  { path: 'portal/genel-bakis', redirectTo: 'portal/izleme', pathMatch: 'full' },
  { path: 'portal/olaylar', redirectTo: 'portal/izleme', pathMatch: 'full' },
  { path: 'portal/olaylar/:id', redirectTo: ({ params }) => inject(Router).createUrlTree(['/portal/izleme'], { queryParams: { kayit: params['id'] } }) },
  { path: 'portal/asistan', redirectTo: 'portal/izleme', pathMatch: 'full' },

  // Operasyon Merkezi (BTC Sentinel Core)
  { path: 'merkez', redirectTo: 'merkez/izleme', pathMatch: 'full' },
  { path: 'merkez/izleme', canActivate: [authGuard], data: { area: 'merkez' }, loadComponent: () => import('./pages/merkez/monitor.page').then(m => m.MonitorPage), title: 'Canlı İzleme · Operasyon' },
  { path: 'merkez/izleme/:id', redirectTo: ({ params }) => inject(Router).createUrlTree(['/merkez/izleme'], { queryParams: { musteri: params['id'] } }) },
  { path: 'merkez/kritik', canActivate: [authGuard], data: { area: 'merkez' }, loadComponent: () => import('./pages/merkez/critical.page').then(m => m.CriticalPage), title: 'Kritik Hatalar · Operasyon' },
  { path: 'merkez/ekibim', canActivate: [authGuard], data: { area: 'ekip' }, loadComponent: () => import('./pages/merkez/my-team.page').then(m => m.MyTeamPage), title: 'Ekibim · Operasyon' },
  { path: 'merkez/alarmlar', canActivate: [authGuard], data: { area: 'merkez' }, loadComponent: () => import('./pages/merkez/alarms.page').then(m => m.AlarmsPage), title: 'Sistem Alarmları · Operasyon' },
  // Detaylar listenin sağ panelinde açılır
  { path: 'merkez/alarmlar/:id', redirectTo: ({ params }) => inject(Router).createUrlTree(['/merkez/alarmlar'], { queryParams: { alarm: params['id'] } }) },
  { path: 'merkez/triage', canActivate: [authGuard], data: { area: 'merkez' }, loadComponent: () => import('./pages/merkez/triage.page').then(m => m.TriagePage), title: 'Triage Kuyruğu · Operasyon' },
  { path: 'merkez/triage/:id', redirectTo: ({ params }) => inject(Router).createUrlTree(['/merkez/triage'], { queryParams: { olay: params['id'] } }) },
  // Backoffice (yönetim ekranları)
  { path: 'backoffice', canActivate: [authGuard], data: { area: 'backoffice' }, loadComponent: () => import('./pages/backoffice/home.page').then(m => m.BoHomePage), title: 'Özet · Backoffice' },
  { path: 'backoffice/ekipler', canActivate: [authGuard], data: { area: 'backoffice' }, loadComponent: () => import('./pages/backoffice/teams.page').then(m => m.TeamsPage), title: 'Ekipler · Backoffice' },
  { path: 'backoffice/musteriler', canActivate: [authGuard], data: { area: 'backoffice' }, loadComponent: () => import('./pages/backoffice/customers.page').then(m => m.CustomersPage), title: 'Müşteriler · Backoffice' },
  { path: 'backoffice/nobet', canActivate: [authGuard], data: { area: 'backoffice' }, loadComponent: () => import('./pages/backoffice/roster.page').then(m => m.RosterPage), title: 'Nöbet Planı · Backoffice' },
  { path: 'backoffice/kurallar', canActivate: [authGuard], data: { area: 'backoffice' }, loadComponent: () => import('./pages/backoffice/rules.page').then(m => m.RulesPage), title: 'Hata Kuralları · Backoffice' },
  { path: 'backoffice/cagri-listesi', canActivate: [authGuard], data: { area: 'backoffice' }, loadComponent: () => import('./pages/backoffice/calls.page').then(m => m.CallsPage), title: 'Çağrı Listesi · Backoffice' },
  { path: 'backoffice/ayarlar', canActivate: [authGuard], data: { area: 'backoffice' }, loadComponent: () => import('./pages/merkez/admin.page').then(m => m.AdminPage), title: 'Sistem Ayarları · Backoffice' },
  { path: 'backoffice/musteriler/:id', canActivate: [authGuard], data: { area: 'backoffice' }, loadComponent: () => import('./pages/merkez/tenant-settings.page').then(m => m.TenantSettingsPage), title: 'Müşteri ayarları · Backoffice' },
  // Yönetim Backoffice'e taşındı
  { path: 'merkez/yonetim', redirectTo: 'backoffice/ayarlar', pathMatch: 'full' },
  { path: 'merkez/yonetim/musteri/:id', redirectTo: 'backoffice/musteriler/:id' },

  { path: '**', redirectTo: 'giris' },
];

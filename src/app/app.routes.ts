import { inject } from '@angular/core';
import { Router, Routes } from '@angular/router';
import { authGuard, guestGuard } from './data/auth.guard';

export const routes: Routes = [
  { path: 'giris', canActivate: [guestGuard], loadComponent: () => import('./pages/login.page').then(m => m.LoginPage), title: 'Giriş · BTC Sentinel' },

  { path: '', canActivate: [authGuard], data: { area: 'home' }, loadComponent: () => import('./pages/home.page').then(m => m.HomePage), title: 'Genel Bakış · BTC Sentinel' },

  // Müşteri Portalı (BTC Sentinel Portal)
  { path: 'portal', redirectTo: 'portal/genel-bakis', pathMatch: 'full' },
  { path: 'portal/genel-bakis', canActivate: [authGuard], data: { area: 'portal' }, loadComponent: () => import('./pages/portal/overview.page').then(m => m.OverviewPage), title: 'Genel Bakış · Müşteri Portalı' },
  // Müşteri tarafında tek sayfa: eski olay/asistan bağlantıları Genel Bakış'a gider
  { path: 'portal/olaylar', redirectTo: 'portal/genel-bakis', pathMatch: 'full' },
  { path: 'portal/olaylar/:id', redirectTo: ({ params }) => inject(Router).createUrlTree(['/portal/genel-bakis'], { queryParams: { kayit: params['id'] } }) },
  { path: 'portal/asistan', redirectTo: 'portal/genel-bakis', pathMatch: 'full' },

  // Operasyon Merkezi (BTC Sentinel Core)
  { path: 'merkez', redirectTo: 'merkez/izleme', pathMatch: 'full' },
  { path: 'merkez/izleme', canActivate: [authGuard], data: { area: 'merkez' }, loadComponent: () => import('./pages/merkez/monitor.page').then(m => m.MonitorPage), title: 'Canlı İzleme · Operasyon' },
  { path: 'merkez/izleme/:id', redirectTo: ({ params }) => inject(Router).createUrlTree(['/merkez/izleme'], { queryParams: { musteri: params['id'] } }) },
  { path: 'merkez/alarmlar', canActivate: [authGuard], data: { area: 'merkez' }, loadComponent: () => import('./pages/merkez/alarms.page').then(m => m.AlarmsPage), title: 'Sistem Alarmları · Operasyon' },
  // Detaylar listenin sağ panelinde açılır
  { path: 'merkez/alarmlar/:id', redirectTo: ({ params }) => inject(Router).createUrlTree(['/merkez/alarmlar'], { queryParams: { alarm: params['id'] } }) },
  { path: 'merkez/triage', canActivate: [authGuard], data: { area: 'merkez' }, loadComponent: () => import('./pages/merkez/triage.page').then(m => m.TriagePage), title: 'Triage Kuyruğu · Operasyon' },
  { path: 'merkez/triage/:id', redirectTo: ({ params }) => inject(Router).createUrlTree(['/merkez/triage'], { queryParams: { olay: params['id'] } }) },
  { path: 'merkez/yonetim', canActivate: [authGuard], data: { area: 'merkez' }, loadComponent: () => import('./pages/merkez/admin.page').then(m => m.AdminPage), title: 'Yönetim · Operasyon' },
  { path: 'merkez/yonetim/musteri/:id', canActivate: [authGuard], data: { area: 'merkez' }, loadComponent: () => import('./pages/merkez/tenant-settings.page').then(m => m.TenantSettingsPage), title: 'Müşteri ayarları · Yönetim' },


  { path: '**', redirectTo: 'giris' },
];

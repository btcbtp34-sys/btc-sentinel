import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { ROLE_INFO, SentinelDataService } from './sentinel-data.service';

/**
 * Oturum yoksa giriş ekranına gönderir.
 * Rolün göremeyeceği bir alana girilirse rolün ana sayfasına yönlendirir.
 * Kullanım: canActivate: [authGuard], data: { area: 'merkez' }
 */
export const authGuard: CanActivateFn = route => {
  const data = inject(SentinelDataService);
  const router = inject(Router);
  const s = data.session();
  if (!s) return router.createUrlTree(['/giris']);
  const area = route.data?.['area'] as string | undefined;
  if (area && !ROLE_INFO[s.role].areas.includes(area)) return router.parseUrl(ROLE_INFO[s.role].home);
  return true;
};

/** Giriş yapılmışsa giriş ekranı yerine rolün ana sayfasına gönderir */
export const guestGuard: CanActivateFn = () => {
  const s = inject(SentinelDataService).session();
  return s ? inject(Router).parseUrl(ROLE_INFO[s.role].home) : true;
};

import { ApplicationConfig, LOCALE_ID, provideZoneChangeDetection } from '@angular/core';
import { registerLocaleData } from '@angular/common';
import localeTr from '@angular/common/locales/tr';
import { provideRouter, withInMemoryScrolling, withViewTransitions } from '@angular/router';
import { provideSpartanHlm } from '@spartan-ng/helm/utils';
import { routes } from './app.routes';

registerLocaleData(localeTr);

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(routes, withInMemoryScrolling({ scrollPositionRestoration: 'top' }), withViewTransitions({
      skipInitialTransition: true,
      // Yalnızca sorgu parametresi değişiyorsa (panel aç/kapa, filtre) geçiş animasyonu yapılmaz
      onViewTransitionCreated: ({ transition, from, to }) => {
        const path = (s: typeof from) => s.pathFromRoot.flatMap(r => r.url.map(u => u.path)).join('/');
        if (path(from) === path(to)) transition.skipTransition();
      },
    })),
    { provide: LOCALE_ID, useValue: 'tr' },
    provideSpartanHlm(),
  ],
};

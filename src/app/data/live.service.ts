import { Injectable, signal } from '@angular/core';

export const LIVE_STEP = 2000;
const beat = () => Math.floor(Date.now() / LIVE_STEP) * LIVE_STEP;

/** Canlı ölçümlerin ortak saati: 2 saniyede bir ilerler; duraklatılınca ya da sekme arkadayken durur */
@Injectable({ providedIn: 'root' })
export class LiveService {
  readonly on = signal(true);
  readonly now = signal(beat());
  constructor() { setInterval(() => { if (this.on() && !document.hidden) this.now.set(beat()); }, LIVE_STEP); }
}

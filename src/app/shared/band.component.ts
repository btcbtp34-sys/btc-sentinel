import { Component, booleanAttribute, input } from '@angular/core';

/**
 * Premium üst bant (tüm sayfalarda ortak).
 * Kullanım:
 *  <ui-band [tone]="'amber'" live="Canlı · 7/24 izleniyor" [title]="..." [text]="...">
 *    <div band-pills>…cam haplar / geri bağlantısı…</div>
 *    <div band-side class="ftiles">…filtre kartları ya da .gk kutuları…</div>
 *  </ui-band>
 */
@Component({
  selector: 'ui-band',
  standalone: true,
  template: `
    <section class="band" [attr.data-tone]="tone()">
      <div class="glow g1"></div><div class="glow g2"></div><div class="grid-bg"></div>
      <div class="band-in" [class.solo]="solo()">
        <div class="b-left">
          <ng-content select="[band-top]" />
          @if (live()) { <span class="live"><span class="pulse"></span> {{ live() }}</span> }
          <h1>{{ title() }}</h1>
          @if (text()) { <p>{{ text() }}</p> }
          <ng-content select="[band-pills]" />
        </div>
        <ng-content select="[band-side]" />
      </div>
    </section>
  `,
  styles: [`
    :host { display: block; margin-bottom: 18px; }
    .band { position: relative; overflow: hidden; border-radius: 28px; color: #fff; isolation: isolate;
      background: linear-gradient(125deg, #0b1f4b 0%, #1c2f7a 48%, #4b3bb3 100%); box-shadow: 0 24px 48px -28px rgba(11,31,75,.7); }
    .band[data-tone=red] { background: linear-gradient(125deg, #0b1f4b 0%, #4a1d4f 55%, #9b2335 100%); }
    .glow { position: absolute; border-radius: 50%; filter: blur(60px); opacity: .55; z-index: -1; pointer-events: none; }
    .g1 { width: 380px; height: 380px; right: -60px; top: -140px; background: #6d8bff; animation: drift 14s ease-in-out infinite alternate; }
    .g2 { width: 300px; height: 300px; left: 30%; bottom: -200px; background: #8b5cf6; animation: drift 18s ease-in-out infinite alternate-reverse; }
    @keyframes drift { to { transform: translate(-40px, 30px) scale(1.1); } }
    .grid-bg { position: absolute; inset: 0; z-index: -1; opacity: .07; pointer-events: none;
      background-image: linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px); background-size: 34px 34px;
      mask-image: linear-gradient(90deg, transparent, #000 40%, #000 70%, transparent); }
    .band-in { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr); gap: 28px; padding: 30px 34px; align-items: center; }
    .band-in.solo, .band-in:has(> .b-left:only-child) { grid-template-columns: minmax(0, 1fr); }
    .live { display: inline-flex; align-items: center; gap: 8px; font-size: 12.5px; font-weight: 500; color: rgba(255,255,255,.8); }
    .pulse { width: 8px; height: 8px; border-radius: 50%; background: #4ade80; animation: breathe 2.4s ease-in-out infinite; }
    .band[data-tone=amber] .pulse { background: #fbbf24; }
    .band[data-tone=red] .pulse { background: #f87171; }
    @keyframes breathe { 0%, 100% { box-shadow: 0 0 0 0 rgba(255,255,255,0); transform: scale(1); } 50% { box-shadow: 0 0 0 7px rgba(255,255,255,.08); transform: scale(1.15); } }
    h1 { font-family: var(--display); font-size: 30px; font-weight: 700; line-height: 1.2; letter-spacing: -.015em; margin: 12px 0 8px; color: #fff; }
    p { color: rgba(255,255,255,.78); font-size: 14.5px; line-height: 1.55; max-width: 620px; }
    @media (max-width: 1200px) { .band-in { grid-template-columns: minmax(0, 1fr); } }
    @media (max-width: 640px) { .band-in { padding: 22px 20px; } h1 { font-size: 22px; } }
    @media (prefers-reduced-motion: reduce) { .pulse, .glow { animation: none; } }
  `],
})
export class BandComponent {
  tone = input<string>('green');
  live = input<string>('');
  title = input.required<string>();
  text = input<string>('');
  solo = input(false, { transform: booleanAttribute });
}

import { Component, computed, input } from '@angular/core';
import { IconComponent } from './icon.component';

export interface FlowStep {
  icon: string; label: string;
  /** Alt satırlar: kim / ne oldu ve saat */
  note?: string; time?: string;
  /** wait olan ilk adım sıradaki adımdır; skip: gerek kalmadı */
  state: 'done' | 'now' | 'bad' | 'skip' | 'wait';
}

/** Kaydın akış diyagramı (yalnızca BTC ekibinin ekranlarında): hangi adımlar bitti, sırada ne var */
@Component({
  selector: 'ui-flow',
  standalone: true,
  imports: [IconComponent],
  template: `
    <ol aria-label="Kayıt akışı">
      @for (s of list(); track $index) {
        <li [attr.data-s]="s.state" [attr.aria-current]="s.state === 'now' ? 'step' : null">
          <span class="fi"><ui-icon [name]="s.icon" [size]="16" /></span>
          <span class="fx"><b>{{ s.label }}</b>@if (s.note) { <span>{{ s.note }}</span> }@if (s.time) { <time>{{ s.time }}</time> }</span>
        </li>
      }
    </ol>
  `,
  styles: [`
    :host { display: block; container-type: inline-size; }
    ol { list-style: none; margin: 0; padding: 0; display: flex; } li { --f: var(--line-2); position: relative; flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; align-items: center; gap: 8px; text-align: center; }
    li:not(:last-child)::after { content: ''; position: absolute; top: 17px; left: calc(50% + 22px); right: calc(-50% + 22px); height: 2px; background: var(--f); }
    li[data-s=done] { --f: var(--green); } li[data-s=bad] { --f: var(--red); }
    .fi { width: 36px; height: 36px; border-radius: 50%; display: grid; place-items: center; flex: none; border: 2px solid var(--line-2); background: var(--surface); color: var(--text-3); }
    [data-s=done] .fi { background: var(--green); border-color: var(--green); color: var(--surface); } [data-s=bad] .fi { background: var(--red); border-color: var(--red); color: var(--surface); } [data-s=now] .fi { border-color: var(--acc-2); background: var(--acc-soft); color: var(--acc-text); } [data-s=skip] .fi { border-style: dashed; }
    .fx { display: flex; flex-direction: column; gap: 1px; max-width: 100%; padding: 0 3px; font-size: 12px; line-height: 1.35; color: var(--text-2); overflow-wrap: anywhere; } .fx b { font-size: 12.5px; font-weight: 600; color: var(--text); } time { color: var(--text-3); }
    [data-s=wait] b, [data-s=skip] b { color: var(--text-3); font-weight: 500; } [data-s=bad] .fx span { color: var(--red-text); } [data-s=now] .fx b { color: var(--acc-text); }
    @container (max-width: 480px) { ol { flex-direction: column; gap: 14px; } li { flex-direction: row; align-items: flex-start; gap: 12px; text-align: left; } li:not(:last-child)::after { top: 40px; bottom: -10px; left: 17px; right: auto; width: 2px; height: auto; } }
  `],
})
export class FlowComponent {
  steps = input.required<FlowStep[]>();
  /** Süren adım belirtilmemişse ilk bekleyen adım "sıradaki" olur */
  list = computed(() => {
    const l = this.steps(), next = l.some(s => s.state === 'now') ? -1 : l.findIndex(s => s.state === 'wait');
    return l.map((s, i): FlowStep => (i === next ? { ...s, state: 'now', note: s.note ?? 'Sırada' } : s));
  });
}

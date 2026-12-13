import { Component, input, model } from '@angular/core';
import { IconComponent } from './icon.component';

/** "Grupla" seçici: basılan alana göre gruplar, tekrar basınca gruplamayı kaldırır */
@Component({
  selector: 'ui-group-by',
  standalone: true,
  imports: [IconComponent],
  template: `
    <span class="l"><ui-icon name="layers" [size]="14" /> Grupla</span>
    @for (o of options(); track o.key) {
      <button type="button" [class.on]="value() === o.key" [attr.aria-pressed]="value() === o.key" (click)="value.set(value() === o.key ? '' : o.key)">
        {{ o.label }} @if (value() === o.key) { <ui-icon name="x" [size]="12" /> }
      </button>
    }
  `,
  styles: [`
    :host { display: inline-flex; align-items: center; gap: 6px; }
    .l { display: inline-flex; align-items: center; gap: 5px; font-size: 12.5px; color: var(--text-3); margin-right: 2px; }
    button { display: inline-flex; align-items: center; gap: 5px; height: 32px; padding: 0 13px; border-radius: var(--pill); border: 1px dashed var(--line-2); background: #fff; font: inherit; font-size: 12.5px; font-weight: 600; color: var(--text-2); cursor: pointer; white-space: nowrap; }
    button:hover { border-color: var(--acc-2); color: var(--acc-text); }
    button.on { border: 1px solid var(--acc); background: var(--acc-soft); color: var(--acc-text); }
  `],
})
export class GroupByComponent {
  options = input.required<{ key: string; label: string }[]>();
  value = model('');
}

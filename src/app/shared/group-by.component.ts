import { Component, input, model, output } from '@angular/core';
import { IconComponent } from './icon.component';

/** Tablonun üstündeki grup etiketi: seçili alan oklu görünür (basınca A-Z / Z-A), × gruplamayı kaldırır, diğer alana basınca ona göre gruplar */
@Component({
  selector: 'ui-group-by',
  standalone: true,
  imports: [IconComponent],
  template: `
    <span class="l"><ui-icon name="layers" [size]="14" /> Grupla:</span>
    @for (o of options(); track o.key) {
      @if (value() === o.key) {
        <span class="on">
          <button type="button" (click)="desc.set(!desc())" [title]="desc() ? 'Z-A sıralı' : 'A-Z sıralı'" [attr.aria-label]="o.label + ' grup sırasını çevir'">{{ o.label }} <span class="ar">{{ desc() ? '↓' : '↑' }}</span></button>
          <button type="button" class="x" (click)="value.set('')" title="Gruplamayı kaldır" aria-label="Gruplamayı kaldır"><ui-icon name="x" [size]="13" /></button>
        </span>
      } @else {
        <button type="button" class="off" (click)="value.set(o.key)">{{ o.label }}</button>
      }
    }
    @if (value()) { <button type="button" class="off" (click)="all.emit()">{{ closed() ? 'Tümünü aç' : 'Tümünü kapat' }}</button> }
  `,
  styles: [`
    :host { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 6px; max-width: 100%; }
    .l { display: inline-flex; align-items: center; gap: 5px; font-size: 12.5px; color: var(--text-2); margin-right: 2px; }
    button { border: 0; background: none; font: inherit; font-size: 13px; font-weight: 600; color: inherit; cursor: pointer; white-space: nowrap; }
    .on { display: inline-flex; align-items: center; height: 32px; border-radius: var(--pill); background: var(--navy); color: #fff; }
    .on button { height: 100%; padding: 0 4px 0 14px; } .on .x { padding: 0 10px 0 6px; opacity: .7; } .on .x:hover { opacity: 1; }
    .ar { margin-left: 4px; font-size: 14px; }
    .off { height: 32px; padding: 0 14px; border-radius: var(--pill); border: 1px solid var(--line-2); background: var(--surface); color: var(--text-2); }
    .off:hover { border-color: var(--acc-2); color: var(--acc-text); }
  `],
})
export class GroupByComponent {
  options = input.required<{ key: string; label: string }[]>();
  value = model('');
  desc = model(false);
  closed = input(false);
  all = output<void>();
}

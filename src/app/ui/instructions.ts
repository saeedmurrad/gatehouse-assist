import { Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Instruction } from '../../core/types';
import { Store } from '../store';
import { FORMAT } from './format';
import { Icon } from './icon';

/** What the last officer asked this one to do. Each stays until somebody marks it done. */
@Component({
  selector: 'app-instructions',
  imports: [RouterLink, Icon, FORMAT],
  template: `
    <ul>
      @for (i of items(); track i.id) {
        <li [class.important]="i.important" [class.done]="!!i.doneAt">
          <span class="ico"><app-icon [name]="i.doneAt ? 'check' : i.important ? 'flag' : 'message-square'" [size]="17" /></span>
          <span class="words">
            @if (i.important && !i.doneAt) { <span class="tagline">Important</span> }
            <b>{{ i.text }}</b>
            <span class="muted small">@if (i.registration) { <a [routerLink]="['/visit', i.visitId]">{{ i.registration }}</a>, }from {{ i.from }}, {{ i.at | ukTime }}@if (i.doneAt) {. Done by {{ i.doneBy }} at {{ i.doneAt | ukTime }}}</span>
          </span>
          @if (actions() && !i.doneAt) {
            @if (i.handoverId) { <button type="button" class="btn sm" (click)="done(i)" [attr.aria-label]="'Mark done: ' + i.text"><app-icon name="check" [size]="15" />Done</button> }
            @else { <button type="button" class="btn quiet sm" (click)="remove(i)" [attr.aria-label]="'Remove: ' + i.text"><app-icon name="trash-2" [size]="15" />Remove</button> }
          }
        </li>
      }
    </ul>
  `,
  styles: `
    ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; }
    li { display: flex; gap: 12px; align-items: center; padding: 12px 14px; border: 1px solid var(--line); border-radius: 10px; background: var(--sunken); }
    .ico { flex: none; width: 34px; height: 34px; border-radius: 9px; display: grid; place-items: center; background: var(--primary-soft); color: var(--primary); }
    .words { flex: 1; display: grid; gap: 1px; min-width: 0; line-height: 1.4; } .words b { font-weight: 600; }
    .tagline { color: var(--red); font-size: 12.5px; font-weight: 700; }
    .important { border-color: var(--red-line); } .important .ico { background: var(--red-soft); color: var(--red); }
    .done { background: none; } .done b { font-weight: 450; color: var(--muted); } .done .ico { background: var(--ok-soft); color: var(--ok); } .done.important { border-color: var(--line); }
  `,
})
export class Instructions {
  readonly items = input.required<Instruction[]>();
  readonly actions = input(true);
  private readonly store = inject(Store);
  protected done(i: Instruction) {
    const r = this.store.run((c) => c.completeInstruction(i.id));
    this.store.say(r.ok ? 'Marked done' : r.error);
  }
  protected remove(i: Instruction) {
    const r = this.store.run((c) => c.removeInstruction(i.id));
    this.store.say(r.ok ? 'Instruction removed' : r.error);
  }
}

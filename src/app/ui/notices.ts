import { afterNextRender, Component, computed, ElementRef, inject, input, viewChild } from '@angular/core';
import { Notice } from '../../core/types';
import { Store } from '../store';
import { Icon } from './icon';
import { Instructions } from './instructions';

/** The notices as they would be pinned up in the gatehouse: a heading to catch the eye, then what to do. */
@Component({
  selector: 'app-notice-list',
  imports: [Icon],
  template: `
    <ul [class.brief]="brief()" [class.columns]="columns()">
      @for (n of notices(); track n.id) {
        <li [class.vehicle]="!!n.registration">
          <span class="ico"><app-icon [name]="n.icon" [size]="brief() ? 16 : 20" /></span>
          <span class="words"><b>{{ n.title }}</b>@if (!brief()) { <span>{{ n.text }}@if (n.registration) { &ngsp;Only {{ n.authorisers }} can authorise it. }</span> }</span>
        </li>
      }
    </ul>
  `,
  styles: `
    ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; }
    li { display: flex; gap: 12px; align-items: flex-start; padding: 12px 14px; border: 1px solid var(--line); border-radius: 10px; background: var(--sunken); }
    .ico { flex: none; display: grid; place-items: center; width: 36px; height: 36px; border-radius: 9px; background: var(--amber-soft); color: var(--amber); }
    .words { display: grid; gap: 2px; min-width: 0; }
    .words span { color: var(--muted); }
    li.vehicle { border-color: var(--red-line); background: var(--red-soft); }
    li.vehicle .ico { background: var(--red); color: #fff; }
    li.vehicle .words span { color: var(--text); }
    @media (min-width: 900px) { .columns { grid-template-columns: 1fr 1fr; } .columns li.vehicle { grid-column: 1 / -1; order: -1; } }
    .brief { gap: 0; }
    .brief li { padding: 9px 0; border: 0; border-top: 1px solid var(--line); border-radius: 0; background: none; align-items: center; gap: 10px; }
    .brief li:first-child { border-top: 0; padding-top: 0; } .brief li:last-child { padding-bottom: 0; }
    .brief .ico { width: 28px; height: 28px; border-radius: 7px; }
    .brief b { font-weight: 550; }
  `,
})
export class NoticeList {
  readonly notices = input.required<Notice[]>();
  /** Headings only, for a narrow panel. */
  readonly brief = input(false);
  /** Two columns where there is room, like a board. */
  readonly columns = input(false);
}

/** Shown once to whoever logs in, before anything else, the way a notice by the gatehouse door is read on the way in. */
@Component({
  selector: 'app-shift-notices',
  imports: [Icon, Instructions, NoticeList],
  template: `
    <dialog #box aria-labelledby="shift-notices" (close)="store.closeNotices()">
      <p class="eyebrow"><app-icon name="bell" [size]="16" />Start of shift</p>
      <h2 id="shift-notices">Notices for whoever is on duty</h2>
      @if (instructions().length) {
        <div class="left"><h3>Left for you by the last shift</h3><app-instructions [items]="instructions()" [actions]="false" /></div>
      }
      <p class="muted">{{ notices().length }} quick reminders. They stay on the dashboard, and Sign in repeats each one at the step it applies to.</p>
      <app-notice-list [notices]="notices()" />
      <form method="dialog"><button class="btn primary lg" autofocus><app-icon name="check" />Got it</button></form>
    </dialog>
  `,
  styles: `
    dialog { border: 0; border-radius: 16px; padding: 28px; width: min(600px, calc(100vw - 24px)); max-height: calc(100dvh - 24px); background: var(--surface); color: var(--text); box-shadow: 0 24px 80px #0008; }
    dialog[open] { display: grid; gap: 14px; }
    dialog::backdrop { background: #0b0e12b8; }
    .eyebrow { display: flex; align-items: center; gap: 8px; margin: 0; font-size: 13px; font-weight: 650; letter-spacing: 0.04em; text-transform: uppercase; color: var(--amber); }
    h2 { margin: 0; font-size: 24px; }
    .left { display: grid; gap: 10px; } h3 { font-size: 16px; }
    form { position: sticky; bottom: -28px; margin: 0 -28px -28px; padding: 14px 28px 22px; background: var(--surface); border-top: 1px solid var(--line); }
    @media (max-width: 520px) { dialog { padding: 20px 16px; } h2 { font-size: 21px; } form { bottom: -20px; margin: 0 -16px -20px; padding: 12px 16px 16px; } form .btn { width: 100%; } }
  `,
})
export class ShiftNotices {
  protected readonly store = inject(Store);
  protected readonly notices = computed(() => this.store.records().notices());
  protected readonly instructions = computed(() => this.store.records().openInstructions());
  private readonly box = viewChild.required<ElementRef<HTMLDialogElement>>('box');

  constructor() {
    afterNextRender(() => {
      const box = this.box().nativeElement;
      box.showModal();
      // On a phone the list is taller than the screen. Start at the heading, not at the button that takes the focus.
      box.scrollTop = 0;
    });
  }
}

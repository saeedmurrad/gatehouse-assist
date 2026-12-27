import { Component, input } from '@angular/core';
import { Notice } from '../../core/types';
import { Icon } from './icon';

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

import { Component, computed, ElementRef, inject, input, signal, viewChild } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { Tip, TipPlace } from '../../core/types';
import { Store } from '../store';
import { Icon } from './icon';

/** Two or three short tips for the job in hand. */
@Component({
  selector: 'app-tips',
  imports: [Icon],
  template: `
    <section class="tips" aria-label="Quick tips">
      <p class="eyebrow"><app-icon name="lightbulb" [size]="15" />Quick tips</p>
      <ul>@for (t of tips(); track t.id) { <li><b>{{ t.title }}</b><span>{{ t.text }}</span></li> }</ul>
    </section>
  `,
  styles: `
    .tips { border-radius: 10px; background: var(--primary-soft); padding: 14px 16px; }
    .eyebrow { display: flex; gap: 7px; align-items: center; color: var(--primary); font-weight: 650; font-size: 13px; margin-bottom: 8px; }
    ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; } li { display: grid; font-size: 14px; line-height: 1.4; } li span { color: var(--muted); }
  `,
})
export class Tips {
  readonly at = input.required<TipPlace>();
  readonly max = input(3);
  private readonly store = inject(Store);
  protected readonly tips = computed(() => this.store.site.tips.filter((t) => t.at.includes(this.at())).slice(0, this.max()));
}

export const TIP_TOPICS: [TipPlace, string][] = [
  ['VEHICLE', 'At the window'], ['LOAD', 'The load'], ['DETAILS', 'Numbers and codes'], ['BAYS', 'Bays'], ['RADIO', 'Phone and radio'],
  ['SIGN_OUT', 'Signing out'], ['EMERGENCY', 'Emergency'], ['SHIFT', 'End of shift'], ['PRINTER', 'When it breaks'],
];
/** Which topic opens first on each screen. */
const FOR_PAGE: [RegExp, TipPlace][] = [[/^\/book-in/, 'VEHICLE'], [/^\/book-out/, 'SIGN_OUT'], [/^\/(yard|bays)/, 'BAYS'], [/^\/visit/, 'DETAILS'], [/^\/emergency/, 'EMERGENCY'], [/^\/shift/, 'SHIFT'], [/^\/pass/, 'PRINTER'], [/^\/plan/, 'DETAILS']];

/** Every tip, one press away on any screen. */
@Component({
  selector: 'app-tips-drawer',
  imports: [Icon],
  template: `
    <button type="button" class="tool" aria-label="Quick tips" (click)="open()"><app-icon name="lightbulb" /><span class="tips-word">Tips</span></button>
    <dialog #box aria-labelledby="tips-title" (click)="$event.target === box && box.close()">
      <div class="row between head"><h2 id="tips-title">Quick tips</h2><button type="button" class="btn sm" (click)="box.close()"><app-icon name="x" [size]="15" />Close</button></div>
      <div class="chips" role="group" aria-label="Topic">@for (t of topics; track t[0]) { <button type="button" class="chip" [class.on]="topic() === t[0]" [attr.aria-pressed]="topic() === t[0]" (click)="topic.set(t[0])">{{ t[1] }}</button> }</div>
      <ul>@for (t of tips(); track t.id) { <li><span class="ico"><app-icon [name]="t.icon" /></span><span><b>{{ t.title }}</b><br />{{ t.text }}</span></li> }</ul>
    </dialog>
  `,
  styles: `
    dialog { border: 0; margin: 0 0 0 auto; height: 100dvh; max-height: none; width: min(440px, 100vw); max-width: none; padding: 22px; background: var(--surface); color: var(--text); box-shadow: -20px 0 60px #0006; }
    dialog[open] { display: flex; flex-direction: column; gap: 16px; } dialog::backdrop { background: #0b0e1280; }
    h2 { font-size: 22px; }
    ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 12px; } li { display: flex; gap: 12px; border: 1px solid var(--line); border-radius: 11px; padding: 14px; line-height: 1.45; font-weight: 400; }
    .ico { flex: none; width: 36px; height: 36px; border-radius: 9px; display: grid; place-items: center; background: var(--primary-soft); color: var(--primary); }
    @media (prefers-reduced-motion: no-preference) { dialog[open] { animation: slide 0.18s ease-out; } @keyframes slide { from { transform: translateX(40px); opacity: 0; } } }
  `,
})
export class TipsDrawer {
  private readonly store = inject(Store);
  private readonly router = inject(Router);
  private readonly box = viewChild.required<ElementRef<HTMLDialogElement>>('box');
  protected readonly topics = TIP_TOPICS;
  protected readonly topic = signal<TipPlace>('VEHICLE');
  protected readonly tips = computed<Tip[]>(() => this.store.site.tips.filter((t) => t.at.includes(this.topic())));

  constructor() {
    this.router.events.subscribe((e) => e instanceof NavigationEnd && this.box().nativeElement.close());
  }
  protected open() {
    this.topic.set(FOR_PAGE.find(([page]) => page.test(this.router.url))?.[1] ?? 'VEHICLE');
    this.box().nativeElement.showModal();
  }
}

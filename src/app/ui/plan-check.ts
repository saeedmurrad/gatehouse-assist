import { Component, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { dayLabel, listed, span, ukDay } from '../../core/text';
import { Store } from '../store';
import { FORMAT } from './format';
import { Icon } from './icon';

/** What the daily plan says about a job reference. It advises and never blocks a booking. */
@Component({
  selector: 'app-plan-check',
  imports: [RouterLink, Icon, FORMAT],
  template: `
    @let c = check();
    @if (!c) {
      @if (loadsToday()) { <p class="hint"><app-icon name="clipboard-list" [size]="16" />Type the job number to check it against today's plan of {{ loadsToday() }} loads.</p> }
    } @else {
      <div class="plancheck" [class]="tone()" role="status">
        <app-icon [name]="tone() === 'ok' ? 'circle-check' : 'circle-alert'" [size]="22" />
        <div class="lines">
          @switch (c.state) {
            @case ('ON_PLAN') { <p><b>On today's plan.</b> {{ summary() }}</p> }
            @case ('OTHER_DAY') { <p><b>On the plan for {{ day(c.load!.day) }}, not today.</b> {{ summary() }} Phone Dispatch before the lorry goes in.</p> }
            @case ('NOT_ON_PLAN') { <p><b>Not on today's plan.</b> Check the number with the driver. If it is right, phone Dispatch before the lorry goes in.</p> }
            @case ('NO_PLAN') { <p><b>No plan has been uploaded for today</b>, so this reference cannot be checked. <a routerLink="/plan">Open the daily plan</a></p> }
          }
          @if (offer(); as d) { <p><button type="button" class="use" (click)="fill.emit(d)">Use {{ d }} as the depot</button></p> }
          @if (c.early) { <p><b>Early.</b> The plan says {{ c.load!.collect }}, which is {{ wait() }} away. Do not send the lorry away. Phone Dispatch first.</p> }
          @if (c.otherHaulier) { <p><b>Different haulier.</b> The plan gives this reference to {{ c.load!.haulier }}. Check it with the driver.</p> }
          @if (c.usedBy; as v) { <p><b>Already used.</b>&ngsp;<a [routerLink]="['/visit', v.id]">{{ v.registration }}</a> was signed in with this reference at {{ v.arrivedAt | ukTime }}.</p> }
        </div>
      </div>
    }
  `,
  styles: `
    .hint { display: flex; gap: 8px; align-items: center; color: var(--muted); font-size: 14px; }
    .plancheck { display: flex; gap: 12px; padding: 12px 14px; border-radius: 9px; border: 1px solid var(--line); background: var(--sunken); }
    .plancheck .icon { flex: none; margin-top: 1px; }
    .lines { display: grid; gap: 6px; }
    .plancheck.ok { color: var(--ok); border-color: var(--ok-line); background: var(--ok-soft); }
    .plancheck.wait { color: var(--amber); border-color: var(--amber-line); background: var(--amber-soft); }
    .plancheck.stop { color: var(--red); border-color: var(--red-line); background: var(--red-soft); }
    a { color: inherit; font-weight: 600; }
    .use { font: inherit; font-weight: 600; color: inherit; background: var(--surface); border: 1px solid currentColor; border-radius: 8px; padding: 6px 12px; min-height: 36px; cursor: pointer; text-align: left; }
  `,
})
export class PlanCheck {
  readonly reference = input.required<string>();
  readonly company = input('');
  /** The visit being looked at, so its own booking is not reported as a second use. */
  readonly ignoreVisit = input('');

  /** The entry's Depot field. When it is empty and the plan names the depots, the officer is offered them. */
  readonly depot = input<string | null>(null);
  readonly fill = output<string>();

  private readonly store = inject(Store);
  protected readonly day = dayLabel;
  protected readonly offer = computed(() => {
    const c = this.check();
    return this.depot() === '' && c?.state === 'ON_PLAN' ? c.load!.drops.map((d) => d.to).join(', ') : '';
  });
  protected readonly check = computed(() => this.store.records().planCheck(this.reference(), this.company(), this.ignoreVisit()));
  protected readonly loadsToday = computed(() => this.store.records().planSummary(ukDay(this.store.clock())).loads);
  protected readonly tone = computed(() => {
    const c = this.check()!;
    if (c.state === 'NOT_ON_PLAN') return 'stop';
    if (c.state === 'NO_PLAN') return '';
    return c.state === 'ON_PLAN' && !c.early && !c.otherHaulier && !c.usedBy ? 'ok' : 'wait';
  });
  protected readonly wait = computed(() => span(this.check()?.load?.dueIn ?? 0));
  protected readonly summary = computed(() => {
    const l = this.check()!.load!;
    const drops = l.drops.length > 1 ? `${l.drops.length} drops: ${listed(l.drops.map((d) => d.to))}` : `to ${l.drops[0].to}`;
    return `${l.haulier}, ${l.collect ? `collect ${l.collect}` : 'no time given'}, ${l.pallets} pallets, ${drops}.`;
  });
}

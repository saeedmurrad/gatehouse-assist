import { Component, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Gatehouse } from '../../core/gatehouse';
import { driverWords, jobsInOrder, stageOf, Stop } from '../../core/jobs';
import { ukTime } from '../../core/text';
import { Activity, VisitView } from '../../core/types';
import { Store } from '../store';
import { Icon } from './icon';

/** A vehicle with two jobs: which one it is on, what to tell the driver, and the one button that moves it on. */
@Component({
  selector: 'app-two-jobs',
  imports: [RouterLink, Icon],
  template: `
    @let s = stage();
    <section class="panel stack" aria-labelledby="two-jobs">
      <div><h2 id="two-jobs">{{ title() }}</h2><p class="muted">One lorry, {{ jobs().length }} jobs. It unloads first and is sent on only when it is empty.</p></div>
      <ol>
        @for (a of jobs(); track a.id; let i = $index) {
          <li [class.done]="a.doneAt" [class.now]="a.id === s.now?.id" [attr.aria-current]="a.id === s.now?.id ? 'step' : null">
            <span class="dot">@if (a.doneAt) { <app-icon name="check" [size]="18" /> } @else { {{ i + 1 }} }</span>
            <div><b>{{ a.purpose === 'COLLECTING' ? 'Collect' : 'Deliver' }} {{ store.load(a.goods) }}</b><span class="where">{{ a.reportingPoint || 'No bay yet' }}</span><small>{{ state(a) }}</small></div>
          </li>
        }
        <li [class.now]="s.stage === 'FINISHED'"><span class="dot"><app-icon name="ticket" [size]="18" /></span><div><b>Leave</b><span class="where">{{ passes() }} gate {{ passes() === 1 ? 'pass' : 'passes' }}</span><small>Take back at the gate</small></div></li>
      </ol>
      @if (words(); as w) { <div class="tell"><app-icon name="megaphone" [size]="22" /><div><small>Tell the driver</small><p>“{{ w }}”</p></div></div> }
      @if (hold(); as h) { <p class="note wait"><b>{{ h }}</b> Keep the lorry where it is until there is a bay for it.</p> }
      <div class="row">
        @if (s.stage === 'WORKING' && s.next) {
          @if (s.next.status === 'BOOKED' && !busy()) { <button type="button" class="btn primary lg" (click)="onward(s.now!, s.next)"><app-icon name="check" />It is empty, send it to {{ s.next.reportingPoint }}</button> }
          @else { <button type="button" class="btn primary lg" (click)="finish(s.now!)"><app-icon name="check" />It is empty</button> }
        }
        @if (s.stage === 'SEND' && !busy()) { <button type="button" class="btn primary lg" (click)="send(s.now!)"><app-icon name="route" />Send it to {{ s.now!.reportingPoint }}</button> }
        @if (busy()) { <a class="btn lg" routerLink="/yard" [queryParams]="{ visit: visit().id }"><app-icon name="warehouse" [size]="18" />Choose another bay</a> }
        @else if (hold()) { <button type="button" [class]="s.stage === 'HOLD' ? 'btn primary lg' : 'btn lg'" (click)="complete.emit(s.stage === 'HOLD' ? s.now! : s.next!)"><app-icon name="pencil" [size]="18" />Get its bay and details</button> }
        @if (s.stage === 'FINISHED' || (s.stage === 'WORKING' && !s.next)) { <a class="btn out lg" routerLink="/book-out" [queryParams]="{ visit: visit().id }"><app-icon name="log-out" />Sign out both jobs</a> }
        @if (lastDone(); as d) { <button type="button" class="btn quiet" (click)="reopen(d)"><app-icon name="undo-2" [size]="16" />Not empty after all</button> }
      </div>
    </section>
  `,
  styles: `
    .panel { border-top: 6px solid var(--primary); }
    ol { list-style: none; margin: 0; padding: 0; display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; }
    li { position: relative; display: grid; gap: 10px; padding-right: 16px; } li::before { content: ''; position: absolute; top: 19px; left: 40px; right: 0; height: 4px; background: var(--line); } li:last-child::before { display: none; } li.done::before { background: var(--primary); }
    .dot { position: relative; width: 42px; height: 42px; border-radius: 50%; display: grid; place-items: center; font: 700 18px/1 var(--display); background: var(--surface); border: 3px solid var(--line-strong); color: var(--muted); }
    .done .dot { background: var(--primary); border-color: var(--primary); color: var(--on-primary); } .now .dot { background: var(--plate); border-color: #111; color: #111; }
    li div { display: grid; line-height: 1.35; } .where { font: 700 21px/1.25 var(--display); } li small { color: var(--muted); font-size: 13.5px; } .now small { color: var(--text); font-weight: 600; }
    .tell { display: flex; gap: 14px; background: var(--primary-soft); border-radius: 16px; padding: 16px 18px; } .tell app-icon { color: var(--primary); } .tell small { font-weight: 600; color: var(--muted); } .tell p { font-size: 18px; font-weight: 550; line-height: 1.4; }
    @media (max-width: 640px) { ol { grid-auto-flow: row; grid-auto-columns: auto; } li { grid-template-columns: 42px 1fr; gap: 14px; padding: 0 0 18px; } li:last-child { padding: 0; } li::before { top: 40px; bottom: 0; left: 19px; right: auto; width: 4px; height: auto; } .btn { flex: 1 1 100%; } }
  `,
})
export class TwoJobs {
  readonly visit = input.required<VisitView>();
  readonly failed = output<string>();
  /** Asks the page to open this job for its missing details. */
  readonly complete = output<Activity>();
  protected readonly store = inject(Store);
  protected readonly jobs = computed(() => jobsInOrder(this.visit()));
  protected readonly stage = computed(() => stageOf(this.visit()));
  /** One for each job, even while a later one still has details to come. */
  protected readonly passes = computed(() => this.jobs().length);
  protected readonly lastDone = computed(() => this.jobs().filter((a) => a.doneAt).at(-1));
  /** Who has the bay it goes to next, if somebody does. */
  protected readonly busy = computed(() => {
    const { stage, now, next } = this.stage();
    const to = stage === 'WORKING' ? next : stage === 'SEND' ? now : undefined;
    return to ? this.store.records().bayTaken(to.reportingPoint, this.visit().id)[0]?.visit.registration : undefined;
  });
  protected readonly hold = computed(() => {
    const { stage, now, next } = this.stage();
    const to = stage === 'WORKING' ? next : stage === 'SEND' || stage === 'HOLD' ? now : undefined;
    if (!to) return '';
    if (this.busy()) return `${to.reportingPoint} is in use by ${this.busy()}.`;
    return to.status === 'AWAITING' ? `The ${to.purpose === 'COLLECTING' ? 'collection' : 'delivery'} has ${to.reportingPoint ? 'details missing' : 'no bay yet'}.` : '';
  });
  protected readonly title = computed(() => {
    const { stage, now, next } = this.stage();
    const at = now?.reportingPoint;
    if (stage === 'GO_IN') return at ? `First stop: ${at}` : 'First stop: no bay yet';
    if (stage === 'WORKING') return now!.purpose === 'DELIVERING' ? `Unloading at ${at}` : `Collecting at ${at}`;
    if (stage === 'FINISHED') return 'Both jobs done';
    return this.lastDone() ? 'Empty, ready for its collection' : `${next ? 'Unload first' : 'Next job'}: ${at || 'no bay yet'}`;
  });
  protected readonly words = computed(() => {
    const { stage, now, next } = this.stage();
    const stop = (a: Activity): Stop => ({ purpose: a.purpose, load: this.store.goods(a.goods), place: a.reportingPoint });
    if (!now || stage === 'HOLD' || !now.reportingPoint || (stage === 'SEND' && this.busy())) return '';
    return driverWords(stop(now), next && stop(next));
  });
  protected state(a: Activity): string {
    const { stage, now } = this.stage();
    if (a.doneAt) return `${a.purpose === 'DELIVERING' ? 'Empty' : 'Loaded'} at ${ukTime(a.doneAt)}`;
    if (a.id !== now?.id) return now?.purpose === 'DELIVERING' ? 'Only once it is empty' : 'After that';
    return { GO_IN: 'First', WORKING: `There now, sent ${ukTime(a.sentAt)}`, SEND: 'Ready to be sent', HOLD: 'Waiting for a bay', FINISHED: '' }[stage];
  }
  protected onward(now: Activity, next: Activity) {
    this.act((c) => c.sendToJob(next.id, c.finishJob(now.id, this.visit().rowVersion).rowVersion), `Sent on to ${next.reportingPoint}`);
  }
  protected finish = (a: Activity) => this.act((c) => c.finishJob(a.id, this.visit().rowVersion), 'Marked as empty');
  protected send = (a: Activity) => this.act((c) => c.sendToJob(a.id, this.visit().rowVersion), `Sent to ${a.reportingPoint}`);
  protected reopen = (a: Activity) => this.act((c) => c.reopenJob(a.id, this.visit().rowVersion), 'Put back to unloading');
  private act(work: (c: Gatehouse) => VisitView, done: string) {
    const r = this.store.run(work);
    if (r.ok) this.store.say(done);
    else this.failed.emit(r.error);
  }
}

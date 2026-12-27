import { Component, DestroyRef, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Activity, VisitView } from '../../core/types';
import { Store } from '../store';
import { FORMAT } from './format';
import { Icon } from './icon';

/** Guides the officer through timed radio calls. It never calls anyone and never decides a route. */
@Component({
  selector: 'app-call-tracker',
  imports: [FormsModule, Icon, FORMAT],
  template: `
    <section class="tracker stack">
      <div class="row between">
        <h3 class="row" style="gap: 8px"><app-icon name="radio" />Radio the {{ policy.team }}</h3>
        <ol class="dots" [attr.aria-label]="calls().length + ' of ' + policy.attempts + ' radio calls made'">
          @for (n of attempts; track n) { <li [class]="calls()[n]?.outcome ?? ''">{{ n + 1 }}</li> }
        </ol>
      </div>
      @if (script(); as s) { <p class="say"><span class="who">Say on the radio</span><br />“{{ s }}”</p> }
      @if (error()) { <p class="note stop" role="alert">{{ error() }}</p> }

      @if (ringing(); as call) {
        @if (!answering()) {
          <div class="row">
            <span class="timer" [class.over]="left() === 0"><app-icon name="clock" [size]="16" />{{ left() ? 'Wait ' + left() + ' s for an answer' : 'Wait is over' }}</span>
            <button type="button" class="btn primary" (click)="answering.set(true)">They answered</button>
            <button type="button" class="btn" [disabled]="left() > 0" (click)="noAnswer(call.id)">No answer</button>
          </div>
        } @else {
          <div class="fields">
            <label class="field"><span>Where did they say to send the driver?</span><input [attr.list]="'places' + activity().id" [ngModel]="where()" (ngModelChange)="where.set($event)" autocomplete="off" />
              <datalist [id]="'places' + activity().id">@for (p of store.site.places; track p.name) { <option [value]="p.name"></option> }</datalist></label>
            <label class="field"><span>What they said</span><input [ngModel]="said()" (ngModelChange)="said.set($event)" autocomplete="off" /></label>
          </div>
          <div class="row"><button type="button" class="btn primary" (click)="answered(call.id)">Save answer</button><button type="button" class="btn" (click)="answering.set(false)">Back</button></div>
        }
      } @else {
        @if (ready() && fallback) {
          <div class="note wait stack tight">
            <p><b>No answer after {{ policy.attempts }} radio calls.</b> You may now choose to send the driver to {{ fallback }} and tell the {{ policy.team }} where the vehicle is. This is your decision, and it is recorded as yours.</p>
            <div class="row"><button type="button" class="btn primary" (click)="useFallback()">Send to {{ fallback }}</button><button type="button" class="btn" (click)="call()">Radio again</button></div>
          </div>
        } @else {
          <div class="row"><button type="button" class="btn primary" (click)="call()"><app-icon name="radio" />I have made radio call {{ calls().length + 1 }}</button>
            <span class="muted small">Press this as you call them. Wait {{ policy.waitSeconds }} seconds after each one.</span></div>
        }
      }
      @if (calls().length) {
        <ul class="log">@for (c of calls(); track c.id; let i = $index) {
          <li><span class="when">{{ c.at | ukTime }}</span><span>Call {{ i + 1 }}: {{ c.outcome === 'ANSWERED' ? 'answered, ' + c.response : c.outcome === 'NO_ANSWER' ? 'no answer' : 'waiting' }}</span></li>
        }</ul>
      }
    </section>
  `,
  styles: `
    .tracker { border: 1px solid var(--line); border-radius: 10px; padding: 16px; background: var(--sunken); }
    .dots { display: flex; gap: 6px; list-style: none; margin: 0; padding: 0; }
    .dots li { width: 26px; height: 26px; border-radius: 50%; display: grid; place-items: center; font-size: 13px; font-weight: 700; border: 2px solid var(--line-strong); color: var(--muted); }
    .dots li.NO_ANSWER { background: var(--amber-soft); border-color: var(--amber-line); color: var(--amber); }
    .dots li.ANSWERED { background: var(--ok-soft); border-color: var(--ok-line); color: var(--ok); }
    .dots li.RINGING { border-color: var(--primary); color: var(--primary); }
    .timer { display: inline-flex; gap: 8px; align-items: center; font-weight: 600; font-variant-numeric: tabular-nums; min-width: 190px; }
    .timer.over { color: var(--amber); }
    .say { background: var(--surface); }
  `,
})
export class CallTracker {
  readonly visit = input.required<VisitView>();
  readonly activity = input.required<Activity>();
  protected readonly store = inject(Store);
  protected readonly policy = this.store.site.calls;
  protected readonly attempts = Array.from({ length: this.policy.attempts }, (_, i) => i);
  protected readonly answering = signal(false);
  protected readonly where = signal('');
  protected readonly said = signal('');
  protected readonly error = signal('');
  private readonly now = signal(Date.now());

  protected readonly calls = computed(() => this.store.records().calls(this.activity().id).slice(-this.policy.attempts));
  protected readonly ringing = computed(() => this.calls().find((c) => c.outcome === 'RINGING'));
  protected readonly ready = computed(() => this.store.records().fallbackReady(this.activity().id));
  protected readonly script = computed(() => this.activity().snapshot.evaluation.say.find((x) => x.by === 'RADIO')?.text);
  protected readonly left = computed(() => {
    const call = this.ringing();
    return call ? Math.max(0, Math.ceil(this.policy.waitSeconds - (this.now() - Date.parse(call.at)) / 1000)) : 0;
  });
  protected get fallback() {
    return this.policy.fallback[this.activity().goods];
  }

  constructor() {
    const tick = setInterval(() => this.now.set(Date.now()), 500);
    inject(DestroyRef).onDestroy(() => clearInterval(tick));
  }
  private run(work: Parameters<Store['run']>[0], done: string) {
    const r = this.store.run(work);
    this.error.set(r.ok ? '' : r.error);
    if (r.ok && done) this.store.say(done);
    return r.ok;
  }
  protected call() {
    this.now.set(Date.now());
    this.run((c) => c.startCall(this.activity().id), '');
  }
  protected noAnswer(id: string) {
    this.run((c) => c.endCall(id, 'NO_ANSWER'), 'No answer recorded');
  }
  protected answered(id: string) {
    if (!this.where().trim()) return this.error.set('Enter where they said to send the driver.');
    const a = this.activity();
    const ok = this.run((c) => {
      c.endCall(id, 'ANSWERED', this.said() || `Send to ${this.where()}`);
      return c.updateActivity(a.id, this.visit().rowVersion, { ...a, reportingPoint: this.where(), adviceFrom: this.policy.team, adviceNote: this.said() });
    }, 'Answer saved');
    if (ok) this.answering.set(false);
  }
  protected useFallback() {
    this.run((c) => c.useFallback(this.activity().id, this.visit().rowVersion), 'Fallback recorded');
  }
}

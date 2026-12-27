import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { CheckoutLine } from '../../core/gatehouse';
import { listed, ukDay } from '../../core/text';
import { VisitView } from '../../core/types';
import { Store } from '../store';
import { DecisionBox } from '../ui/decision';
import { FORMAT } from '../ui/format';
import { Icon } from '../ui/icon';
import { PlateSearch } from '../ui/plate-search';
import { Tips } from '../ui/tips';
import { VehicleDrawing } from '../ui/vehicle';

interface Choice {
  pass: CheckoutLine['pass'];
  outcome: CheckoutLine['outcome'] | '';
  stamp: CheckoutLine['stamp'];
  reason: string;
}
const blank: Choice = { pass: null, outcome: 'COMPLETED', stamp: null, reason: '' };

@Component({
  imports: [FormsModule, RouterLink, DecisionBox, Icon, PlateSearch, Tips, VehicleDrawing, FORMAT],
  template: `
    <div class="stack">
      @if (gone(); as g) {
        <section class="gone" role="status">
          <svg viewBox="0 0 640 150" aria-hidden="true"><path class="lane" d="M0 128H640" /><g class="away"><g transform="translate(300 122)"><g appVehicle [type]="g.visit.vehicle" [company]="g.visit.company" /></g></g></svg>
          <h1>{{ g.visit.registration }} has left</h1>
          <p>{{ g.visit.activities.length > 1 ? 'Both jobs signed out' : 'Signed out' }} at {{ g.visit.departedAt | ukTime }}, after {{ store.records().elapsed(g.visit) }}. {{ g.free ? g.free + ' is free again.' : '' }}</p>
          <p class="lockline"><app-icon name="lock" [size]="16" />Its record is now locked. <a [routerLink]="['/visit', g.visit.id]">See the record</a></p>
          <div class="row"><button type="button" class="btn out lg" (click)="again()">Sign out another</button><a class="btn lg" routerLink="/">Back to Home</a></div>
        </section>
      } @else {
      <header class="pagehead"><div><h1>Sign out a vehicle</h1><p>{{ chosen() ? 'Take the passes back, answer for each job, then confirm it has left.' : 'Pick the vehicle that is leaving, or type its plate, haulier or bay.' }}</p></div></header>
      @if (emergency()) { <p class="note stop"><b>An emergency is open.</b> {{ store.site.notices.emergencyExit }} <a routerLink="/emergency">Let vehicles out from the emergency page</a>.</p> }
      @if (error()) { <p class="note stop" role="alert">{{ error() }}</p> }
      @if (chosen(); as v) {
        <div class="panel stack">
          <div class="row between"><div class="row"><span class="plate lg">{{ v.registration }}</span><span class="strong">{{ v.company }}</span><span class="muted">in at {{ v.arrivedAt | ukTime }}{{ overnight(v) ? ' on ' + (v.arrivedAt | ukDate) : '' }}, {{ store.records().elapsed(v) }} ago</span></div>
            <button type="button" class="btn sm" (click)="pick('')">Choose another vehicle</button></div>
          @if (v.status === 'AT_GATE') {
            <p class="note wait"><b>Entry was never confirmed for this vehicle.</b>&ngsp;<a [routerLink]="['/visit', v.id]">Open the visit</a> to confirm entry or cancel it.</p>
          } @else {
            <label class="check"><input type="checkbox" [ngModel]="checked()" (ngModelChange)="checked.set($event)" /><span>I have checked this registration against the vehicle</span></label>
            <div class="row small side"><a [routerLink]="['/visit', v.id]" [queryParams]="{ edit: 1 }">The plate is different</a>
              @if (v.vehicle === 'ARTIC') { @if (trailer() === null) { <span class="muted">Trailer {{ v.trailer || 'not recorded' }}</span><button type="button" class="linky" (click)="trailer.set('')">Leaving with a different trailer</button> }
                @else { <label class="field"><span>Trailer it is leaving with</span><input [ngModel]="trailer()" (ngModelChange)="trailer.set($event)" autocomplete="off" placeholder="Number, or None" /></label><button type="button" class="linky" (click)="trailer.set(null)">Same trailer after all</button> } }</div>
            @if (passes().length) {
              <section class="passes" aria-labelledby="passes">
                <div class="row between"><h2 id="passes"><app-icon name="ticket" [size]="26" />Take back {{ passes().length }} gate {{ passes().length === 1 ? 'pass' : 'passes' }}@if (passes().length > 1) {: {{ kinds() }}}</h2>
                  <span [class]="back() === passes().length ? 'badge ok' : 'badge wait'">{{ back() }} of {{ passes().length }} back</span></div>
                @if (passes().length > 1) { <p>This driver has a separate pass for each job. Ask for {{ passes().length === 2 ? 'both' : 'all of them' }} before you open the gate.</p> }
                <div class="cards">
                  @for (a of passes(); track a.id; let i = $index) {
                    @let c = choice(a.id);
                    <fieldset [class]="'slip ' + (c.pass ?? '')"><legend>{{ passes().length > 1 ? 'Pass ' + (i + 1) + ', ' : '' }}{{ a.purpose === 'COLLECTING' ? 'collection' : 'delivery' }}</legend>
                      <p class="muted">{{ store.goods(a.goods) }}, {{ a.reportingPoint }}<br />Reference {{ a.reference }}</p>
                      <div class="choices">
                        <label><input type="radio" [name]="'p' + a.id" [attr.name]="'p' + a.id" value="RETURNED" [ngModel]="c.pass" (ngModelChange)="set(a.id, { pass: $event })" /><app-icon name="check" [size]="16" />Got it</label>
                        <label><input type="radio" [name]="'p' + a.id" [attr.name]="'p' + a.id" value="MISSING" [ngModel]="c.pass" (ngModelChange)="set(a.id, { pass: $event })" />Missing</label>
                      </div></fieldset>
                  }
                </div>
                @for (a of passes(); track a.id) {
                  @if (choice(a.id).pass === 'MISSING') { <app-decision [activity]="a.id" about="PASS" [label]="'Missing ' + (a.purpose === 'COLLECTING' ? 'collection' : 'delivery') + ' pass'" [say]="(a.purpose === 'COLLECTING' ? 'Collection' : 'Delivery') + ' pass. ' + store.site.notices.passMissing" /> }
                }
              </section>
            }
            <div class="divided">
              @for (a of openEntries(); track a.id) {
                @let c = choice(a.id);
                <section class="stack">
                  <div><h3 class="load"><app-icon [name]="store.goodsIcon(a.goods)" [size]="18" />{{ a.purpose | words }} {{ store.load(a.goods) }}</h3><p class="muted">Reference {{ a.reference || 'not confirmed' }}, {{ a.reportingPoint || 'no reporting point' }}</p></div>
                  @if (!c.outcome) { <p class="note wait"><b>Not shown as {{ a.purpose === 'COLLECTING' ? 'collected' : 'unloaded' }}.</b> {{ v.registration }} was never sent {{ a.reportingPoint ? 'to ' + a.reportingPoint : 'to a bay' }} for this. Ask the driver.</p> }
                  @if (a.status === 'AWAITING') { <p class="note wait">This job was never confirmed{{ passes().includes(a) ? '' : ', so it has no gate pass' }}. <a [routerLink]="['/visit', v.id]">Complete its details</a>, or choose No below.</p> }
                  <fieldset><legend>Was it done?</legend><div class="choices">
                    <label><input type="radio" [name]="'o' + a.id" [attr.name]="'o' + a.id" value="COMPLETED" [ngModel]="c.outcome" (ngModelChange)="set(a.id, { outcome: $event })" />Yes, completed</label>
                    <label><input type="radio" [name]="'o' + a.id" [attr.name]="'o' + a.id" value="NOT_COMPLETED" [ngModel]="c.outcome" (ngModelChange)="set(a.id, { outcome: $event })" />No, leaving without it</label>
                  </div></fieldset>
                  @if (c.outcome === 'NOT_COMPLETED') {
                    <label class="field"><span>Why was it not completed?</span><input [ngModel]="c.reason" (ngModelChange)="set(a.id, { reason: $event })" autocomplete="off" /></label>
                  } @else if (c.outcome) {
                    <fieldset><legend>{{ a.purpose === 'COLLECTING' ? 'Have you seen the collection stamp?' : 'Have you seen the delivery paperwork?' }}</legend><div class="choices">
                      <label><input type="radio" [name]="'s' + a.id" [attr.name]="'s' + a.id" value="SEEN" [ngModel]="c.stamp" (ngModelChange)="set(a.id, { stamp: $event })" />Yes, seen</label>
                      <label><input type="radio" [name]="'s' + a.id" [attr.name]="'s' + a.id" value="MISSING" [ngModel]="c.stamp" (ngModelChange)="set(a.id, { stamp: $event })" />No, missing</label>
                    </div></fieldset>
                    @if (a.purpose === 'DELIVERING') { <p class="muted small">{{ store.site.notices.deliveryPaperwork }}</p> }
                    @if (c.stamp === 'MISSING') { <app-decision [activity]="a.id" about="STAMP" label="Missing paperwork" [say]="a.purpose === 'COLLECTING' && a.depot === store.site.notices.exemptDepot ? store.site.notices.exemption : store.site.notices.stampMissing" /> }
                  }
                </section>
              }
            </div>
            <div class="stack tight">
              @if (todo().length) { <ul class="muted" style="margin: 0; padding-left: 20px">@for (t of todo(); track t) { <li>{{ t }}</li> }</ul> }
              <div><button type="button" class="btn out lg" [disabled]="todo().length > 0" (click)="leave(v)"><app-icon name="check" />Confirm vehicle has left</button></div>
            </div>
          }
        </div>
      } @else {
        <app-plate-search way="OUT" label="Registration" hint="Plate or bay" [wide]="true" [max]="99" [(text)]="query" (chosen)="pick($event.id)" />
        @if (atGate()) { <p class="muted">{{ atGate() }} more at the gate, not entered yet. If one is turned away, open it from <a routerLink="/">Home</a> and cancel the visit. If it has already left, it is in the <a routerLink="/traffic">Register</a>.</p> }
        <app-tips at="SIGN_OUT" />
      }
      }
    </div>
  `,
  styles: `
    app-plate-search { max-width: 1100px; } app-tips { max-width: 1100px; }
    .side { gap: 6px 14px; padding-left: 34px; } .linky { border: 0; background: none; padding: 0; font: inherit; color: var(--primary); text-decoration: underline; cursor: pointer; min-height: 28px; }
    .passes { display: grid; gap: 14px; padding: 20px; border-radius: 18px; background: var(--out-soft); } .passes h2 { display: flex; align-items: center; gap: 11px; font-size: 23px; } .passes h2 app-icon { color: var(--out); }
    .cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr)); gap: 14px; }
    .slip { position: relative; background: var(--surface); border: 2px dashed var(--line-strong); border-radius: 14px; padding: 14px 18px 16px; display: grid; gap: 10px; } .slip legend { float: left; width: 100%; margin: 0; font: 700 18px/1.2 var(--display); } .slip legend::first-letter { text-transform: uppercase; }
    .slip.RETURNED { border: 2px solid var(--ok); background: var(--ok-soft); } .slip.MISSING { border: 2px solid var(--amber-line); }
    .gone { display: grid; justify-items: center; gap: 12px; text-align: center; padding: 24px 0 40px; } .gone svg { width: min(640px, 100%); } .gone h1 { font-size: 40px; } .gone p { font-size: 17px; } .gone .row { margin-top: 10px; justify-content: center; }
    .lane { stroke: var(--line-strong); stroke-width: 3; stroke-dasharray: 22 16; } .lockline { display: flex; flex-wrap: wrap; justify-content: center; gap: 7px; align-items: center; color: var(--muted); }
    @media (prefers-reduced-motion: no-preference) { .away { animation: away 2.4s 0.25s cubic-bezier(0.5, 0, 0.75, 0.4) forwards; } @keyframes away { to { transform: translateX(-560px); } } }
  `,
})
export class BookOut {
  /** From the address, when opened from a visit. */
  readonly visit = input<string>();
  /** Text to search for, when typed on Home. */
  readonly find = input<string>();
  protected readonly store = inject(Store);
  private readonly router = inject(Router);
  protected readonly query = signal('');
  protected readonly chosenId = signal('');
  protected readonly checked = signal(false);
  /** Null while it leaves with the trailer it came with. */
  protected readonly trailer = signal<string | null>(null);
  protected readonly error = signal('');
  private readonly choices = signal<Record<string, Choice>>({});

  protected readonly emergency = computed(() => !!this.store.records().activeIncident());
  protected readonly atGate = computed(() => this.store.records().openVisits().filter((v) => v.status === 'AT_GATE').length);
  /** The vehicle that has just been signed out, and the bay it leaves behind. */
  protected readonly gone = signal<{ visit: VisitView; free: string } | null>(null);
  protected readonly chosen = computed(() => (this.chosenId() ? this.store.records().openVisits().find((v) => v.id === this.chosenId()) : undefined));
  protected readonly openEntries = computed(() => this.chosen()?.activities.filter((a) => a.status === 'AWAITING' || a.status === 'BOOKED') ?? []);
  protected readonly passes = computed(() => (this.chosen() ? this.store.records().passesDue(this.chosen()!) : []));
  protected readonly back = computed(() => this.passes().filter((a) => this.choice(a.id).pass === 'RETURNED').length);
  /** "delivery and collection", or "2 deliveries and a collection" in words that stay short. */
  protected readonly kinds = computed(() => listed(this.passes().map((a) => (a.purpose === 'COLLECTING' ? 'collection' : 'delivery'))));
  protected readonly todo = computed(() => {
    const core = this.store.records();
    const out = this.checked() ? [] : ['Check the registration against the vehicle.'];
    // Passes come first and on their own line, because they are taken at the window before anything else is asked.
    const waiting = this.passes().filter((a) => !this.choice(a.id).pass);
    if (waiting.length) out.push(`Take back the gate ${waiting.length === 1 ? 'pass' : 'passes'}, or say what is missing: ${listed(waiting.map((a) => (a.purpose === 'COLLECTING' ? 'collection' : 'delivery')))}.`);
    for (const a of this.openEntries()) {
      const what = `${a.purpose === 'COLLECTING' ? 'Collection' : 'Delivery'}: `;
      const problem = this.choice(a.id).outcome ? core.blocker({ ...this.line(a.id), pass: this.choice(a.id).pass ?? 'RETURNED' }) : 'Say whether it was done.';
      if (problem) out.push(what + problem);
    }
    if (this.trailer() === '') out.push('Enter the trailer it is leaving with.');
    return out;
  });

  constructor() {
    effect(() => {
      const [id, find] = [this.visit(), this.find()];
      untracked(() => {
        if (id) this.pick(id);
        if (find) this.query.set(find);
      });
    });
  }
  /** A job the vehicle was never sent to is not assumed to be done, so the officer has to say. */
  private readonly unsent = computed(() => new Set(this.openEntries().filter((a) => !a.sentAt && !a.doneAt).map((a) => a.id)));
  protected choice = (id: string): Choice => this.choices()[id] ?? (this.unsent().has(id) ? { ...blank, outcome: '' } : blank);
  protected overnight = (v: VisitView) => ukDay(v.arrivedAt) !== ukDay(this.store.clock());
  protected set(id: string, change: Partial<Choice>) {
    this.choices.update((all) => ({ ...all, [id]: { ...this.choice(id), ...change } }));
  }
  protected pick(id: string) {
    this.chosenId.set(id);
    this.checked.set(false);
    this.trailer.set(null);
    this.gone.set(null);
    this.choices.set({});
    this.error.set('');
    if (id) scrollTo(0, 0);
  }
  protected again() {
    this.query.set('');
    this.pick('');
    this.router.navigate(['/book-out']);
  }
  protected leave(v: VisitView) {
    const place = this.store.core.bayBoard().find((b) => b.uses.some((u) => u.visit.id === v.id));
    const r = this.store.run((core) => core.checkout(v.id, v.rowVersion, this.checked(), this.openEntries().map((a) => this.line(a.id)), this.trailer() ?? ''));
    if (!r.ok) {
      this.error.set(r.error);
      return scrollTo(0, 0);
    }
    this.pick('');
    this.gone.set({ visit: r.value, free: place?.place.single && place.uses.length === 1 ? place.place.name : '' });
    scrollTo(0, 0);
  }
  private line(id: string): CheckoutLine {
    const c = this.choice(id);
    return { activityId: id, outcome: c.outcome || 'COMPLETED', stamp: c.outcome === 'COMPLETED' ? c.stamp : null, pass: c.pass, reason: c.reason };
  }
}

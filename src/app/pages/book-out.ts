import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { CheckoutLine } from '../../core/gatehouse';
import { Activity, VisitView } from '../../core/types';
import { Store } from '../store';
import { FORMAT } from '../ui/format';
import { Icon } from '../ui/icon';
import { PlateSearch } from '../ui/plate-search';
import { Tips } from '../ui/tips';
import { VehicleDrawing } from '../ui/vehicle';

interface Choice {
  selected: boolean;
  outcome: CheckoutLine['outcome'];
  stamp: CheckoutLine['stamp'];
  reason: string;
  by: string;
  said: string;
}
const blank: Choice = { selected: false, outcome: 'COMPLETED', stamp: null, reason: '', by: '', said: '' };

@Component({
  imports: [FormsModule, RouterLink, Icon, PlateSearch, Tips, VehicleDrawing, FORMAT],
  template: `
    <div class="stack">
      @if (gone(); as g) {
        <section class="gone" role="status">
          <svg viewBox="0 0 640 150" aria-hidden="true"><path class="lane" d="M0 128H640" /><g class="away"><g transform="translate(300 122)"><g appVehicle [type]="g.visit.vehicle" [company]="g.visit.company" /></g></g></svg>
          <h1>{{ g.visit.registration }} has left</h1>
          <p>Signed out at {{ g.visit.departedAt | ukTime }}, after {{ store.records().elapsed(g.visit) }}. {{ g.free ? g.free + ' is free again.' : '' }}</p>
          <p class="lockline"><app-icon name="lock" [size]="16" />Its record is now locked. <a [routerLink]="['/visit', g.visit.id]">See the record</a></p>
          <div class="row"><button type="button" class="btn out lg" (click)="again()">Sign out another</button><a class="btn lg" routerLink="/">Back to Home</a></div>
        </section>
      } @else {
      <header class="pagehead"><div><h1>Sign out a vehicle</h1><p>{{ chosen() ? 'Deal with each entry, then confirm the vehicle has left.' : 'Pick the vehicle that is leaving, or type its plate, haulier or bay.' }}</p></div></header>
      @if (emergency()) { <p class="note stop"><b>An emergency is open.</b> {{ store.site.notices.emergencyExit }} <a routerLink="/emergency">Let vehicles out from the emergency page</a>.</p> }
      @if (error()) { <p class="note stop" role="alert">{{ error() }}</p> }
      @if (chosen(); as v) {
        <div class="panel stack">
          <div class="row between"><div class="row"><span class="plate lg">{{ v.registration }}</span><span class="strong">{{ v.company }}</span><span class="muted">in at {{ v.arrivedAt | ukTime }}, {{ store.records().elapsed(v) }} ago</span></div>
            <button type="button" class="btn sm" (click)="pick('')">Choose another vehicle</button></div>
          @if (v.status === 'AT_GATE') {
            <p class="note wait"><b>Entry was never confirmed for this vehicle.</b>&ngsp;<a [routerLink]="['/visit', v.id]">Open the visit</a> to confirm entry or cancel it.</p>
          } @else {
            <label class="check"><input type="checkbox" [ngModel]="checked()" (ngModelChange)="checked.set($event)" /><span>I have checked this registration against the vehicle</span></label>
            <div class="divided">
              @for (a of openEntries(); track a.id) {
                @let c = choice(a.id);
                <section class="stack">
                  <label class="check"><input type="checkbox" [ngModel]="c.selected" (ngModelChange)="set(a.id, { selected: $event })" />
                    <span><span class="strong load"><app-icon [name]="store.goodsIcon(a.goods)" [size]="16" />{{ a.purpose | words }} {{ store.goods(a.goods).toLowerCase() }}</span><br /><span class="muted">Reference {{ a.reference || 'not confirmed' }}, {{ a.reportingPoint || 'no reporting point' }}</span></span></label>
                  @if (c.selected) {
                    <fieldset><legend>Was it done?</legend><div class="choices">
                      <label><input type="radio" [name]="'o' + a.id" [attr.name]="'o' + a.id" value="COMPLETED" [ngModel]="c.outcome" (ngModelChange)="set(a.id, { outcome: $event })" />Yes, completed</label>
                      <label><input type="radio" [name]="'o' + a.id" [attr.name]="'o' + a.id" value="NOT_COMPLETED" [ngModel]="c.outcome" (ngModelChange)="set(a.id, { outcome: $event })" />No, leaving without it</label>
                    </div></fieldset>
                    @if (c.outcome === 'NOT_COMPLETED') {
                      <label class="field"><span>Why was it not completed?</span><input [ngModel]="c.reason" (ngModelChange)="set(a.id, { reason: $event })" autocomplete="off" /></label>
                    } @else {
                      <fieldset><legend>{{ a.purpose === 'COLLECTING' ? 'Have you seen the collection stamp?' : 'Have you seen the delivery paperwork?' }}</legend><div class="choices">
                        <label><input type="radio" [name]="'s' + a.id" [attr.name]="'s' + a.id" value="SEEN" [ngModel]="c.stamp" (ngModelChange)="set(a.id, { stamp: $event })" />Yes, seen</label>
                        <label><input type="radio" [name]="'s' + a.id" [attr.name]="'s' + a.id" value="MISSING" [ngModel]="c.stamp" (ngModelChange)="set(a.id, { stamp: $event })" />No, missing</label>
                      </div></fieldset>
                      @if (a.purpose === 'DELIVERING') { <p class="muted small">{{ store.site.notices.deliveryPaperwork }}</p> }
                      @if (c.stamp === 'MISSING') {
                        <div class="note stack">
                          <p class="strong">{{ a.purpose === 'COLLECTING' && a.depot === store.site.notices.exemptDepot ? store.site.notices.exemption : store.site.notices.stampMissing }}</p>
                          @for (d of store.records().decisions(a.id); track d.id) { <p><span [class]="d.decision === 'AUTHORISED' ? 'badge ok' : 'badge wait'">{{ d.decision === 'AUTHORISED' ? 'May leave' : 'Wait' }}</span> {{ d.authorisedBy }} at {{ d.at | ukTime }}: {{ d.reason }}</p> }
                          <div class="fields">
                            <label class="field"><span>Who decided</span><input [ngModel]="c.by" (ngModelChange)="set(a.id, { by: $event })" autocomplete="off" /></label>
                            <label class="field"><span>What they said</span><input [ngModel]="c.said" (ngModelChange)="set(a.id, { said: $event })" autocomplete="off" /></label>
                          </div>
                          <div class="row"><button type="button" class="btn" (click)="decide(a, 'AUTHORISED')">Record: may leave</button><button type="button" class="btn" (click)="decide(a, 'WAIT')">Record: must wait</button></div>
                        </div>
                      }
                    }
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
  protected readonly error = signal('');
  private readonly choices = signal<Record<string, Choice>>({});

  protected readonly emergency = computed(() => !!this.store.records().activeIncident());
  protected readonly atGate = computed(() => this.store.records().openVisits().filter((v) => v.status === 'AT_GATE').length);
  /** The vehicle that has just been signed out, and the bay it leaves behind. */
  protected readonly gone = signal<{ visit: VisitView; free: string } | null>(null);
  protected readonly chosen = computed(() => (this.chosenId() ? this.store.records().openVisits().find((v) => v.id === this.chosenId()) : undefined));
  protected readonly openEntries = computed(() => this.chosen()?.activities.filter((a) => a.status === 'AWAITING' || a.status === 'BOOKED') ?? []);
  protected readonly todo = computed(() => {
    const core = this.store.records();
    const out = this.checked() ? [] : ['Check the registration against the vehicle.'];
    for (const a of this.openEntries()) {
      const c = this.choice(a.id);
      const what = `${a.purpose === 'COLLECTING' ? 'Collection' : 'Delivery'}: `;
      const problem = c.selected ? core.blocker(this.line(a.id)) : 'tick it to deal with it.';
      if (problem) out.push(what + problem);
    }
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
  protected choice = (id: string): Choice => this.choices()[id] ?? blank;
  protected set(id: string, change: Partial<Choice>) {
    this.choices.update((all) => ({ ...all, [id]: { ...(all[id] ?? blank), ...change } }));
  }
  protected pick(id: string) {
    this.chosenId.set(id);
    this.checked.set(false);
    this.gone.set(null);
    // With only one entry there is nothing to pick, so it is ready to answer.
    const entries = this.openEntries();
    this.choices.set(entries.length === 1 ? { [entries[0].id]: { ...blank, selected: true } } : {});
    this.error.set('');
    if (id) scrollTo(0, 0);
  }
  protected decide(a: Activity, decision: 'AUTHORISED' | 'WAIT') {
    const c = this.choice(a.id);
    const r = this.store.run((core) => core.recordDecision(a.id, decision, c.by, c.said));
    this.error.set(r.ok ? '' : r.error);
    if (r.ok) {
      this.set(a.id, { by: '', said: '' });
      this.store.say('Decision recorded');
    } else scrollTo(0, 0);
  }
  protected again() {
    this.query.set('');
    this.pick('');
    this.router.navigate(['/book-out']);
  }
  protected leave(v: VisitView) {
    const place = this.store.core.bayBoard().find((b) => b.uses.some((u) => u.visit.id === v.id));
    const r = this.store.run((core) => core.checkout(v.id, v.rowVersion, this.checked(), this.openEntries().map((a) => this.line(a.id))));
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
    return { activityId: id, outcome: c.outcome, stamp: c.outcome === 'COMPLETED' ? c.stamp : null, reason: c.reason };
  }
}

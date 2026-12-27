import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { CheckoutLine } from '../../core/gatehouse';
import { Activity, VisitView } from '../../core/types';
import { Store } from '../store';
import { FORMAT } from '../ui/format';
import { Icon } from '../ui/icon';
import { Tips } from '../ui/tips';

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
  imports: [FormsModule, RouterLink, Icon, Tips, FORMAT],
  template: `
    <div class="stack">
      <header class="pagehead"><div><h1>Sign out a vehicle</h1><p>{{ chosen() ? 'Deal with each entry, then confirm the vehicle has left.' : 'Choose the vehicle that is leaving.' }}</p></div></header>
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
              <div><button type="button" class="btn primary lg" [disabled]="todo().length > 0" (click)="leave(v)"><app-icon name="check" />Confirm vehicle has left</button></div>
            </div>
          }
        </div>
      } @else {
        <div class="searchbox"><app-icon name="search" /><input type="search" aria-label="Registration" placeholder="Search by registration" [ngModel]="query()" (ngModelChange)="query.set($event)" autocomplete="off" /></div>
        <div class="picks">
          @for (v of results(); track v.id) {
            <button type="button" class="pick" (click)="pick(v.id)" [attr.aria-label]="'Choose ' + v.registration">
              <span class="row between"><span class="plate">{{ v.registration }}</span><span [class]="v.status | tone">{{ v.status | words }}</span></span>
              <span class="strong">{{ v.company }}</span>
              @for (a of v.activities; track a.id) { <span class="load muted"><app-icon [name]="store.goodsIcon(a.goods)" [size]="16" />{{ a.purpose | words }} {{ store.goods(a.goods).toLowerCase() }}</span> }
              <span class="muted small num">In at {{ v.arrivedAt | ukTime }}, here {{ store.records().elapsed(v) }}</span>
            </button>
          }
        </div>
        @if (!results().length) { <p class="panel empty">No open visit matches. Check the spelling, or look in <a routerLink="/traffic">Traffic</a> in case it has already left.</p> }
        <app-tips at="SIGN_OUT" />
      }
    </div>
  `,
  styles: `
    .picks { display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: 14px; }
    .pick { display: grid; gap: 6px; text-align: left; font: inherit; color: inherit; background: var(--surface); border: 1px solid var(--line); border-radius: 12px; padding: 16px; cursor: pointer; box-shadow: var(--shadow); }
    .pick:hover { border-color: var(--primary); box-shadow: 0 0 0 1px var(--primary); }
  `,
})
export class BookOut {
  /** From the address, when opened from a visit. */
  readonly visit = input<string>();
  /** Text to search for, when typed on the dashboard. */
  readonly find = input<string>();
  protected readonly store = inject(Store);
  private readonly router = inject(Router);
  protected readonly query = signal('');
  protected readonly chosenId = signal('');
  protected readonly checked = signal(false);
  protected readonly error = signal('');
  private readonly choices = signal<Record<string, Choice>>({});

  protected readonly emergency = computed(() => !!this.store.records().activeIncident());
  protected readonly results = computed(() => (this.query().trim() ? this.store.records().findOpen(this.query()) : this.store.records().openVisits()));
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
    this.choices.set({});
    this.error.set('');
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
  protected leave(v: VisitView) {
    const r = this.store.run((core) => core.checkout(v.id, v.rowVersion, this.checked(), this.openEntries().map((a) => this.line(a.id))));
    if (!r.ok) {
      this.error.set(r.error);
      return scrollTo(0, 0);
    }
    this.store.say(`${v.registration} signed out`);
    this.router.navigate(['/visit', v.id]);
  }
  private line(id: string): CheckoutLine {
    const c = this.choice(id);
    return { activityId: id, outcome: c.outcome, stamp: c.outcome === 'COMPLETED' ? c.stamp : null, reason: c.reason };
  }
}

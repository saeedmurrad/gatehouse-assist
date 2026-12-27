import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { CheckoutLine } from '../../core/gatehouse';
import { Activity, VisitView } from '../../core/types';
import { Store } from '../store';
import { FORMAT } from '../ui/format';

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
  imports: [FormsModule, RouterLink, FORMAT],
  template: `
    <div class="stack">
      <h1>Book out</h1>
      <p class="note">{{ store.site.notices.emergencyExit }}</p>
      @if (error()) { <p class="note stop" role="alert">{{ error() }}</p> }
      @if (chosen(); as v) {
        <div class="panel stack">
          <div class="row between"><div class="row"><span class="plate lg">{{ v.registration }}</span><span class="strong">{{ v.company }}</span><span class="muted">in at {{ v.arrivedAt | ukTime }}, {{ store.records().elapsed(v) }} ago</span></div>
            <button type="button" class="btn" (click)="pick('')">Choose another vehicle</button></div>
          @if (v.status === 'AT_GATE') {
            <p class="note wait"><b>Entry was never confirmed for this vehicle.</b> <a [routerLink]="['/visit', v.id]">Open the visit</a> to confirm entry or cancel it.</p>
          } @else {
            <label class="check"><input type="checkbox" [ngModel]="checked()" (ngModelChange)="checked.set($event)" /><span>I have checked this registration against the vehicle</span></label>
            <div class="divided">
              @for (a of openEntries(); track a.id) {
                @let c = choice(a.id);
                <section class="stack">
                  <label class="check"><input type="checkbox" [ngModel]="c.selected" (ngModelChange)="set(a.id, { selected: $event })" />
                    <span><span class="strong">{{ a.purpose | words }} {{ store.goods(a.goods).toLowerCase() }}</span><br /><span class="muted">Reference {{ a.reference || 'not confirmed' }}, {{ a.reportingPoint || 'no reporting point' }}</span></span></label>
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
              <div><button type="button" class="btn primary" [disabled]="todo().length > 0" (click)="leave(v)">Confirm vehicle has left</button></div>
            </div>
          }
        </div>
      } @else {
        <div class="panel stack">
          <label class="field" style="max-width: 420px"><span>Registration</span><input class="reg" type="search" [ngModel]="query()" (ngModelChange)="query.set($event)" autocomplete="off" /><small>Part of it is enough.</small></label>
          <table class="cards">
            <thead><tr><th>Registration</th><th>Company</th><th>Entries</th><th>In</th><th>Status</th><th></th></tr></thead>
            <tbody>
              @for (v of results(); track v.id) {
                <tr><td data-label="Registration"><span class="plate">{{ v.registration }}</span></td><td data-label="Company">{{ v.company }}</td>
                  <td data-label="Entries"><div>@for (a of v.activities; track a.id) { <div>{{ a.purpose | words }} {{ store.goods(a.goods).toLowerCase() }}</div> }</div></td>
                  <td data-label="In" class="num">{{ v.arrivedAt | ukDate }}, {{ v.arrivedAt | ukTime }}</td><td data-label="Status"><span [class]="v.status | tone">{{ v.status | words }}</span></td>
                  <td data-label=""><button type="button" class="btn" (click)="pick(v.id)" [attr.aria-label]="'Choose ' + v.registration">Choose</button></td></tr>
              }
            </tbody>
          </table>
          @if (!results().length) { <p class="empty">No open visit matches. Check the spelling, or look in <a routerLink="/traffic">Traffic</a> in case it has already left.</p> }
        </div>
      }
    </div>
  `,
})
export class BookOut {
  /** From the address, when opened from a visit. */
  readonly visit = input<string>();
  protected readonly store = inject(Store);
  private readonly router = inject(Router);
  protected readonly query = signal('');
  protected readonly chosenId = signal('');
  protected readonly checked = signal(false);
  protected readonly error = signal('');
  private readonly choices = signal<Record<string, Choice>>({});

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
      const id = this.visit();
      if (id) untracked(() => this.pick(id));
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
    this.store.say(`${v.registration} booked out`);
    this.router.navigate(['/visit', v.id]);
  }
  private line(id: string): CheckoutLine {
    const c = this.choice(id);
    return { activityId: id, outcome: c.outcome, stamp: c.outcome === 'COMPLETED' ? c.stamp : null, reason: c.reason };
  }
}

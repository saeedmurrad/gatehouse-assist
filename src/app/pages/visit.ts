import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { jobsInOrder, stageOf } from '../../core/jobs';
import { emptyDraft, Gatehouse, VehicleDetails } from '../../core/gatehouse';
import { Activity, Draft, VehicleType } from '../../core/types';
import { Store } from '../store';
import { EntryEditor } from '../ui/entry-editor';
import { CallTracker } from '../ui/call-tracker';
import { FORMAT } from '../ui/format';
import { Icon } from '../ui/icon';
import { Instructions } from '../ui/instructions';
import { PlanCheck } from '../ui/plan-check';
import { TwoJobs } from '../ui/two-jobs';
import { YardMap } from '../ui/yard-map';

@Component({
  imports: [FormsModule, RouterLink, EntryEditor, CallTracker, Icon, Instructions, PlanCheck, TwoJobs, YardMap, FORMAT],
  template: `
    @if (visit(); as v) {
      <div class="stack">
        <header class="pagehead">
          <div class="row"><h1 class="plate lg">{{ v.registration }}</h1><div><p class="strong" style="font-size: 18px; margin: 0; color: var(--text)">{{ v.company }}</p><p style="margin: 0">{{ v.vehicle | words }}{{ v.trailer && v.vehicle === 'ARTIC' ? ', trailer ' + v.trailer : '' }}</p></div></div>
          <div class="row no-print">
            @if (isOpen() && panel() !== 'vehicle') { <button type="button" class="btn lg" (click)="editVehicle()"><app-icon name="pencil" />Edit</button> }
            @if (v.status === 'AT_GATE') {
              <button type="button" class="btn primary lg" [disabled]="!canEnter() || blocked() || needsAuthority()" (click)="act(enter, 'Entry confirmed')"><app-icon name="check" />Confirm vehicle entered</button>
              <button type="button" class="btn danger lg" (click)="panel.set('cancel')">Cancel visit</button>
            }
            @if (v.status === 'ON_SITE') { <a class="btn out lg" routerLink="/book-out" [queryParams]="{ visit: v.id }"><app-icon name="log-out" />Sign out</a> }
          </div>
        </header>
        @if (!isOpen()) { <p class="note locked"><app-icon name="lock" /><span><b>This record is locked.</b> {{ v.status === 'CANCELLED' ? 'The visit was cancelled' : 'The vehicle has been signed out' }}, so it can no longer be edited.</span></p> }
        @if (error()) { <p class="note stop" role="alert">{{ error() }}</p> }
        @if (v.status === 'AT_GATE' && sharing(); as reg) { <p class="note wait"><b>{{ reg }} is still in that bay.</b> Hold this one at the gate until it leaves, or <a routerLink="/yard" [queryParams]="{ visit: v.id }">choose another bay</a>.</p> }
        @if (panel() === 'vehicle') {
          <form class="panel stack editing" aria-labelledby="edit-title" (ngSubmit)="saveVehicle()">
            <div><h2 id="edit-title">Edit {{ v.registration }}</h2><p class="muted">You can change this until the vehicle is signed out. The old details stay in the audit.</p></div>
            <div class="fields">
              <label class="field"><span>Registration</span><input class="reg small" name="registration" autocomplete="off" [ngModel]="details().registration" (ngModelChange)="change({ registration: $event })" /></label>
              <label class="field"><span>Company</span><input name="company" list="edit-companies" autocomplete="off" [ngModel]="details().company" (ngModelChange)="change({ company: $event })" /></label><datalist id="edit-companies">@for (c of store.site.companies; track c.name) { <option [value]="c.name"></option> }</datalist>
              <label class="field"><span>Vehicle</span><select name="type" [ngModel]="details().vehicle" (ngModelChange)="changeType($event)">@for (t of types; track t) { <option [value]="t">{{ t | words }}</option> }</select></label>
              @if (details().vehicle === 'ARTIC') { <label class="field"><span>Trailer number</span><input name="trailer" autocomplete="off" [ngModel]="details().trailer" (ngModelChange)="change({ trailer: $event })" /></label> }
            </div>
            <div class="field"><label for="why">Why is it changing?</label><input id="why" name="why" autocomplete="off" [ngModel]="reason()" (ngModelChange)="reason.set($event)" />
              <div class="chips">@for (w of whys; track w) { <button type="button" class="chip" [class.on]="reason() === w" (click)="reason.set(w)">{{ w }}</button> }</div></div>
            <div class="row"><button class="btn primary">Save changes</button><button type="button" class="btn" (click)="close()">Cancel</button><span class="muted small">To change the load, reference or bay, use Edit on the entry below.</span></div>
          </form>
        }
        @if (v.status === 'AT_GATE' && needsAuthority()) {
          <form class="note stop stack tight" (ngSubmit)="authorise()">
            <p><b>Keep {{ v.registration }} at the gate. It is not authorised to enter.</b> Only {{ restriction()!.authorisers }} can authorise it. Phone them, then record who said yes.</p>
            <div class="row" style="align-items: flex-end">
              <label class="field" style="flex: 1 1 260px; max-width: 420px"><span>Who authorised it?</span><input name="authorised" autocomplete="off" [ngModel]="authorisedBy()" (ngModelChange)="authorisedBy.set($event)" /></label>
              <button class="btn dark">Record authorisation</button>
            </div>
            <p class="small">If nobody authorises it, cancel the visit. The arrival stays on record.</p>
          </form>
        }
        @if (v.status === 'AT_GATE' && blocked()) { <p class="note stop"><b>Entry is stopped.</b> An emergency is open, so no vehicle may go in.</p> }
        @else if (v.status === 'AT_GATE' && !canEnter()) { <p class="note wait"><b>Keep the vehicle at the gate.</b> Its first job still needs confirming.</p> }

        @if (isOpen() && v.activities.length > 1) { <app-two-jobs [visit]="v" (failed)="error.set($event)" (complete)="edit($event)" /> }
        @if (about().length) { <section class="panel"><div class="phead"><h2>Instructions about this vehicle</h2></div><app-instructions [items]="about()" /></section> }
        <div class="split even">
          <div class="panel stack">
            <ol class="journey">
              <li class="done"><b>Arrived</b><span>{{ v.arrivedAt | ukDate }}, {{ v.arrivedAt | ukTime }}</span></li>
              <li [class.done]="!!v.enteredAt"><b>Entered</b><span>{{ v.enteredAt ? (v.enteredAt | ukTime) : 'Not yet' }}</span></li>
              <li [class.done]="!!v.departedAt" [class.off]="v.status === 'CANCELLED'"><b>{{ v.status === 'CANCELLED' ? 'Cancelled' : 'Left' }}</b><span>{{ v.departedAt ? (v.departedAt | ukTime) : v.status === 'CANCELLED' ? 'Did not enter' : 'Not yet' }}</span></li>
            </ol>
            <dl class="facts">
              <div><dt>Status</dt><dd><span [class]="v.status | tone">{{ v.status | words }}</span></dd></div>
              <div><dt>Time here</dt><dd>{{ store.records().elapsed(v) || 'None' }}</dd></div>
              <div><dt>Signed in by</dt><dd>{{ v.createdBy }}</dd></div>
              @if (v.trailerOut && v.trailerOut !== v.trailer) { <div><dt>Left with trailer</dt><dd>{{ v.trailerOut }}</dd></div> }
              @if (v.authorisedBy) { <div><dt>Entry authorised by</dt><dd>{{ v.authorisedBy }}</dd></div> }
            </dl>
          </div>
          @if (isOpen()) { <div class="mapwrap fit"><app-yard-map [visits]="openVisits()" [focus]="v.id" [still]="true" [plain]="true" /></div> }
        </div>

        @for (a of entries(); track a.id) {
          <section class="panel stack job" [id]="a.id">
            <div class="row between">
              <h2 class="load"><app-icon [name]="store.goodsIcon(a.goods)" />{{ a.purpose | words }} {{ store.load(a.goods) }}</h2>
              <span [class]="a.status | tone">{{ a.status | words }}</span>
            </div>
            @if (editing() !== a.id) {
              <dl class="facts">
                <div><dt>Reference</dt><dd>{{ a.reference || 'Not confirmed' }}</dd></div>
                <div><dt>Depot</dt><dd>{{ a.depot || 'Not confirmed' }}</dd></div>
                <div><dt>Send to</dt><dd>{{ a.reportingPoint || 'Not confirmed' }}</dd></div>
                @if (a.adviceFrom) { <div><dt>Advice from</dt><dd>{{ a.adviceFrom }}{{ a.adviceNote ? ': ' + a.adviceNote : '' }}</dd></div> }
                @if (a.overrideReason) { <div><dt>Reason for change</dt><dd>{{ a.overrideReason }}</dd></div> }
                @if (a.passBack) { <div><dt>Gate pass</dt><dd>{{ a.passBack === 'RETURNED' ? 'Handed back' : 'Missing' }}</dd></div> }
                @if (a.outcomeReason) { <div><dt>Closing note</dt><dd>{{ a.outcomeReason }}</dd></div> }
                <div><dt>Rule used</dt><dd>{{ a.ruleId ? a.snapshot.evaluation.title : 'Manual check' }}</dd></div>
              </dl>
              @if (isOpen() && a.purpose === 'COLLECTING' && a.goods === 'STANDARD' && a.reference) { <app-plan-check [reference]="a.reference" [company]="v.company" [ignoreVisit]="v.id" /> }
              @if (needsCall(a)) { <app-call-tracker [visit]="v" [activity]="a" /> }
              @if (a.status === 'AWAITING') { <div class="note wait"><b>Still needed</b><ul>@for (m of a.missing; track m) { <li>{{ m }}</li> }</ul></div> }
              <div class="row">
                @if (a.status === 'AWAITING') { <button type="button" [class]="needsCall(a) ? 'btn' : 'btn primary'" (click)="edit(a)"><app-icon name="pencil" [size]="16" />Complete details</button> }
                @if (a.status === 'BOOKED') {
                  <a class="btn" [routerLink]="['/pass', a.id]"><app-icon name="printer" [size]="16" />Gate pass</a>
                  <button type="button" class="btn" (click)="edit(a)"><app-icon name="pencil" [size]="16" />Edit entry</button>
                }
                @if (isOpen() && (a.status === 'AWAITING' || a.status === 'BOOKED') && !needsCall(a)) { <a class="btn" routerLink="/yard" [queryParams]="{ visit: v.id }"><app-icon name="warehouse" [size]="16" />{{ a.reportingPoint ? 'Move bay' : 'Give a bay' }}</a> }
                @for (p of store.records().passes(a.id); track p.id) { <span class="muted small">{{ p.result === 'PRINTED' ? 'Pass printed' : 'Manual form used' }} at {{ p.at | ukTime }}</span> }
              </div>
            } @else {
              <app-entry-editor [company]="v.company" [vehicle]="v.vehicle" [sharedTrailer]="a.sequence > 1 ? v.trailer : null" [showLoad]="true" [visitId]="v.id" [(draft)]="draft" />
              @if (a.status === 'BOOKED') { <label class="field"><span>Reason for the correction</span><input [ngModel]="reason()" (ngModelChange)="reason.set($event)" autocomplete="off" /></label> }
              <div class="row"><button type="button" class="btn primary" (click)="saveEdit(a)">Save details</button><button type="button" class="btn" (click)="close()">Cancel</button></div>
            }
          </section>
        }

        @if (editing() === 'new') {
          <section class="stack" id="new-job"><div><h2>Another job for {{ v.registration }}</h2><p class="muted">Same visit, its own entry and its own gate pass. A delivery always goes before a collection.</p></div>
            <app-entry-editor [company]="v.company" [vehicle]="v.vehicle" [sharedTrailer]="v.trailer" [showLoad]="true" [visitId]="v.id" [(draft)]="draft" />
            <div class="row"><button type="button" class="btn primary" (click)="saveNew()">Add this job</button><button type="button" class="btn" (click)="close()">Cancel</button></div>
          </section>
        }
        @if (panel() === 'cancel') {
          <section class="panel stack">
            <h2>Cancel this visit</h2>
            @if (passes()) { <p class="note"><b>Take back {{ passes() === 1 ? 'the gate pass' : 'all ' + passes() + ' gate passes' }} first</b>, if the driver has been given {{ passes() === 1 ? 'it' : 'them' }}.</p> }
            <label class="field"><span>Reason</span><input [ngModel]="reason()" (ngModelChange)="reason.set($event)" autocomplete="off" /></label>
            <div class="row"><button type="button" class="btn danger" (click)="cancel()">Cancel visit</button><button type="button" class="btn" (click)="close()">Keep visit</button></div>
          </section>
        }
        @if (isOpen() && !editing() && !panel()) {
          <div class="row"><button type="button" class="btn" (click)="startNew()"><app-icon name="plus" [size]="16" />{{ v.activities.length > 1 ? 'Add another job' : v.activities[0].purpose === 'DELIVERING' ? 'It is collecting too' : 'It is delivering too' }}</button></div>
        }

        <section class="panel"><div class="phead"><h2>What happened</h2></div>
          <ul class="log">@for (e of history(); track e.id) { <li><span class="when">{{ e.at | ukTime }}</span><span>{{ e.summary }}<br /><span class="muted small">{{ e.actor }}, {{ e.at | ukDate }}</span></span></li> }</ul>
        </section>
      </div>
    } @else { <div class="stack"><h1>Visit not found</h1><p>It may have been cleared when the dummy data was restored. <a routerLink="/">Go to Home</a>.</p></div> }
  `,
  styles: `
    .job, #new-job { scroll-margin-top: 90px; }
    .locked { display: flex; gap: 12px; align-items: center; } .editing { border-color: var(--primary); } input.reg.small { min-height: 44px; font-size: 21px; }
    .journey { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(3, 1fr); }
    .journey li { border-top: 4px solid var(--line-strong); padding-top: 10px; display: grid; position: relative; }
    .journey li::before { content: ''; position: absolute; top: -9px; left: 0; width: 14px; height: 14px; border-radius: 50%; background: var(--surface); border: 3px solid var(--line-strong); }
    .journey li.done { border-color: var(--primary); } .journey li.done::before { border-color: var(--primary); background: var(--primary); }
    .journey li.off { border-color: var(--red-line); } .journey li.off::before { border-color: var(--red); background: var(--red); }
    .journey span { color: var(--muted); font-size: 14px; }
  `,
})
export class VisitPage {
  readonly id = input.required<string>();
  /** From the address: start with the vehicle's details open for editing. */
  readonly editNow = input<string>(undefined, { alias: 'edit' });
  /** From the address: start with a new job for this vehicle. */
  readonly addNow = input<string>(undefined, { alias: 'add' });
  protected readonly store = inject(Store);
  protected readonly visit = computed(() => this.store.records().visit(this.id()));
  /** While it is here, in the order the jobs are done. */
  protected readonly entries = computed(() => (this.isOpen() ? jobsInOrder(this.visit()!) : (this.visit()?.activities ?? [])));
  protected readonly about = computed(() => this.store.records().openInstructions().filter((i) => i.visitId === this.id()));
  protected readonly history = computed(() => this.store.records().history(this.id()));
  protected readonly isOpen = computed(() => ['AT_GATE', 'ON_SITE'].includes(this.visit()?.status ?? ''));
  protected readonly canEnter = computed(() => !!this.visit() && stageOf(this.visit()!).now?.status === 'BOOKED');
  /** The vehicle that is already in the bay this one has been given. */
  protected readonly sharing = computed(() => {
    const now = this.visit() && stageOf(this.visit()!).now;
    return now ? this.store.records().bayTaken(now.reportingPoint, this.id()).find((u) => u.state === 'IN_USE')?.visit.registration : undefined;
  });
  protected readonly blocked = computed(() => !!this.store.records().activeIncident());
  protected readonly restriction = computed(() => this.store.records().restriction(this.visit()?.registration ?? ''));
  /** True while a notice says this vehicle needs authorisation and nobody is recorded as giving it. */
  protected readonly needsAuthority = computed(() => !!this.restriction() && !this.visit()?.authorisedBy);
  protected readonly authorisedBy = signal('');
  protected readonly openVisits = computed(() => this.store.records().openVisits());
  /** True while the route has to come from the team that is reached by radio. */
  protected needsCall = (a: Activity) =>
    a.status === 'AWAITING' && !a.reportingPoint && a.snapshot.evaluation.fields.reportingPoint.kind === 'ADVICE' && a.snapshot.evaluation.ask === `the ${this.store.site.calls.team}`;
  protected readonly editing = signal('');
  protected readonly panel = signal<'' | 'cancel' | 'vehicle'>('');
  protected readonly draft = signal<Draft>(emptyDraft('COLLECTING'));
  protected readonly reason = signal('');
  protected readonly details = signal<VehicleDetails>({ registration: '', company: '', vehicle: 'ARTIC', trailer: '' });
  protected readonly types: VehicleType[] = ['VAN', 'RIGID', 'ARTIC', 'OTHER'];
  protected readonly whys = ['Typed wrong', 'Read wrong', 'Driver corrected it'];
  protected readonly passes = computed(() => (this.visit() ? this.store.records().passesDue(this.visit()!).length : 0));
  protected readonly error = signal('');
  private requestId = '';

  constructor() {
    // Opened from an Edit button elsewhere.
    effect(() => {
      if (this.editNow() && untracked(this.isOpen)) untracked(() => this.editVehicle());
      if (this.addNow() && untracked(this.isOpen)) untracked(() => this.startNew());
    });
  }

  protected readonly enter = (c: Gatehouse) => c.confirmEntry(this.id(), this.visit()!.rowVersion);
  protected authorise() {
    this.act((c) => c.authoriseEntry(this.id(), this.visit()!.rowVersion, this.authorisedBy()), 'Authorisation recorded');
  }

  protected act(work: (c: Gatehouse) => unknown, done: string) {
    const r = this.store.run(work);
    this.error.set(r.ok ? '' : r.error);
    if (r.ok) {
      this.close();
      this.store.say(done);
    } else scrollTo(0, 0);
  }
  protected close() {
    this.editing.set('');
    this.panel.set('');
    this.reason.set('');
    this.error.set('');
  }
  protected edit(a: Activity) {
    this.close();
    const { purpose, goods, trailer, reference, depot, reportingPoint, adviceFrom, adviceNote, overrideReason, acks } = a;
    this.draft.set({ purpose, goods, trailer, reference, depot, reportingPoint, adviceFrom, adviceNote, overrideReason, acks });
    this.editing.set(a.id);
    setTimeout(() => document.getElementById(a.id)?.scrollIntoView({ block: 'start' }));
  }
  protected startNew() {
    this.close();
    this.requestId = crypto.randomUUID();
    // A second job is nearly always the other kind.
    this.draft.set(emptyDraft(this.visit()!.activities.at(-1)!.purpose === 'COLLECTING' ? 'DELIVERING' : 'COLLECTING', 'STANDARD'));
    this.editing.set('new');
    setTimeout(() => document.getElementById('new-job')?.scrollIntoView({ block: 'start' }));
  }
  protected saveEdit(a: Activity) {
    this.act((c) => c.updateActivity(a.id, this.visit()!.rowVersion, this.draft(), this.reason()), 'Details saved');
  }
  protected saveNew() {
    this.act((c) => c.addActivity(this.id(), this.visit()!.rowVersion, this.draft(), this.requestId), 'Job added. Give the driver a second gate pass');
  }
  protected editVehicle() {
    this.close();
    const { registration, company, vehicle, trailer } = this.visit()!;
    this.details.set({ registration, company, vehicle, trailer });
    this.panel.set('vehicle');
  }
  protected change(part: Partial<VehicleDetails>) {
    this.details.update((d) => ({ ...d, ...part }));
  }
  protected changeType(vehicle: VehicleType) {
    const own = this.visit()!;
    // Only an artic has a trailer number. The others carry the word that the register uses for them.
    this.change({ vehicle, trailer: vehicle === own.vehicle ? own.trailer : vehicle === 'ARTIC' ? '' : vehicle === 'OTHER' ? '' : vehicle });
  }
  protected saveVehicle() {
    this.act((c) => c.editVehicle(this.id(), this.visit()!.rowVersion, this.details(), this.reason()), 'Changes saved');
  }
  protected cancel() {
    this.act((c) => c.cancelVisit(this.id(), this.visit()!.rowVersion, this.reason()), 'Visit cancelled');
  }
}

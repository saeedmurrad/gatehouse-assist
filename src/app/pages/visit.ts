import { Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { emptyDraft, Gatehouse } from '../../core/gatehouse';
import { Activity, Draft } from '../../core/types';
import { Store } from '../store';
import { EntryEditor } from '../ui/entry-editor';
import { FORMAT } from '../ui/format';

@Component({
  imports: [FormsModule, RouterLink, EntryEditor, FORMAT],
  template: `
    @if (visit(); as v) {
      <div class="stack">
        <div class="row between">
          <div class="row"><h1 class="plate lg">{{ v.registration }}</h1><span [class]="v.status | tone">{{ v.status | words }}</span></div>
          <div class="row">
            @if (v.status === 'AT_GATE') {
              <button type="button" class="btn primary" [disabled]="!canEnter()" (click)="act(enter, 'Entry confirmed')">Confirm vehicle entered</button>
              <button type="button" class="btn danger" (click)="panel.set('cancel')">Cancel visit</button>
            }
            @if (v.status === 'ON_SITE') { <a class="btn primary" routerLink="/book-out" [queryParams]="{ visit: v.id }">Book out</a> }
          </div>
        </div>
        @if (error()) { <p class="note stop" role="alert">{{ error() }}</p> }
        @if (v.status === 'AT_GATE' && !canEnter()) { <p class="note wait"><b>Keep the vehicle at the gate.</b> Its first entry still needs confirming.</p> }
        <div class="panel"><dl class="facts">
          <div><dt>Company</dt><dd>{{ v.company }}</dd></div>
          <div><dt>Vehicle</dt><dd>{{ v.vehicle | words }}</dd></div>
          <div><dt>Trailer</dt><dd>{{ v.trailer || 'Not confirmed' }}</dd></div>
          <div><dt>Arrived</dt><dd>{{ v.arrivedAt | ukDate }}, {{ v.arrivedAt | ukTime }}</dd></div>
          <div><dt>Entered</dt><dd>{{ v.enteredAt ? (v.enteredAt | ukTime) : 'Not yet' }}</dd></div>
          <div><dt>Left</dt><dd>{{ v.departedAt ? (v.departedAt | ukDate) + ', ' + (v.departedAt | ukTime) : 'Not yet' }}</dd></div>
          <div><dt>Time here</dt><dd>{{ store.records().elapsed(v) || 'None' }}</dd></div>
        </dl></div>

        @for (a of v.activities; track a.id) {
          <section class="panel stack">
            <div class="row between">
              <h2>{{ a.purpose | words }} {{ store.goods(a.goods).toLowerCase() }}</h2>
              <span [class]="a.status | tone">{{ a.status | words }}</span>
            </div>
            @if (editing() !== a.id) {
              <dl class="facts">
                <div><dt>Reference</dt><dd>{{ a.reference || 'Not confirmed' }}</dd></div>
                <div><dt>Depot</dt><dd>{{ a.depot || 'Not confirmed' }}</dd></div>
                <div><dt>Send to</dt><dd>{{ a.reportingPoint || 'Not confirmed' }}</dd></div>
                @if (a.adviceFrom) { <div><dt>Advice from</dt><dd>{{ a.adviceFrom }}{{ a.adviceNote ? ': ' + a.adviceNote : '' }}</dd></div> }
                @if (a.overrideReason) { <div><dt>Reason for change</dt><dd>{{ a.overrideReason }}</dd></div> }
                @if (a.outcomeReason) { <div><dt>Closing note</dt><dd>{{ a.outcomeReason }}</dd></div> }
                <div><dt>Rule used</dt><dd>{{ a.ruleId ? a.snapshot.evaluation.title : 'Manual check' }}</dd></div>
              </dl>
              @if (a.status === 'AWAITING') { <div class="note wait"><b>Still needed</b><ul>@for (m of a.missing; track m) { <li>{{ m }}</li> }</ul></div> }
              <div class="row">
                @if (a.status === 'AWAITING') { <button type="button" class="btn primary" (click)="edit(a)">Complete details</button> }
                @if (a.status === 'BOOKED') {
                  <a class="btn" [routerLink]="['/pass', a.id]">Gate pass</a>
                  <button type="button" class="btn" (click)="edit(a)">Correct details</button>
                }
                @for (p of store.records().passes(a.id); track p.id) { <span class="muted small">{{ p.result === 'PRINTED' ? 'Pass printed' : 'Manual form used' }} at {{ p.at | ukTime }}</span> }
              </div>
            } @else {
              <app-entry-editor [company]="v.company" [vehicle]="v.vehicle" [sharedTrailer]="a.sequence > 1 ? v.trailer : null" [showLoad]="true" [(draft)]="draft" />
              @if (a.status === 'BOOKED') { <label class="field"><span>Reason for the correction</span><input [ngModel]="reason()" (ngModelChange)="reason.set($event)" autocomplete="off" /></label> }
              <div class="row"><button type="button" class="btn primary" (click)="saveEdit(a)">Save details</button><button type="button" class="btn" (click)="close()">Cancel</button></div>
            }
          </section>
        }

        @if (editing() === 'new') {
          <section class="stack"><h2>New entry</h2>
            <app-entry-editor [company]="v.company" [vehicle]="v.vehicle" [sharedTrailer]="v.trailer" [showLoad]="true" [(draft)]="draft" />
            <div class="row"><button type="button" class="btn primary" (click)="saveNew()">Add entry</button><button type="button" class="btn" (click)="close()">Cancel</button></div>
          </section>
        }
        @if (panel(); as p) {
          <section class="panel stack">
            <h2>{{ p === 'cancel' ? 'Cancel this visit' : 'Correct the registration' }}</h2>
            @if (p === 'registration') { <label class="field"><span>Correct registration</span><input class="reg" [ngModel]="newRegistration()" (ngModelChange)="newRegistration.set($event)" autocomplete="off" /></label> }
            <label class="field"><span>Reason</span><input [ngModel]="reason()" (ngModelChange)="reason.set($event)" autocomplete="off" /></label>
            <div class="row"><button type="button" [class]="p === 'cancel' ? 'btn danger' : 'btn primary'" (click)="confirmPanel(p)">{{ p === 'cancel' ? 'Cancel visit' : 'Save registration' }}</button>
              <button type="button" class="btn" (click)="close()">{{ p === 'cancel' ? 'Keep visit' : 'Cancel' }}</button></div>
          </section>
        }
        @if (isOpen() && !editing() && !panel()) {
          <div class="row"><button type="button" class="btn" (click)="startNew()">Add an entry</button><button type="button" class="btn" (click)="panel.set('registration')">Correct registration</button></div>
        }

        <section class="panel"><h2>What happened</h2>
          <ul class="log">@for (e of history(); track e.id) { <li><span class="muted num">{{ e.at | ukDate }}<br />{{ e.at | ukTime }}</span><span>{{ e.summary }}<br /><span class="muted small">{{ e.actor }}</span></span></li> }</ul>
        </section>
      </div>
    } @else { <div class="stack"><h1>Visit not found</h1><p>It may have been cleared when the dummy data was restored. <a routerLink="/">Go to the dashboard</a>.</p></div> }
  `,
})
export class VisitPage {
  readonly id = input.required<string>();
  protected readonly store = inject(Store);
  protected readonly visit = computed(() => this.store.records().visit(this.id()));
  protected readonly history = computed(() => this.store.records().history(this.id()));
  protected readonly isOpen = computed(() => ['AT_GATE', 'ON_SITE'].includes(this.visit()?.status ?? ''));
  protected readonly canEnter = computed(() => this.visit()?.activities[0]?.status === 'BOOKED');
  protected readonly editing = signal('');
  protected readonly panel = signal<'' | 'cancel' | 'registration'>('');
  protected readonly draft = signal<Draft>(emptyDraft('COLLECTING'));
  protected readonly reason = signal('');
  protected readonly newRegistration = signal('');
  protected readonly error = signal('');
  private requestId = '';

  protected readonly enter = (c: Gatehouse) => c.confirmEntry(this.id(), this.visit()!.rowVersion);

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
  }
  protected startNew() {
    this.close();
    this.requestId = crypto.randomUUID();
    this.draft.set(emptyDraft('COLLECTING', 'STANDARD'));
    this.editing.set('new');
  }
  protected saveEdit(a: Activity) {
    this.act((c) => c.updateActivity(a.id, this.visit()!.rowVersion, this.draft(), this.reason()), 'Details saved');
  }
  protected saveNew() {
    this.act((c) => c.addActivity(this.id(), this.visit()!.rowVersion, this.draft(), this.requestId), 'Entry added');
  }
  protected confirmPanel(p: 'cancel' | 'registration') {
    if (p === 'cancel') this.act((c) => c.cancelVisit(this.id(), this.visit()!.rowVersion, this.reason()), 'Visit cancelled');
    else this.act((c) => c.correctRegistration(this.id(), this.visit()!.rowVersion, this.newRegistration(), this.reason()), 'Registration corrected');
  }
}

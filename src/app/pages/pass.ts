import { Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Store } from '../store';
import { FORMAT } from '../ui/format';

@Component({
  imports: [RouterLink, FORMAT],
  template: `
    @if (data(); as d) {
      <div class="stack">
        <div class="row between no-print"><h1>Gate pass</h1><a class="btn" [routerLink]="['/visit', d.visit.id]">Back to visit</a></div>
        @if (d.activity.status === 'AWAITING') {
          <p class="note wait"><b>No pass yet.</b> This entry is still awaiting confirmation. Complete its details first.</p>
        } @else {
          <article class="pass stack">
            <div class="row between"><h2>Gate pass</h2><b>Demo only. Not a valid pass.</b></div>
            <div><span class="plate lg">{{ d.visit.registration }}</span></div>
            <p class="pass-dest"><span>Report to</span>{{ d.activity.reportingPoint }}</p>
            <dl class="facts">
              <div><dt>Company</dt><dd>{{ d.visit.company }}</dd></div>
              <div><dt>Purpose</dt><dd>{{ d.activity.purpose | words }} {{ store.goods(d.activity.goods).toLowerCase() }}</dd></div>
              <div><dt>Reference</dt><dd>{{ d.activity.reference }}</dd></div>
              <div><dt>Depot</dt><dd>{{ d.activity.depot }}</dd></div>
              <div><dt>Trailer</dt><dd>{{ d.visit.trailer }}</dd></div>
              <div><dt>Arrived</dt><dd>{{ d.visit.arrivedAt | ukDate }}, {{ d.visit.arrivedAt | ukTime }}</dd></div>
              <div><dt>Record</dt><dd>{{ d.activity.id }}</dd></div>
            </dl>
          </article>
          <div class="stack no-print">
            @if (!asked()) {
              <div class="row"><button type="button" class="btn primary" (click)="print()">Print pass</button><button type="button" class="btn" (click)="asked.set(true)">Printer is not working</button></div>
            } @else {
              <div class="panel stack"><h3>Did the pass print?</h3>
                <p>The booking is saved either way. If it did not print, try the backup printer, then use a pre-printed form with the registration, reporting point and reference.</p>
                <div class="row"><button type="button" class="btn primary" (click)="record('PRINTED')">Yes, it printed</button><button type="button" class="btn" (click)="record('MANUAL_FORM')">No, I used a manual form</button><button type="button" class="btn" (click)="print()">Try again</button></div></div>
            }
            <ul class="log">@for (p of store.records().passes(id()); track p.id) { <li><span class="num">{{ p.at | ukTime }}</span><span>{{ p.result === 'PRINTED' ? 'Pass printed' : 'Manual form used' }}</span></li> }</ul>
          </div>
        }
      </div>
    } @else { <p>That entry no longer exists. <a routerLink="/">Go to the dashboard</a>.</p> }
  `,
})
export class PassPage {
  readonly id = input.required<string>();
  protected readonly store = inject(Store);
  protected readonly asked = signal(false);
  protected readonly data = computed(() => {
    const core = this.store.records();
    const activity = core.activity(this.id());
    const visit = activity && core.visit(activity.visitId);
    return visit && { activity, visit };
  });
  protected print() {
    print();
    this.asked.set(true);
  }
  protected record(result: 'PRINTED' | 'MANUAL_FORM') {
    const r = this.store.run((c) => c.recordPass(this.id(), result));
    this.store.say(r.ok ? 'Recorded' : r.error);
    this.asked.set(false);
  }
}

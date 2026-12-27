import { Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Store } from '../store';
import { FORMAT } from '../ui/format';
import { Icon } from '../ui/icon';
import { YardMap } from '../ui/yard-map';

@Component({
  imports: [RouterLink, Icon, YardMap, FORMAT],
  template: `
    @if (data(); as d) {
      <div class="stack">
        <header class="pagehead no-print"><h1>Gate pass</h1><a class="btn" [routerLink]="['/visit', d.visit.id]">Back to visit</a></header>
        @if (d.activity.status === 'AWAITING') {
          <p class="note wait"><b>No pass yet.</b> This entry is still awaiting confirmation. Complete its details first.</p>
        } @else {
          <div class="split">
            <article class="pass">
              <header><b>Gate pass{{ d.of > 1 ? ' ' + d.activity.sequence + ' of ' + d.of : '' }}</b><span>Demo only. Not a valid pass.</span></header>
              <div class="top"><span class="plate lg">{{ d.visit.registration }}</span><div><p class="k">{{ d.of > 1 ? (d.activity.purpose === 'DELIVERING' ? 'Go here first, to unload' : 'Go here only once you are empty') : 'Report to' }}</p><p class="dest">{{ d.activity.reportingPoint }}</p></div></div>
              <app-yard-map [paper]="true" [still]="true" [route]="d.activity.reportingPoint" />
              <dl class="facts">
                <div><dt>Haulier</dt><dd>{{ d.visit.company }}</dd></div>
                <div><dt>Purpose</dt><dd>{{ d.activity.purpose | words }} {{ store.load(d.activity.goods) }}</dd></div>
                <div><dt>Reference</dt><dd>{{ d.activity.reference }}</dd></div>
                <div><dt>Depot</dt><dd>{{ d.activity.depot }}</dd></div>
                <div><dt>Trailer</dt><dd>{{ d.visit.trailer }}</dd></div>
                <div><dt>Arrived</dt><dd>{{ d.visit.arrivedAt | ukDate }}, {{ d.visit.arrivedAt | ukTime }}</dd></div>
                <div><dt>Record</dt><dd>{{ d.activity.id }}</dd></div>
              </dl>
              <footer>Follow the dotted route. Keep to walking pace on site. {{ d.of > 1 ? 'You have ' + d.of + ' passes, one for each job. Hand them all back at the gate when you leave.' : 'Hand this pass back at the gate when you leave.' }}</footer>
            </article>
            <div class="panel stack no-print">
              @if (!asked()) {
                <h2>Print this pass</h2>
                <p class="muted">The driver keeps it on the dashboard and hands it back on the way out.</p>
                <div class="row"><button type="button" class="btn primary lg" (click)="print()"><app-icon name="printer" />Print pass</button><button type="button" class="btn lg" (click)="asked.set(true)">Printer is not working</button></div>
              } @else {
                <h2>Did the pass print?</h2>
                <p class="muted">The booking is saved either way. If it did not print, try the backup printer, then use a pre-printed form with the registration, reporting point and reference.</p>
                <div class="row"><button type="button" class="btn primary" (click)="record('PRINTED')">Yes, it printed</button><button type="button" class="btn" (click)="record('MANUAL_FORM')">No, I used a manual form</button><button type="button" class="btn" (click)="print()">Try again</button></div>
              }
              <ul class="log">@for (p of store.records().passes(id()); track p.id) { <li><span class="when">{{ p.at | ukTime }}</span><span>{{ p.result === 'PRINTED' ? 'Pass printed' : 'Manual form used' }}</span></li> }</ul>
            </div>
          </div>
        }
      </div>
    } @else { <p>That entry no longer exists. <a routerLink="/">Go to Home</a>.</p> }
  `,
  styles: `
    .pass { background: #fff; color: #111; border-radius: 14px; overflow: hidden; box-shadow: 0 1px 2px #0002, 0 12px 40px #0002; display: grid; }
    .pass header { background: #111; color: #fff; display: flex; justify-content: space-between; gap: 12px; padding: 12px 22px; font-size: 14px; }
    .pass header b { font-size: 16px; }
    .top { display: flex; flex-wrap: wrap; gap: 16px 28px; align-items: center; padding: 22px; }
    .k { font-size: 13px; color: #555; font-weight: 600; }
    .dest { font-size: 30px; font-weight: 750; line-height: 1.1; letter-spacing: -0.02em; color: #111; }
    app-yard-map { border-block: 1px solid #ddd; }
    dl.facts { padding: 20px 22px; } dl.facts dt { color: #555; } dl.facts dd { color: #111; }
    .pass footer { border-top: 2px dashed #bbb; padding: 14px 22px; font-size: 14px; color: #333; }
    @media print { .pass { box-shadow: none; border: 2px solid #111; border-radius: 0; } .pass header { background: #fff; color: #111; border-bottom: 2px solid #111; } }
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
    return visit && { activity, visit, of: visit.activities.length };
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

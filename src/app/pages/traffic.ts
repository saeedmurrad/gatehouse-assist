import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TrafficFilter } from '../../core/gatehouse';
import { ukDay } from '../../core/text';
import { TrafficRow } from '../../core/types';
import { Store } from '../store';
import { FORMAT } from '../ui/format';

const PAGE = 25;
const COLUMNS: [string, (r: TrafficRow) => string][] = [
  ['Arrived', (r) => r.visit.arrivedAt],
  ['Registration', (r) => r.visit.registration],
  ['Company', (r) => r.visit.company.toUpperCase()],
  ['Doing', (r) => r.activity.purpose],
  ['Reference', (r) => r.activity.reference],
  ['Depot', (r) => r.activity.depot],
  ['Trailer', (r) => r.visit.trailer],
  ['Left', (r) => r.visit.departedAt ?? ''],
];

@Component({
  imports: [FormsModule, RouterLink, FORMAT],
  template: `
    <div class="stack">
      <div class="row between"><h1>Traffic</h1>
        @if (store.role() === 'SUPERVISOR') {
          <div class="row no-print"><button type="button" class="btn" (click)="export()">Export CSV</button><button type="button" class="btn" (click)="print()">Print</button></div>
        } @else { <span class="muted small">Exporting and printing are for supervisors.</span> }
      </div>
      <div class="panel fields no-print">
        <label class="field"><span>Registration</span><input [ngModel]="filter().registration" (ngModelChange)="set({ registration: $event })" autocomplete="off" /></label>
        <label class="field"><span>Company</span><input [ngModel]="filter().company" (ngModelChange)="set({ company: $event })" autocomplete="off" /></label>
        <label class="field"><span>Reference</span><input [ngModel]="filter().reference" (ngModelChange)="set({ reference: $event })" autocomplete="off" /></label>
        <label class="field"><span>Purpose</span><select [ngModel]="filter().purpose" (ngModelChange)="set({ purpose: $event })"><option value="">All</option><option value="COLLECTING">Collecting</option><option value="DELIVERING">Delivering</option></select></label>
        <label class="field"><span>Depot</span><select [ngModel]="filter().depot" (ngModelChange)="set({ depot: $event })"><option value="">All</option>@for (d of store.site.depots; track d) { <option>{{ d }}</option> }</select></label>
        <label class="field"><span>Status</span><select [ngModel]="filter().status" (ngModelChange)="set({ status: $event })"><option value="">All</option><option value="OPEN">Open</option><option value="CLOSED">Closed</option></select></label>
        <label class="field"><span>From</span><input type="date" [ngModel]="filter().from" (ngModelChange)="set({ from: $event })" /></label>
        <label class="field"><span>To</span><input type="date" [ngModel]="filter().to" (ngModelChange)="set({ to: $event })" /></label>
      </div>
      <section class="panel stack">
        <div class="row between"><p class="strong">{{ rows().length }} {{ rows().length === 1 ? 'entry' : 'entries' }}</p>
          @if (filtered()) { <button type="button" class="btn quiet no-print" (click)="clear()">Clear filters</button> }</div>
        <p class="print-only">Dummy data from the Gatehouse Assist demo. Not a real record.</p>
        @if (rows().length) {
          <table class="cards">
            <thead><tr>@for (c of columns; track c[0]; let i = $index) {
              <th [attr.aria-sort]="sort() === i ? (down() ? 'descending' : 'ascending') : null"><button type="button" class="sort" (click)="sortBy(i)">{{ c[0] }}{{ sort() === i ? (down() ? ' ↓' : ' ↑') : '' }}</button></th>
            }<th>Time here</th><th>Status</th></tr></thead>
            <tbody>
              @for (r of page(); track r.activity.id) {
                <tr>
                  <td data-label="Arrived" class="num nowrap"><div>{{ r.visit.arrivedAt | ukDate }}<br />{{ r.visit.arrivedAt | ukTime }}</div></td>
                  <td data-label="Registration"><a class="plate" [routerLink]="['/visit', r.visit.id]">{{ r.visit.registration }}</a></td>
                  <td data-label="Company">{{ r.visit.company }}</td>
                  <td data-label="Doing">{{ r.activity.purpose | words }} {{ store.goods(r.activity.goods).toLowerCase() }}</td>
                  <td data-label="Reference" [class.blank]="!r.activity.reference">{{ r.activity.reference }}</td>
                  <td data-label="Depot" [class.blank]="!r.activity.depot">{{ r.activity.depot }}</td>
                  <td data-label="Trailer" class="nowrap" [class.blank]="!r.visit.trailer">{{ r.visit.trailer }}</td>
                  <td data-label="Left" class="num" [class.blank]="!r.visit.departedAt">{{ r.visit.departedAt | ukTime }}</td>
                  <td data-label="Time here" class="num nowrap">{{ store.records().elapsed(r.visit) }}</td>
                  <td data-label="Status"><span [class]="r.activity.status | tone">{{ r.activity.status | words }}</span></td>
                </tr>
              }
            </tbody>
          </table>
          @if (rows().length > shown()) { <div class="no-print"><button type="button" class="btn" (click)="shown.set(shown() + 25)">Show more</button></div> }
        } @else { <p class="empty">Nothing matches these filters.</p> }
      </section>
    </div>
  `,
  styles: `
    .sort { all: unset; cursor: pointer; padding: 6px 0; }
    .sort:hover { color: var(--primary); }
    .sort:focus-visible { outline: 3px solid var(--primary); outline-offset: 2px; }
    td { font-size: 15px; }
  `,
})
export class Traffic {
  protected readonly store = inject(Store);
  protected readonly columns = COLUMNS;
  private readonly none: TrafficFilter = { registration: '', company: '', reference: '', purpose: '', depot: '', status: '', from: '', to: '' };
  protected readonly filter = signal<TrafficFilter>(this.none);
  protected readonly sort = signal(0);
  protected readonly down = signal(true);
  protected readonly shown = signal(PAGE);
  protected readonly filtered = computed(() => Object.values(this.filter()).some(Boolean));
  protected readonly rows = computed(() => {
    const key = COLUMNS[this.sort()][1];
    const sign = this.down() ? -1 : 1;
    return this.store.records().traffic(this.filter()).sort((a, b) => sign * key(a).localeCompare(key(b)));
  });
  protected readonly page = computed(() => this.rows().slice(0, this.shown()));

  protected set(change: Partial<TrafficFilter>) {
    this.filter.update((f) => ({ ...f, ...change }));
    this.shown.set(PAGE);
  }
  protected clear() {
    this.filter.set(this.none);
  }
  protected sortBy(i: number) {
    this.down.set(this.sort() === i ? !this.down() : i === 0);
    this.sort.set(i);
  }
  protected print() {
    this.shown.set(Infinity);
    setTimeout(() => print());
  }
  protected export() {
    const r = this.store.run((c) => c.trafficCsv(this.filter()));
    if (!r.ok) return this.store.say(r.error);
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob(['\ufeff', r.value], { type: 'text/csv' }));
    link.download = `demo-traffic-${ukDay(new Date().toISOString())}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  }
}

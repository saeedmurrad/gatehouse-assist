import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TrafficFilter } from '../../core/gatehouse';
import { table } from '../../core/register';
import { ukDay, ukWeekday } from '../../core/text';
import { Exporter } from '../exporter';
import { Store } from '../store';
import { FORMAT } from '../ui/format';
import { Icon } from '../ui/icon';
import { Workbook } from '../workbook';

const PAGE = 30;
type Range = 'ALL' | 'TODAY' | 'YESTERDAY' | 'WEEK';

@Component({
  imports: [FormsModule, RouterLink, Icon, FORMAT],
  template: `
    <div class="stack">
      <header class="pagehead"><div><h1>Register</h1><p>Every collection and delivery, newest first.</p></div>
        @if (store.role() === 'SUPERVISOR') {
          <div class="row no-print"><button type="button" class="btn primary" (click)="excel()"><app-icon name="file-spreadsheet" [size]="16" />Download Excel</button>
            @if (exporter.canShare) { <button type="button" class="btn" (click)="excel(true)"><app-icon name="share-2" [size]="16" />Share Excel</button> }
            <button type="button" class="btn" (click)="print()"><app-icon name="printer" [size]="16" />Print</button><button type="button" class="btn quiet" (click)="export()">CSV</button></div>
        } @else { <span class="muted small">Exporting and printing are for supervisors.</span> }
      </header>
      <section class="panel flush">
        <div class="bar no-print">
          <div class="searchbox"><app-icon name="search" /><input type="search" aria-label="Search" placeholder="Plate, company or reference" [ngModel]="text()" (ngModelChange)="text.set($event); shown.set(30)" autocomplete="off" /></div>
          <div class="seg" role="group" aria-label="Status">@for (s of statuses; track s[0]) { <button type="button" [class.on]="status() === s[0]" [attr.aria-pressed]="status() === s[0]" (click)="status.set(s[0])">{{ s[1] }}</button> }</div>
          <div class="seg" role="group" aria-label="Dates">@for (r of ranges; track r[0]) { <button type="button" [class.on]="range() === r[0]" [attr.aria-pressed]="range() === r[0]" (click)="range.set(r[0])">{{ r[1] }}</button> }</div>
          <select aria-label="Purpose" [ngModel]="purpose()" (ngModelChange)="purpose.set($event)"><option value="">All purposes</option><option value="COLLECTING">Collecting</option><option value="DELIVERING">Delivering</option></select>
          <select aria-label="Depot" [ngModel]="depot()" (ngModelChange)="depot.set($event)"><option value="">All depots</option>@for (d of store.site.depots; track d) { <option>{{ d }}</option> }</select>
        </div>
        <div class="row between count"><p class="strong">{{ rows().length }} {{ rows().length === 1 ? 'entry' : 'entries' }}</p>
          @if (filtered()) { <button type="button" class="btn quiet sm no-print" (click)="clear()">Clear filters</button> }</div>
        <p class="print-only">Dummy data from the Gatehouse Assist demo. Not a real record.</p>
        @if (rows().length) {
          <div class="tablewrap"><table class="cards">
            <thead><tr><th>Time in</th><th>Vehicle</th><th>Doing</th><th>Reference</th><th class="opt">Depot</th><th>Sent to</th><th class="opt">Time out</th><th>Time here</th><th>Status</th><th class="no-print"><span class="sr">Edit</span></th></tr></thead>
            <tbody>
              @for (r of page(); track r.activity.id; let i = $index) {
                @if (!i || day(r.visit.arrivedAt) !== day(page()[i - 1].visit.arrivedAt)) { <tr class="day"><td colspan="10">{{ weekday(r.visit.arrivedAt) }}</td></tr> }
                <tr>
                  <td data-label="Time in" class="num">{{ r.visit.arrivedAt | ukTime }}</td>
                  <td data-label="Vehicle"><div><a class="plate" [routerLink]="['/visit', r.visit.id]">{{ r.visit.registration }}</a><span class="sub">{{ r.visit.company }}</span></div></td>
                  <td data-label="Doing" class="nowrap"><span class="load"><app-icon [name]="store.goodsIcon(r.activity.goods)" [size]="16" />{{ r.activity.purpose | words }} {{ store.goods(r.activity.goods).toLowerCase() }}</span></td>
                  <td data-label="Reference" class="ref" [class.blank]="!r.activity.reference">{{ r.activity.reference }}</td>
                  <td data-label="Depot" class="nowrap opt" [class.blank]="!r.activity.depot">{{ r.activity.depot }}</td>
                  <td data-label="Sent to" class="sent" [class.blank]="!r.activity.reportingPoint">{{ r.activity.reportingPoint }}</td>
                  <td data-label="Time out" class="num opt" [class.blank]="!r.visit.departedAt">{{ r.visit.departedAt | ukTime }}</td>
                  <td data-label="Time here" class="num nowrap">{{ store.records().elapsed(r.visit) }}</td>
                  <td data-label="Status"><span [class]="r.activity.status | tone">{{ r.activity.status | words }}</span></td>
                  <td data-label="Record" class="no-print">@if (r.visit.status === 'AT_GATE' || r.visit.status === 'ON_SITE') { <a class="btn sm" [routerLink]="['/visit', r.visit.id]" [queryParams]="{ edit: 1 }" [attr.aria-label]="'Edit ' + r.visit.registration">Edit</a> } @else { <span class="muted locked" title="Signed out, so it is locked"><app-icon name="lock" [size]="16" /><span class="sr">Locked</span></span> }</td>
                </tr>
              }
            </tbody>
          </table></div>
          @if (rows().length > shown()) { <div class="no-print more"><button type="button" class="btn" (click)="shown.set(shown() + 30)">Show more</button></div> }
        } @else { <p class="empty">Nothing matches these filters.</p> }
      </section>
    </div>
  `,
  styles: `
    .bar { display: flex; flex-wrap: wrap; gap: 10px; padding: 16px 20px; border-bottom: 1px solid var(--line); align-items: center; }
    .bar select { width: auto; flex: 0 1 auto; font-size: 15px; }
    .count { padding: 12px 20px; }
    .more { padding: 14px 20px; border-top: 1px solid var(--line); }
    td { font-size: 14px; } .locked { display: inline-flex; padding: 0 16px; } .sr { position: absolute; clip-path: inset(50%); width: 1px; height: 1px; overflow: hidden; }
    .sent { min-width: 132px; }
    .ref { max-width: 150px; }
    th, td { padding-left: 9px; padding-right: 9px; }
    .bar .searchbox { flex: 1 1 220px; }
    @media (max-width: 1400px) { .nowrap { white-space: normal; } }
    @media (min-width: 721px) and (max-width: 1180px) { .opt { display: none; } }
    @media (max-width: 720px) { .ref { max-width: none; } .nowrap { white-space: normal; } }
  `,
})
export class Traffic {
  protected readonly store = inject(Store);
  protected readonly exporter = inject(Exporter);
  private readonly book = inject(Workbook);
  protected readonly statuses = [['', 'All'], ['OPEN', 'Open'], ['CLOSED', 'Closed']] as const;
  protected readonly ranges: [Range, string][] = [['ALL', 'All dates'], ['TODAY', 'Today'], ['YESTERDAY', 'Yesterday'], ['WEEK', 'Last 7 days']];
  protected readonly text = signal('');
  protected readonly status = signal<TrafficFilter['status']>('');
  protected readonly range = signal<Range>('ALL');
  protected readonly purpose = signal<TrafficFilter['purpose']>('');
  protected readonly depot = signal('');
  protected readonly shown = signal(PAGE);
  protected readonly day = ukDay;
  protected readonly weekday = ukWeekday;

  protected readonly filter = computed<TrafficFilter>(() => {
    const back = (days: number) => ukDay(new Date(Date.parse(this.store.clock()) - days * 86_400_000).toISOString());
    const dates = { ALL: {}, TODAY: { from: back(0) }, YESTERDAY: { from: back(1), to: back(1) }, WEEK: { from: back(6) } }[this.range()];
    return { text: this.text(), status: this.status(), purpose: this.purpose(), depot: this.depot(), ...dates };
  });
  protected readonly filtered = computed(() => !!(this.text() || this.status() || this.purpose() || this.depot()) || this.range() !== 'ALL');
  protected readonly rows = computed(() => this.store.records().traffic(this.filter()));
  protected readonly page = computed(() => this.rows().slice(0, this.shown()));

  protected clear() {
    this.text.set('');
    this.status.set('');
    this.purpose.set('');
    this.depot.set('');
    this.range.set('ALL');
  }
  /** The rows on screen, in the columns chosen on the Excel and PDF page. */
  protected excel(share = false) {
    const rows = this.rows();
    const t = table(this.store.site, rows, this.book.saveAs().columns, 'Register', 'Gatehouse register');
    return this.exporter.make('xlsx', [t], `gatehouse-register-${ukDay(this.store.clock())}`, `${share ? 'Shared' : 'Exported'} ${rows.length} ${rows.length === 1 ? 'entry' : 'entries'} from the register`, share);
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

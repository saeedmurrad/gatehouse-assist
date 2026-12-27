import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Cell, LAYOUT_NAMES, ParsedPlan, parseDelimited, parsePlan, toCsv, toTime } from '../../core/plan';
import { sampleSheets } from '../../core/seed';
import { dayLabel, span, ukDay } from '../../core/text';
import { PlanLoadView, PlanProgress } from '../../core/types';
import { Store } from '../store';
import { FORMAT } from '../ui/format';
import { Icon } from '../ui/icon';

const DAY = 86_400_000;

@Component({
  imports: [FormsModule, RouterLink, Icon, FORMAT],
  template: `
    <div class="stack">
      <header class="pagehead"><div><h1>Daily plan</h1><p>The hauliers' collection plans. Check a job reference before the lorry goes in.</p></div>
        <div class="row no-print">
          <button type="button" class="btn primary" (click)="show('upload')"><app-icon name="upload" />Upload a plan</button>
          <button type="button" class="btn" (click)="show('hand')"><app-icon name="plus" />Add a load by hand</button>
        </div></header>

      <section class="panel stack finder">
        <label for="ref" class="strong">Check a job reference</label>
        <div class="refbox"><app-icon name="search" [size]="22" />
          <input id="ref" class="ref" autocomplete="off" placeholder="Reference from the driver" [ngModel]="query()" (ngModelChange)="query.set($event)" /></div>
        @if (query().trim().length < 2) {
          <p class="muted small">Try {{ examples() }}. One reference can cover several drops, and the whole load is shown.</p>
        } @else if (results().length) {
          @for (l of results(); track l.id) {
            <article class="hit" [class.today]="l.day === today()">
              <div class="row between">
                <div class="row"><span class="refno">{{ l.reference }}</span>
                  <div><p class="strong">{{ l.haulier }}</p><p class="muted small">{{ day(l.day) }}{{ l.collect ? ', collect ' + l.collect : '' }}{{ l.mode ? ', ' + l.mode.toLowerCase() : '' }}, {{ l.pallets }} pallets</p></div></div>
                <span [class]="'badge ' + tones[l.progress]">{{ words[l.progress] }}</span>
              </div>
              @if (l.day === today()) { <p class="verdict ok"><app-icon name="circle-check" [size]="20" />On today's plan.{{ dueText(l) ? ' ' + dueText(l) + '.' : '' }}</p> }
              @else { <p class="verdict wait"><app-icon name="circle-alert" [size]="20" />On the plan for {{ day(l.day) }}, not today. Phone Dispatch before the lorry goes in.</p> }
              <div class="tablewrap"><table class="drops">
                <thead><tr><th>Going to</th><th>Pallets</th><th>Shipment</th>@if (hasBooking(l)) { <th>Booking</th><th>Loading</th> }</tr></thead>
                <tbody>@for (d of l.drops; track $index) {
                  <tr><td>{{ d.to }}</td><td class="num">{{ d.pallets ?? '' }}</td><td class="num">{{ d.shipment }}</td>@if (hasBooking(l)) { <td class="num">{{ d.booking }}</td><td>{{ d.loading }}</td> }</tr>
                }</tbody>
              </table></div>
              <div class="row no-print">
                @if (l.visit; as v) { <a class="btn" [routerLink]="['/visit', v.id]"><span class="plate">{{ v.registration }}</span>Open this visit</a> }
                @else if (l.day === today()) { <a class="btn primary" routerLink="/book-in" [queryParams]="{ company: l.haulier, reference: l.reference }"><app-icon name="log-in" />Sign in this collection</a> }
              </div>
            </article>
          }
        } @else {
          <div class="verdict stop"><app-icon name="circle-alert" [size]="20" /><span><b>{{ query().trim() }} is not on any uploaded plan.</b> Check the number with the driver. If it is right, phone Dispatch before the lorry goes in.</span></div>
        }
      </section>

      @if (panel() === 'upload') {
        <section class="panel stack" aria-label="Upload a plan">
          <div class="row between"><h2>Upload a plan</h2><button type="button" class="btn quiet sm" (click)="show('')">Close</button></div>
          <p class="muted">Takes an Excel (.xlsx) or CSV file. Two layouts are recognised from their headings: a load sheet with a Load ID column, and a depot day sheet with a Reference column. Nothing is saved until you press Save.</p>
          <div class="row">
            <label class="btn"><app-icon name="file-spreadsheet" />Choose a file<input type="file" accept=".xlsx,.csv,.tsv,.txt" aria-label="Plan file" (change)="pick($event)" /></label>
            <button type="button" class="btn quiet" (click)="pasting.set(!pasting())">Or paste rows copied from Excel</button>
          </div>
          @if (pasting()) {
            <label class="field"><span>Pasted rows, headings included</span><textarea rows="5" [ngModel]="pasted()" (ngModelChange)="pasted.set($event)"></textarea></label>
            <div><button type="button" class="btn" (click)="read(pasted(), 'Pasted rows')">Read these rows</button></div>
          }
          <p class="muted small">No file to hand? Download a sample and upload it:
            <button type="button" class="btn quiet sm" (click)="sample(0)"><app-icon name="download" [size]="15" />Sample load sheet</button>
            <button type="button" class="btn quiet sm" (click)="sample(1)"><app-icon name="download" [size]="15" />Sample depot day sheet</button></p>
          @if (problem()) { <p class="note stop" role="alert">{{ problem() }}</p> }
          @if (parsed(); as p) {
            <p class="note ok"><b>{{ layouts[p.layout!] }} read from {{ source() }}.</b> {{ p.loads.length }} {{ p.loads.length === 1 ? 'load' : 'loads' }} and {{ dropCount(p) }} delivery points found.</p>
            @if (p.warnings.length) { <div class="note wait"><b>Check these</b><ul>@for (w of p.warnings; track w) { <li>{{ w }}</li> }</ul></div> }
            <div class="tablewrap preview"><table>
              <thead><tr><th>Reference</th><th>Collect</th><th>Day</th><th>Going to</th><th>Pallets</th></tr></thead>
              <tbody>@for (l of p.loads.slice(0, 8); track $index) {
                <tr><td class="strong num">{{ l.reference || 'None yet' }}</td><td class="num">{{ l.collect }}</td><td>{{ day(l.day || planDay()) }}</td>
                  <td>@for (d of l.drops; track $index) { <span class="drop">{{ d.to }}</span> }</td><td class="num">{{ palletCount(l) }}</td></tr>
              }</tbody>
            </table></div>
            @if (p.loads.length > 8) { <p class="muted small">And {{ p.loads.length - 8 }} more.</p> }
            <div class="fields">
              <div class="field"><label for="haulier">Which haulier is this plan from?</label>
                <input id="haulier" list="hauliers" autocomplete="off" [ngModel]="haulier()" (ngModelChange)="haulier.set($event)" />
                <datalist id="hauliers">@for (c of store.site.companies; track c.name) { <option [value]="c.name | titlecase"></option> }</datalist></div>
              @if (p.days.length) {
                <div class="field"><span>Collection day</span><p class="fixed">From the sheet: {{ sheetDays(p) }}</p></div>
              } @else {
                <div class="field"><span>Collection day</span><div class="seg" role="group" aria-label="Collection day">
                  @for (o of [-1, 0, 1]; track o) { <button type="button" [class.on]="offset() === o" [attr.aria-pressed]="offset() === o" (click)="offset.set(o)">{{ ['Yesterday', 'Today', 'Tomorrow'][o + 1] }}</button> }
                </div></div>
              }
            </div>
            @if (replaces(); as old) { <p class="note wait">This replaces the plan for {{ old.haulier }} that {{ old.uploadedBy }} uploaded at {{ old.uploadedAt | ukTime }}.</p> }
            <div class="row"><button type="button" class="btn primary lg" (click)="save()"><app-icon name="check" />Save plan</button><button type="button" class="btn lg" (click)="show('')">Cancel</button></div>
          }
        </section>
      }
      @if (panel() === 'hand') {
        <form class="panel stack" aria-label="Add a load by hand" (ngSubmit)="add()">
          <div class="row between"><h2>Add a load by hand</h2><button type="button" class="btn quiet sm" (click)="show('')">Close</button></div>
          <p class="muted">For a plan that only reached the gatehouse on paper. It goes on the plan for {{ day(shown()) }}.</p>
          <div class="fields">
            <label class="field"><span>Haulier</span><input name="h" list="hauliers2" autocomplete="off" [ngModel]="hand().haulier" (ngModelChange)="patch({ haulier: $event })" /></label>
            <datalist id="hauliers2">@for (c of store.site.companies; track c.name) { <option [value]="c.name | titlecase"></option> }</datalist>
            <label class="field"><span>Job reference</span><input name="r" autocomplete="off" [ngModel]="hand().reference" (ngModelChange)="patch({ reference: $event })" /></label>
            <label class="field"><span>Collection time</span><input name="t" autocomplete="off" placeholder="14:30" [ngModel]="hand().collect" (ngModelChange)="patch({ collect: $event })" /></label>
            <label class="field"><span>Going to</span><input name="g" autocomplete="off" [ngModel]="hand().to" (ngModelChange)="patch({ to: $event })" /></label>
            <label class="field"><span>Pallets</span><input name="p" inputmode="numeric" autocomplete="off" [ngModel]="hand().pallets" (ngModelChange)="patch({ pallets: $event })" /></label>
          </div>
          @if (problem()) { <p class="note stop" role="alert">{{ problem() }}</p> }
          <div class="row"><button class="btn primary lg"><app-icon name="check" />Add to the plan</button></div>
        </form>
      }

      <div class="row between">
        <div class="seg" role="group" aria-label="Day">
          @for (d of days(); track d) { <button type="button" [class.on]="shown() === d" [attr.aria-pressed]="shown() === d" (click)="chosen.set(d)">{{ d === today() ? 'Today' : day(d) }}</button> }
        </div>
        @if (tally().loads) {
          <p class="tally"><span><b>{{ tally().loads }}</b> planned</span><span><b>{{ tally().collected }}</b> collected</span><span><b>{{ tally().here }}</b> here now</span><span><b>{{ tally().due }}</b> to come</span></p>
        }
      </div>

      @for (p of plans(); track p.plan.id) {
        <section class="panel flush">
          <div class="phead planhead">
            <div><h2>{{ p.plan.haulier }}</h2>
              <p class="muted small">{{ layouts[p.plan.layout] }}, {{ p.loads.length }} {{ p.loads.length === 1 ? 'load' : 'loads' }}. {{ p.plan.source }}, saved {{ p.plan.uploadedAt | ukTime }} by {{ p.plan.uploadedBy }}.</p></div>
            @if (store.role() === 'SUPERVISOR') { <button type="button" class="btn quiet sm no-print" (click)="remove(p.plan.id, p.plan.haulier)"><app-icon name="trash-2" [size]="15" />Remove</button> }
          </div>
          <div class="loads" role="table" [attr.aria-label]="'Plan for ' + p.plan.haulier">
            <div class="loadrow head" role="row"><span role="columnheader">Collect</span><span role="columnheader">Reference</span><span role="columnheader">Going to</span><span role="columnheader">Pallets</span><span role="columnheader">Status</span></div>
            @for (l of p.loads; track l.id) {
              <div class="loadrow" role="row" [class.done]="l.progress === 'COLLECTED'">
                <span role="cell" class="num time">{{ l.collect || 'No time' }}</span>
                <span role="cell"><button type="button" class="reflink" (click)="look(l.reference)">{{ l.reference || 'None yet' }}</button>@if (l.mode) { <small>{{ l.mode }}</small> }</span>
                <span role="cell" class="going">
                  @for (d of l.drops; track $index) {
                    <span><b>{{ d.to }}</b><small>{{ dropLine(d) }}</small></span>
                  }
                </span>
                <span role="cell" class="num"><b>{{ l.pallets }}</b><span class="unit"> pallets in all</span>@if (l.drops.length > 1) { <small>{{ l.drops.length }} drops</small> }</span>
                <span role="cell" class="state">
                  <span [class]="'badge ' + (late(l) ? 'wait' : tones[l.progress])">{{ late(l) ? 'Not arrived' : words[l.progress] }}</span>
                  @if (l.visit; as v) { <a class="plate" [routerLink]="['/visit', v.id]">{{ v.registration }}</a> }
                  @else if (dueText(l)) { <small>{{ dueText(l) }}</small> }
                </span>
              </div>
            }
          </div>
        </section>
      } @empty {
        <p class="panel empty">No plan has been uploaded for {{ shown() === today() ? 'today' : day(shown()) }} yet.</p>
      }
    </div>
  `,
  styles: `
    .finder { gap: 14px; }
    .refbox { position: relative; max-width: 560px; }
    .refbox .icon { position: absolute; left: 16px; top: 17px; color: var(--muted); }
    input.ref { min-height: 58px; padding-left: 50px; font-size: 22px; font-weight: 650; letter-spacing: 0.02em; border-width: 2px; border-color: var(--text); }
    input.ref::placeholder { font-weight: 400; font-size: 17px; letter-spacing: 0; }
    .hit { display: grid; gap: 12px; border: 1px solid var(--line-strong); border-radius: 12px; padding: 16px; }
    .hit.today { border-color: var(--ok-line); }
    .refno, .reflink { font: 700 22px/1.2 'Barlow Semi Condensed', sans-serif; letter-spacing: 0.03em; }
    .refno { border: 2px solid var(--text); border-radius: 6px; padding: 4px 12px; font-size: 26px; }
    .reflink { background: none; border: 0; padding: 0; color: var(--primary); cursor: pointer; text-align: left; }
    .reflink:hover { text-decoration: underline; }
    .verdict { display: flex; gap: 10px; align-items: flex-start; font-weight: 600; padding: 10px 12px; border-radius: 9px; }
    .verdict .icon { flex: none; margin-top: 1px; }
    .verdict.ok { color: var(--ok); background: var(--ok-soft); }
    .verdict.wait { color: var(--amber); background: var(--amber-soft); }
    .verdict.stop { color: var(--red); background: var(--red-soft); font-weight: 400; }
    .drops th, .drops td { padding: 7px 12px; } .drops th:first-child, .drops td:first-child { padding-left: 12px; }
    .drops { border: 1px solid var(--line); border-radius: 8px; border-collapse: separate; border-spacing: 0; overflow: hidden; }
    input[type='file'] { position: absolute; width: 1px; height: 1px; opacity: 0; min-height: 0; padding: 0; }
    label.btn:has(input:focus-visible) { outline: 3px solid var(--primary); outline-offset: 2px; }
    .preview { border: 1px solid var(--line); border-radius: 9px; }
    .drop + .drop::before { content: ', '; }
    .fixed { min-height: 44px; display: flex; align-items: center; }
    .tally { display: flex; flex-wrap: wrap; gap: 4px 6px; align-items: center; color: var(--muted); }
    .tally b { color: var(--text); font-size: 18px; } .tally span { white-space: nowrap; }
    .tally span + span { border-left: 1px solid var(--line-strong); padding-left: 14px; margin-left: 8px; }
    .planhead { padding-bottom: 14px; margin: 0; border-bottom: 1px solid var(--line); }
    .loadrow { display: grid; grid-template-columns: 76px 132px minmax(0, 1fr) 84px 190px; gap: 16px; padding: 12px 20px; border-bottom: 1px solid var(--line); align-items: start; }
    .loadrow:last-child { border-bottom: 0; }
    .loadrow.head { background: var(--sunken); font-size: 12.5px; font-weight: 600; color: var(--muted); padding-block: 9px; }
    .loadrow.done { background: color-mix(in srgb, var(--ok-soft) 45%, transparent); }
    .loadrow small { display: block; color: var(--muted); font-size: 13px; font-weight: 400; }
    .time { font-weight: 650; font-size: 16px; }
    .unit { display: none; }
    .going { display: grid; gap: 8px; }
    .state { display: flex; flex-wrap: wrap; gap: 6px 8px; align-items: center; }
    .state small { flex-basis: 100%; }
    @media (max-width: 760px) {
      .loadrow.head { display: none; }
      .loadrow { grid-template-columns: 64px minmax(0, 1fr); gap: 6px 12px; padding: 14px 16px; }
      .loadrow > :nth-child(n + 3) { grid-column: 2; }
      .refno { font-size: 22px; }
      .unit { display: inline; color: var(--muted); }
      .loadrow small { display: inline; } .loadrow .going small, .loadrow .state small { display: block; }
      .loadrow .num small::before { content: ', '; }
      .reflink + small { margin-left: 8px; }
      .tally span + span { padding-left: 10px; margin-left: 4px; }
    }
  `,
})
export class PlanPage {
  protected readonly store = inject(Store);
  protected readonly layouts = LAYOUT_NAMES;
  protected readonly day = dayLabel;
  protected readonly words: Record<PlanProgress, string> = { DUE: 'To come', AT_GATE: 'At the gate', ON_SITE: 'On site', COLLECTED: 'Collected', LEFT_WITHOUT: 'Left without it', NO_RECORD: 'No booking found' };
  protected readonly tones: Record<PlanProgress, string> = { DUE: '', AT_GATE: 'wait', ON_SITE: 'ok', COLLECTED: 'ok', LEFT_WITHOUT: 'stop', NO_RECORD: '' };

  protected readonly query = signal('');
  protected readonly panel = signal<'' | 'upload' | 'hand'>('');
  protected readonly chosen = signal('');
  protected readonly problem = signal('');
  protected readonly pasting = signal(false);
  protected readonly pasted = signal('');
  protected readonly parsed = signal<ParsedPlan | null>(null);
  protected readonly source = signal('');
  protected readonly haulier = signal('');
  protected readonly offset = signal(0);
  protected readonly hand = signal({ haulier: '', reference: '', collect: '', to: '', pallets: '' });

  protected readonly today = computed(() => ukDay(this.store.clock()));
  protected readonly days = computed(() => [...new Set([this.today(), ...this.store.records().planDays()])].sort().reverse());
  protected readonly shown = computed(() => (this.days().includes(this.chosen()) ? this.chosen() : this.today()));
  protected readonly plans = computed(() => this.store.records().plans(this.shown()));
  protected readonly tally = computed(() => this.store.records().planSummary(this.shown()));
  protected readonly results = computed(() => this.store.records().findReference(this.query()));
  protected readonly examples = computed(() => {
    const refs = this.store.records().plans(this.today()).map((p) => p.loads.find((l) => l.drops.length > 1 && l.reference)?.reference ?? p.loads[0]?.reference).filter(Boolean);
    return refs.length ? refs.join(' or ') : 'a reference once a plan is uploaded';
  });
  protected readonly planDay = computed(() => ukDay(new Date(Date.parse(this.store.clock()) + this.offset() * DAY).toISOString()));
  protected readonly replaces = computed(() => {
    const p = this.parsed();
    const name = this.haulier().trim().toLowerCase();
    if (!p || !name) return null;
    const days = p.days.length ? p.days : [this.planDay()];
    return days.flatMap((d) => this.store.records().plans(d)).map((x) => x.plan).find((x) => x.haulier.toLowerCase() === name) ?? null;
  });

  protected show(panel: '' | 'upload' | 'hand') {
    this.panel.set(this.panel() === panel ? '' : panel);
    this.problem.set('');
    this.parsed.set(null);
    this.pasting.set(false);
  }
  protected look(reference: string) {
    this.query.set(reference);
    scrollTo({ top: 0, behavior: 'smooth' });
  }
  protected hasBooking = (l: PlanLoadView) => l.drops.some((d) => d.booking || d.loading);
  protected late = (l: PlanLoadView) => l.progress === 'DUE' && l.dueIn !== null && l.dueIn < -this.store.site.earlyMinutes;
  protected dueText(l: PlanLoadView) {
    if (l.progress !== 'DUE' || l.dueIn === null) return '';
    return l.dueIn >= 0 ? `Due in ${span(l.dueIn)}` : `Was due ${span(l.dueIn)} ago`;
  }
  protected dropLine(d: PlanLoadView['drops'][number]) {
    return [d.pallets === null ? '' : `${d.pallets} pallets`, d.shipment && `shipment ${d.shipment}`, d.booking && `booking ${d.booking}`, d.loading && d.loading !== 'N/A' ? d.loading.toLowerCase() : '']
      .filter(Boolean).join(', ');
  }
  protected dropCount = (p: ParsedPlan) => p.loads.reduce((n, l) => n + l.drops.length, 0);
  protected palletCount = (l: ParsedPlan['loads'][number]) => l.drops.reduce((n, d) => n + (d.pallets ?? 0), 0);
  protected sheetDays = (p: ParsedPlan) => p.days.map((d) => `${dayLabel(d)} (${p.loads.filter((l) => l.day === d).length})`).join(', ');
  protected patch(change: Partial<ReturnType<typeof this.hand>>) {
    this.hand.update((h) => ({ ...h, ...change }));
  }

  protected async pick(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.problem.set('');
    this.parsed.set(null);
    try {
      if (/\.xlsx$/i.test(file.name)) {
        const { default: readExcelFile } = await import('read-excel-file/web-worker');
        const sheets = await readExcelFile(file);
        const rows = sheets.map((s) => s.data as Cell[][]);
        this.use(rows.find((r) => parsePlan(r).layout) ?? rows[0] ?? [], file.name);
      } else if (/\.(csv|tsv|txt)$/i.test(file.name)) {
        this.read(await file.text(), file.name);
      } else {
        this.problem.set('That file type cannot be read here. Save the plan from Excel as .xlsx or .csv, or add the loads by hand.');
      }
    } catch {
      this.problem.set('That file could not be opened. Nothing was saved. Try saving it again from Excel as .xlsx or .csv.');
    }
  }
  protected read(text: string, source: string) {
    this.problem.set('');
    this.use(parseDelimited(text), source);
  }
  private use(rows: Cell[][], source: string) {
    const p = parsePlan(rows);
    if (!p.layout || !p.loads.length) {
      this.parsed.set(null);
      return this.problem.set(p.layout ? 'The headings were found, but there are no loads under them. Nothing was saved.' : `${p.warnings[0]} Nothing was saved.`);
    }
    this.source.set(source);
    this.offset.set(0);
    // The haulier who last sent this layout is the likeliest sender, and the officer can change it.
    const before = this.store.records().planDays().flatMap((d) => this.store.records().plans(d)).find((x) => x.plan.layout === p.layout);
    this.haulier.set(before?.plan.haulier ?? '');
    this.parsed.set(p);
  }
  protected save() {
    const p = this.parsed()!;
    const r = this.store.run((c) => c.importPlan({ haulier: this.haulier(), day: this.planDay(), layout: p.layout!, source: this.source(), loads: p.loads }));
    if (!r.ok) return this.problem.set(r.error);
    this.chosen.set(r.value.at(-1)!.day);
    this.show('');
    this.store.say(`Plan saved: ${p.loads.length} ${p.loads.length === 1 ? 'load' : 'loads'}`);
  }
  protected add() {
    const h = this.hand();
    if (!h.to.trim()) return this.problem.set('Enter where the load is going.');
    if (h.collect.trim() && !toTime(h.collect)) return this.problem.set('Enter the collection time like 14:30, or leave it empty.');
    const pallets = h.pallets.trim() === '' ? null : Number(h.pallets);
    if (pallets !== null && !Number.isFinite(pallets)) return this.problem.set('Enter the pallets as a number, or leave it empty.');
    const r = this.store.run((c) =>
      c.addPlanLoad(h.haulier, this.shown(), {
        reference: h.reference, day: this.shown(), collect: toTime(h.collect), depart: '', mode: '', customer: '', from: '', temperature: '',
        drops: [{ to: h.to.trim(), pallets, shipment: '', booking: '', loading: '' }],
      }),
    );
    if (!r.ok) return this.problem.set(r.error);
    this.hand.set({ haulier: h.haulier, reference: '', collect: '', to: '', pallets: '' });
    this.problem.set('');
    this.store.say(`Load ${r.value.reference} added to the plan`);
  }
  protected remove(planId: string, haulier: string) {
    if (!confirm(`Remove the plan for ${haulier}? Bookings already made are kept.`)) return;
    const r = this.store.run((c) => c.removePlan(planId));
    this.store.say(r.ok ? 'Plan removed' : r.error);
  }
  protected sample(index: number) {
    const plan = this.store.site.plans[index];
    const sheet = sampleSheets(this.store.site, plan, new Date()).at(-1)!;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([toCsv(sheet.rows)], { type: 'text/csv' }));
    link.download = plan.layout === 'LOAD_SHEET' ? 'sample-load-sheet.csv' : 'sample-depot-day-sheet.csv';
    link.click();
    URL.revokeObjectURL(link.href);
  }
}

import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { byRadio, reach } from '../../core/engine';
import { bayGuide } from '../../core/guide';
import { placeFor } from '../../core/places';
import { BayGuideRow, Purpose } from '../../core/types';
import { Store } from '../store';
import { FORMAT } from '../ui/format';
import { Icon } from '../ui/icon';
import { YardMap } from '../ui/yard-map';

const GROUPS: { kind: BayGuideRow['kind']; title: string; hint: string }[] = [
  { kind: 'BAY', title: 'Goes straight there', hint: 'The rule names the place.' },
  { kind: 'CALL', title: 'Phone or radio first', hint: 'A person names the place each time. The driver waits at the gatehouse.' },
  { kind: 'OPEN', title: 'Not settled yet', hint: 'Nobody has confirmed where these go, so nothing is suggested.' },
];

@Component({
  imports: [FormsModule, RouterLink, Icon, YardMap, FORMAT],
  template: `
    <div class="stack">
      <header class="pagehead"><div><h1>Bay guide</h1><p>Where each kind of load reports. It is made from the same rules Sign in uses, so the sign and the booking always agree.</p></div></header>
      <div class="row">
        <div class="searchbox"><app-icon name="search" /><input type="search" aria-label="What is on the lorry?" placeholder="What is on the lorry?" autocomplete="off" [ngModel]="query()" (ngModelChange)="query.set($event)" /></div>
        <div class="seg" role="group" aria-label="Collecting or delivering">
          @for (o of ways; track o[0]) { <button type="button" [class.on]="way() === o[0]" [attr.aria-pressed]="way() === o[0]" (click)="way.set(o[0])">{{ o[1] }}</button> }
        </div>
      </div>

      <div class="split">
        <div class="stack">
          @for (g of groups(); track g.kind) {
            <section class="panel flush">
              <div class="ghead"><h2>{{ g.title }}</h2><p class="muted small">{{ g.hint }}</p></div>
              @for (r of g.rows; track r.ruleId) {
                <button type="button" class="line" [class.on]="chosen()?.ruleId === r.ruleId" [attr.aria-pressed]="chosen()?.ruleId === r.ruleId" (click)="pick.set(r.ruleId)">
                  <span class="ico"><app-icon [name]="r.icon" [size]="22" /></span>
                  <span class="what"><b>{{ r.title }}</b>
                    <small>{{ r.purpose ? (r.purpose | words) : 'Collecting or delivering' }}{{ r.who ? ', ' + r.who : '' }}</small>
                    @if (chosen()?.ruleId === r.ruleId) { <span class="why">{{ r.note }}</span> }
                  </span>
                  @switch (r.kind) {
                    @case ('BAY') { <span class="sign"><b>{{ head(r.sendTo) }}</b>@if (tail(r.sendTo)) { <small>{{ tail(r.sendTo) }}</small> }</span> }
                    @case ('CALL') { <span class="sign call"><b><app-icon [name]="byRadio(store.site, r.sendTo) ? 'radio' : 'phone'" [size]="16" />{{ reach(store.site, r.sendTo) }}</b>@if (r.either.length) { <small class="strong">{{ r.either.join(' or ') }}</small> } @if (r.place) { <small>fallback {{ r.place }}</small> }</span> }
                    @default { <span class="sign open"><b>Not settled</b><small>{{ reach(store.site, r.sendTo) }}</small></span> }
                  }
                </button>
              }
            </section>
          } @empty { <p class="panel empty">Nothing in the guide matches. Try the Rulebook, or phone the office.</p> }
        </div>

        <aside class="panel flush where" aria-label="On the yard plan">
          <div class="mapwrap fit flat"><app-yard-map [plain]="true" [visits]="open()" [route]="chosen()?.place ?? ''" [still]="true" /></div>
          @if (chosen(); as r) {
            <div class="stack tight" style="padding: 18px 20px 20px">
              <p class="small muted">{{ r.title }}</p>
              @switch (r.kind) {
                @case ('BAY') { <p class="sendto">Send to {{ r.sendTo }}</p> }
                @case ('CALL') { <p class="sendto">Keep the driver here. {{ reach(store.site, r.sendTo) }}</p> }
                @default { <p class="sendto">Not settled. {{ reach(store.site, r.sendTo) }}</p> }
              }
              <p class="muted">{{ r.note }}</p>
              @if (r.place) {
                @if (r.kind === 'CALL') { <p class="note wait">The dotted line is the fallback only. Use it after {{ store.site.calls.attempts }} unanswered radio calls, never before.</p> }
                @for (v of there(); track v.id) {
                  <p class="row inuse"><span class="plate">{{ v.registration }}</span><span>{{ v.company }} is {{ v.status === 'ON_SITE' ? 'there now' : 'booked for it, still at the gate' }}.</span></p>
                } @empty { <p class="muted small">No vehicle is booked to {{ r.place }} at the moment.</p> }
              }
              <div><a class="btn" routerLink="/rulebook"><app-icon name="book-open" [size]="16" />What to say, in the Rulebook</a></div>
            </div>
          }
        </aside>
      </div>
    </div>
  `,
  styles: `
    .flat { border-radius: 0; }
    .ghead { padding: 16px 20px 12px; border-bottom: 1px solid var(--line); }
    .ghead h2 { font-size: 17px; }
    .line { display: grid; grid-template-columns: 44px minmax(0, 1fr) auto; gap: 14px; align-items: center; width: 100%; padding: 12px 20px; background: none; border: 0; border-bottom: 1px solid var(--line); color: inherit; font: inherit; text-align: left; cursor: pointer; }
    .line:last-child { border-bottom: 0; border-radius: 0 0 14px 14px; }
    .line:hover { background: var(--sunken); }
    .line.on { background: var(--primary-soft, var(--sunken)); box-shadow: inset 3px 0 0 var(--primary); }
    .ico { display: grid; place-items: center; width: 44px; height: 44px; border-radius: 11px; background: var(--sunken); border: 1px solid var(--line); }
    .what { display: grid; gap: 1px; min-width: 0; }
    .what b { font-size: 16px; }
    .what small { color: var(--muted); font-size: 13.5px; }
    .why { margin-top: 6px; font-size: 14.5px; }
    .sign { display: grid; justify-items: end; gap: 3px; text-align: right; }
    .sign b { font: 700 21px/1 'Barlow Semi Condensed', sans-serif; letter-spacing: 0.04em; text-transform: uppercase; white-space: nowrap; padding: 8px 12px 7px; border-radius: 7px; background: #171b22; color: #fff; }
    .sign small { color: var(--muted); font-size: 13px; }
    .sign.call b { display: inline-flex; align-items: center; gap: 7px; background: var(--amber-soft); color: var(--amber); border: 1px solid var(--amber-line); font-size: 18px; text-transform: none; letter-spacing: 0.01em; }
    .sign.open b { background: none; color: var(--muted); border: 1px dashed var(--line-strong); font-size: 18px; text-transform: none; letter-spacing: 0.01em; }
    .where { position: sticky; top: 16px; align-self: start; }
    .inuse { gap: 10px; }
    @media (max-width: 560px) {
      .line { grid-template-columns: 40px minmax(0, 1fr); padding: 12px 16px; }
      .ico { width: 40px; height: 40px; }
      .sign { grid-column: 2; display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; text-align: left; }
      .sign b { font-size: 19px; } .sign.call b, .sign.open b { font-size: 16px; }
    }
  `,
})
export class BayGuide {
  protected readonly reach = reach;
  protected readonly byRadio = byRadio;
  protected readonly store = inject(Store);
  protected readonly ways: ['' | Purpose, string][] = [['', 'All'], ['DELIVERING', 'Delivering'], ['COLLECTING', 'Collecting']];
  protected readonly query = signal('');
  protected readonly way = signal<'' | Purpose>('');
  protected readonly pick = signal('');
  private readonly all = bayGuide(this.store.site);

  protected readonly rows = computed(() => {
    const words = this.query().trim().toLowerCase().split(/\s+/).filter(Boolean);
    return this.all.filter((r) => {
      const text = [r.title, r.who, r.sendTo, ...r.either, r.note, r.purpose ?? ''].join(' ').toLowerCase();
      return (!this.way() || !r.purpose || r.purpose === this.way()) && words.every((w) => text.includes(w));
    });
  });
  protected readonly groups = computed(() => GROUPS.map((g) => ({ ...g, rows: this.rows().filter((r) => r.kind === g.kind) })).filter((g) => g.rows.length));
  /** The line the officer selected, or the first one on show. */
  protected readonly chosen = computed(() => this.rows().find((r) => r.ruleId === this.pick()) ?? this.groups()[0]?.rows[0]);
  protected readonly open = computed(() => this.store.records().openVisits());
  /** Vehicles booked to the selected place, so the officer can see whether it is in use. */
  protected readonly there = computed(() => {
    const place = this.chosen()?.place;
    return place ? this.open().filter((v) => v.activities.some((a) => a.reportingPoint && placeFor(this.store.site, a.reportingPoint)?.name === place)) : [];
  });

  protected head = (sendTo: string) => sendTo.split(', ')[0];
  protected tail = (sendTo: string) => sendTo.split(', ').slice(1).join(', ');
}

import { Component, computed, ElementRef, inject, input, linkedSignal, model, output, untracked, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { split } from '../../core/suggest';
import { listed, span, ukDate } from '../../core/text';
import { PlanLoadView, Purpose, VehicleType, VisitView } from '../../core/types';
import { Store } from '../store';
import { Icon } from './icon';
import { Lorry } from './vehicle';

export interface Offer {
  id: string;
  /** The plate, or the job reference for a load that has no vehicle yet. */
  name: string;
  plate: boolean;
  company: string;
  vehicle: VehicleType;
  detail: string;
  side: string;
  small: string;
  late?: boolean;
  /** Gate passes to take back, shown when there is more than one. */
  passes?: number;
  visit?: VisitView;
  load?: PlanLoadView;
}
const low = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);
let nextId = 0;

/** A plate box that offers likely vehicles before anything is typed, and narrows them with every letter. */
@Component({
  selector: 'app-plate-search',
  imports: [FormsModule, Icon, Lorry],
  template: `
    <form [class]="way() === 'IN' ? 'in' : 'out'" (ngSubmit)="submit()">
      <div class="box">
        <input #box class="reg" name="plate" role="combobox" aria-autocomplete="list" autocomplete="off" autocapitalize="characters" spellcheck="false" [attr.aria-label]="label()" [placeholder]="hint()"
          [attr.aria-expanded]="open() && offers().length > 0" [attr.aria-controls]="id" [attr.aria-activedescendant]="active() >= 0 ? id + active() : null"
          [ngModel]="text()" (ngModelChange)="text.set($event)" (keydown.arrowdown)="step($event, 1)" (keydown.arrowup)="step($event, -1)" (keydown.escape)="text.set('')" />
        @if (button()) { <button class="btn go">{{ button() }}<app-icon name="arrow-right" /></button> }
      </div>
      @if (open()) {
        @if (offers().length) { <p class="head">{{ heading() }}</p> }
        <ul role="listbox" [id]="id" [attr.aria-label]="heading()" [class.wide]="wide()">
          @for (o of offers(); track o.id; let i = $index) {
            <li role="option" [id]="id + i" [attr.aria-selected]="active() === i" [class.on]="active() === i" (pointermove)="point($event, i)" (click)="chosen.emit(o)">
              <app-lorry [type]="o.vehicle" [company]="o.company" />
              <span class="words"><span class="top"><span [class]="o.plate ? 'plate' : 'ref'">@let p = parts(o.name); {{ p[0] }}@if (p[1]) {<mark>{{ p[1] }}</mark>}{{ p[2] }}</span><b>{{ o.company }}</b>@if ((o.passes ?? 0) > 1) { <span class="two"><app-icon name="ticket" [size]="14" />{{ o.passes }} passes</span> }</span><span class="detail">{{ o.detail }}</span></span>
              <span class="side"><b>{{ o.side }}</b><small [class.late]="o.late">{{ o.small }}</small></span>
            </li>
          }
        </ul>
        @if (!offers().length) { <p class="none">{{ none() }}</p> }
      }
    </form>
  `,
  styles: `
    form { display: grid; gap: 10px; } .in { --tone: var(--primary); --soft: var(--primary-soft); } .out { --tone: var(--out); --soft: var(--out-soft); }
    .box { display: flex; gap: 10px; } .box .reg { flex: 1 1 0; max-width: none; min-height: 58px; font-size: 27px; }
    .go { min-height: 58px; font-size: 17px; border-radius: 14px; color: var(--on-primary); background: var(--tone); border-color: var(--tone); } .go:hover { filter: brightness(1.12); border-color: var(--tone); }
    .head { font-size: 13px; font-weight: 600; color: var(--muted); margin-top: 2px; }
    ul { list-style: none; margin: 0 -8px; padding: 0; display: grid; } ul.wide { gap: 10px; margin: 0; grid-template-columns: repeat(auto-fill, minmax(min(100%, 440px), 1fr)); } .wide li { border: 1px solid var(--line); background: var(--surface); padding: 12px 14px; box-shadow: var(--shadow); }
    li { display: flex; align-items: center; gap: 12px; padding: 7px 8px; border-radius: 12px; cursor: pointer; }
    li.on { background: var(--soft); } .wide li.on { border-color: var(--tone); }
    .words { flex: 1; display: grid; gap: 2px; line-height: 1.3; } .top { display: flex; gap: 9px; align-items: center; } .top > span { flex: none; } .top b { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .ref { font-weight: 700; font-variant-numeric: tabular-nums; border: 1.5px solid var(--line-strong); border-radius: 6px; padding: 0 7px; line-height: 1.45; white-space: nowrap; }
    mark { background: none; color: inherit; box-shadow: inset 0 -3px 0 var(--tone); }
    .two { display: inline-flex; align-items: center; gap: 5px; border-radius: 99px; padding: 0 9px; background: var(--out); color: var(--on-primary); font-size: 12.5px; font-weight: 700; line-height: 22px; white-space: nowrap; }
    .detail { color: var(--muted); font-size: 13.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .side { text-align: right; display: grid; line-height: 1.3; flex: none; } .side b { font-weight: 650; } .side small { color: var(--muted); font-size: 13px; font-variant-numeric: tabular-nums; } .side .late { color: var(--amber); font-weight: 600; }
    .none { padding: 12px 14px; border-radius: 12px; background: var(--sunken); color: var(--muted); }
    @media (max-width: 480px) { .box .reg { font-size: 23px; } .go { padding-inline: 13px; } li app-lorry { width: 46px; } li { gap: 9px; } }
  `,
})
export class PlateSearch {
  readonly way = input.required<'IN' | 'OUT'>();
  readonly label = input.required<string>();
  readonly hint = input('AB12 CDE');
  readonly button = input('');
  readonly max = input(4);
  readonly wide = input(false);
  /** False hides the suggestions, once one has been taken. */
  readonly open = input(true);
  readonly text = model('');
  readonly chosen = output<Offer>();
  /** Enter, or the button, with no suggestion picked. */
  readonly typed = output<string>();

  protected readonly store = inject(Store);
  protected readonly id = `offers${nextId++}-`;
  private readonly box = viewChild.required<ElementRef<HTMLInputElement>>('box');
  protected parts = (name: string) => split(name, this.text());
  /** True when nothing matches and the offers are only plates that look like what was typed. */
  protected readonly guess = computed(() => this.way() === 'OUT' && !!this.text().trim() && !this.store.records().leaving(this.text()).length);
  protected readonly offers = computed<Offer[]>(() => (this.way() === 'OUT' ? this.leaving() : this.arriving()).slice(0, this.max()));
  /** Signing out picks one of the vehicles that are here, so the best match is ready for Enter. A new arrival may match nothing. */
  protected readonly active = linkedSignal<string, number>({ source: this.text, computation: (t) => (this.way() === 'OUT' && t.trim() && !untracked(this.guess) ? 0 : -1) });
  protected readonly heading = computed(() => {
    if (this.guess() && this.offers().length) return 'No exact match. Is it one of these? The plate may have been typed wrong at sign in';
    if (this.way() === 'OUT') return this.text().trim() ? 'On site and matching' : 'On site now, longest here first';
    return this.text().trim() ? 'Been before, or on today\'s plan' : 'Due next on today\'s plan';
  });
  protected readonly none = computed(() => {
    const [here] = this.store.records().openWithExactly(this.text());
    if (here?.status === 'AT_GATE') return `${here.registration} is at the gate and has not gone in. Confirm its entry or cancel the visit from Home.`;
    if (here && this.way() === 'IN') return `${here.registration} is already on site. If it has another job, carry on and add it to the same visit.`;
    if (this.way() === 'OUT') return this.text().trim() ? 'No vehicle on site matches. Try fewer letters, the haulier or the bay.' : 'No vehicles are on site.';
    return this.text().trim() ? 'Not seen before. Carry on and sign it in as new.' : 'Nothing else is due today.';
  });

  private leaving(): Offer[] {
    const core = this.store.records();
    return (this.guess() ? core.closeTo(this.text()) : core.leaving(this.text())).map(({ visit, place }) => ({
      id: visit.id, name: visit.registration, plate: true, company: visit.company, vehicle: visit.vehicle, visit, detail: listed(visit.activities.map((a, i) => (i ? low(this.doing(a.purpose, a.goods)) : this.doing(a.purpose, a.goods)))),
      side: place?.name ?? 'No bay', small: core.elapsed(visit), late: core.isLongStay(visit), passes: core.passesDue(visit).length,
    }));
  }
  private arriving(): Offer[] {
    const { due, seen } = this.store.records().arriving(this.text());
    const loads = due.map((load): Offer => ({
      id: load.id, name: load.reference, plate: false, company: load.haulier, vehicle: 'ARTIC', load, detail: `Collecting for ${listed(load.drops.map((d) => d.to))}`,
      side: load.collect || 'No time', small: load.dueIn === null ? '' : load.dueIn < 0 ? `${span(load.dueIn)} late` : `in ${span(load.dueIn)}`, late: load.dueIn !== null && load.dueIn < -this.store.site.earlyMinutes,
    }));
    const before = seen.map(({ visit, times }): Offer => ({
      id: visit.id, name: visit.registration, plate: true, company: visit.company, vehicle: visit.vehicle, visit, detail: `Last time: ${low(this.doing(visit.activities[0].purpose, visit.activities[0].goods))}`,
      side: times === 1 ? 'Been once' : `Been ${times} times`, small: ukDate(visit.arrivedAt).slice(0, 6),
    }));
    return [...before, ...loads];
  }
  private doing = (purpose: Purpose, goods: string) => `${purpose === 'COLLECTING' ? 'Collecting' : 'Delivering'} ${this.store.load(goods)}`;
  /** A list that changes under a resting mouse must not change what Enter picks, so only a real movement counts. */
  protected point(e: PointerEvent, i: number) {
    if (e.movementX || e.movementY) this.active.set(i);
  }
  protected step(e: Event, by: number) {
    e.preventDefault();
    const n = this.offers().length;
    if (n) this.active.update((i) => (i + by + n + (i < 0 && by < 0 ? 1 : 0)) % n);
  }
  protected submit() {
    const pick = this.open() ? this.offers()[this.active()] : undefined;
    if (pick) this.chosen.emit(pick);
    else this.typed.emit(this.text().trim());
  }
  focus() {
    this.box().nativeElement.focus();
  }
}

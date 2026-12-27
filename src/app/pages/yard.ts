import { Component, computed, effect, ElementRef, inject, input, signal, untracked, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Gatehouse } from '../../core/gatehouse';
import { stageOf } from '../../core/jobs';
import { usualLoads } from '../../core/guide';
import { whereIs } from '../../core/places';
import { BayState, VisitView } from '../../core/types';
import { Store } from '../store';
import { FORMAT } from '../ui/format';
import { Icon } from '../ui/icon';
import { Tips } from '../ui/tips';
import { YardMap } from '../ui/yard-map';

const NAMES = { FREE: 'Free', ALLOCATED: 'Allocated', IN_USE: 'In use', CLASH: 'Two vehicles' };

/** Which vehicle is in which bay, and who has been given what. Bays are allocated, moved and freed here. */
@Component({
  imports: [FormsModule, RouterLink, Icon, Tips, YardMap, FORMAT],
  template: `
    <div class="stack" #screen>
      <header class="pagehead">
        <div><h1>Live bays</h1><p>Who is in each bay, who is on the way to it, and what is free.</p></div>
        <div class="row">
          <ul class="tally" aria-label="Bays now">
            <li class="FREE"><b>{{ count('FREE') }}</b> free</li><li class="ALLOCATED"><b>{{ count('ALLOCATED') }}</b> allocated</li><li class="IN_USE"><b>{{ count('IN_USE') }}</b> in use</li>
            @if (count('CLASH')) { <li class="CLASH"><b>{{ count('CLASH') }}</b> with two vehicles</li> }
          </ul>
          @if (canFill) { <button type="button" class="btn sm" (click)="fill()"><app-icon name="maximize" [size]="15" />Full screen</button> }
        </div>
      </header>

      <div class="live">
        <section class="panel flush" aria-label="Site plan">
          <div class="mapwrap flat"><app-yard-map [visits]="open()" [selectable]="true" [chosen]="place()" [focus]="visitId()" (pick)="choose($event)" (pickPlace)="pickBay($event)" /></div>
          <p class="caption"><span class="key FREE"></span>Free<span class="key ALLOCATED"></span>Allocated, vehicle still at the gate<span class="key IN_USE"></span>In use</p>
        </section>

        <aside class="panel stack desk" aria-label="Allocate a bay">
          @if (visit(); as v) {
            <div class="row between"><h2>{{ onward() ? 'Its next bay' : at() ? 'Move this vehicle' : 'Give this vehicle a bay' }}</h2><button type="button" class="btn quiet sm" (click)="clear()"><app-icon name="x" [size]="15" />Close</button></div>
            <div class="who-is">
              <a class="plate lg" [routerLink]="['/visit', v.id]">{{ v.registration }}</a>
              <p><b>{{ v.company }}</b><br /><span class="muted">{{ at() ? (v.status === 'ON_SITE' ? 'In ' : 'Allocated ') + at()!.place.name + (onward() ? ', empty' : '') : v.status === 'ON_SITE' ? 'On site, no bay yet' : 'At the gate, no bay yet' }}. Here {{ store.records().elapsed(v) }}.</span></p>
            </div>
            @if (error()) { <p class="note stop" role="alert">{{ error() }}</p> }
            <form class="stack" (ngSubmit)="save(v)">
              @if (entries().length > 1) {
                <label class="field"><span>For which job?</span><select name="entry" [ngModel]="activityId()" (ngModelChange)="activityId.set($event)">
                  @for (a of entries(); track a.id) { <option [value]="a.id">{{ a.purpose | words }} {{ store.load(a.goods) }}{{ a.reportingPoint ? ', ' + a.reportingPoint : '' }}</option> }</select></label>
              }
              <label class="field"><span>{{ at() && !onward() ? 'Move it to' : 'Send it to' }}</span>
                <select name="place" [ngModel]="place()" (ngModelChange)="place.set($event)"><option value="">Choose here or on the plan</option>
                  @for (b of board(); track b.place.name) { <option [value]="b.place.name">{{ b.place.name }}, {{ names[b.status].toLowerCase() }}{{ b.uses.length ? ' (' + regs(b) + ')' : '' }}</option> }</select>
              </label>
              @if (taken(); as b) {
                <div class="note stop stack tight" role="alert"><p><b>{{ b.place.name }} is {{ b.status === 'ALLOCATED' ? 'allocated to' : 'in use by' }} {{ regs(b) }}.</b> Choose another bay unless you were told to share it.</p>
                  <label class="field"><span>Why are both going there?</span><input name="share" autocomplete="off" [ngModel]="share()" (ngModelChange)="share.set($event)" /></label></div>
              }
              <div class="field"><label for="told">Who gave the bay?</label><input id="told" name="told" autocomplete="off" [ngModel]="told()" (ngModelChange)="told.set($event)" />
                <div class="chips">@for (t of store.site.bayGivers; track t) { <button type="button" class="chip" [class.on]="told() === t" (click)="told.set(t)">{{ t }}</button> }</div></div>
              @if (needsReason()) { <label class="field"><span>{{ at() ? 'Why is it moving?' : 'Why not its usual place?' }}</span><input name="reason" autocomplete="off" [ngModel]="reason()" (ngModelChange)="reason.set($event)" /></label> }
              @if (later()) { <p class="note"><b>This plans its next bay.</b> The lorry stays in {{ at()?.place?.name ?? 'the queue' }} until you mark it as empty.</p> }
              <button class="btn primary lg wide"><app-icon [name]="at() ? 'route' : 'check'" />{{ place() ? (later() ? 'Plan ' : onward() ? 'Send to ' : at() ? 'Move to ' : 'Allocate ') + place() : at() ? 'Move vehicle' : 'Allocate bay' }}</button>
            </form>
            <div class="row more">
              @if (v.status === 'AT_GATE' && at()) {
                @if (now()?.status === 'BOOKED') { <button type="button" class="btn dark" (click)="run(enter(v), v.registration + ' has gone in')"><app-icon name="log-in" [size]="16" />Vehicle has gone in</button> }
                <button type="button" class="btn" (click)="taking.set(!taking())"><app-icon name="undo-2" [size]="16" />Take the bay back</button>
              }
              @if (taking()) { <form class="stack tight back" (ngSubmit)="takeBack(v)"><label class="field"><span>Why is the bay being taken back?</span><input name="why" autocomplete="off" [ngModel]="why()" (ngModelChange)="why.set($event)" /></label><button class="btn danger">Take back {{ at()!.place.name }}</button></form> }
              @if (v.status === 'ON_SITE') {
                @if (at()?.place?.single) { <button type="button" class="btn" (click)="freeUp()"><app-icon name="undo-2" [size]="16" />Free this bay</button> }
                <a class="btn" routerLink="/book-out" [queryParams]="{ visit: v.id }"><app-icon name="log-out" [size]="16" />Sign out</a>
              }
            </div>
          } @else {
            <h2>{{ place() ? place() + ' is free' : 'Waiting for a bay' }}</h2>
            @if (place()) { <p class="muted">Choose the vehicle to send there.</p> }
            @for (v of waiting(); track v.id) {
              <button type="button" class="wait-row" (click)="choose(v.id)"><span class="plate">{{ v.registration }}</span><span class="grow"><b>{{ v.company }}</b><br /><span class="muted small">{{ job(v).purpose | words }} {{ store.load(job(v).goods) }}{{ v.status === 'ON_SITE' ? ', empty now' : '' }}, here {{ store.records().elapsed(v) }}</span></span><app-icon name="chevron-right" [size]="16" /></button>
            } @empty { <p class="note ok"><b>Nobody is waiting for a bay.</b> Select a vehicle on the plan to move it.</p> }
            @if (place() && placed().length) {
              <label class="field"><span>Or move one that is already here</span><select [ngModel]="''" (ngModelChange)="choose($event)"><option value="">Choose a vehicle</option>@for (v of placed(); track v.id) { <option [value]="v.id">{{ v.registration }}, {{ v.company }}</option> }</select></label>
            }
            <app-tips at="BAYS" />
          }
        </aside>
      </div>

      <section class="stack tight" aria-labelledby="board">
        <h2 id="board">Every bay</h2>
        @for (g of groups(); track g.title) {
          <h3 class="sub">{{ g.title }}</h3>
          <div class="board" [class.free]="g.free">
          @for (b of g.bays; track b.place.name) {
            <button type="button" class="tile" [class]="b.status" [class.on]="place() === b.place.name" (click)="pickBay(b.place.name)">
              <span class="row between"><b class="name">{{ b.place.name }}</b><span class="state">{{ !b.place.single && b.status === 'IN_USE' ? b.uses.length + ' here' : names[b.status] }}</span></span>
              @for (u of b.uses; track u.visit.id) {
                <span class="use"><span class="plate">{{ u.visit.registration }}</span><span class="num muted small">{{ u.state === 'IN_USE' ? 'since' : 'given' }} {{ u.since | ukTime }}</span></span>
                <span class="small co">{{ u.visit.company }}, {{ u.activity.purpose === 'COLLECTING' ? 'collecting' : 'delivering' }} {{ store.load(u.activity.goods) }}</span>
              }
              @for (n of b.next; track n.id) { <span class="small then"><app-icon name="arrow-right" [size]="13" />Next: {{ n.registration }}, once it is empty</span> }
              @if (!b.uses.length && !b.next.length) { @if (usual.get(b.place.name); as load) { <span class="muted small">Usually: {{ load }}</span> } }
            </button>
          }
          </div>
        }
      </section>
      <p class="muted small">Each vehicle is shown where it was sent. It is not tracked, so record every move. In this demo the plan updates in every window on this computer. The live system would share it with every screen on site.</p>
    </div>
  `,
  styles: `
    :host(:fullscreen), .stack:fullscreen { background: var(--bg); padding: 28px; overflow: auto; }
    .live { display: grid; grid-template-columns: minmax(0, 1fr) 360px; gap: 20px; align-items: start; }
    .flat { border-radius: 0; }
    .caption { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; padding: 12px 20px; font-size: 13px; color: var(--muted); }
    .key { width: 16px; height: 12px; border-radius: 3px; border: 1.5px solid #2fae6b; background: #3ddc8433; } .key:not(:first-child) { margin-left: 12px; }
    .key.ALLOCATED { border: 1.5px dashed #2b62b8; background: #2b62b826; } .key.IN_USE { border-color: #5b6470; background: #5b647055; }
    .tally { list-style: none; display: flex; flex-wrap: wrap; gap: 6px; margin: 0; padding: 0; }
    .tally li { display: flex; align-items: baseline; gap: 5px; padding: 4px 12px; border-radius: 99px; background: var(--surface); border: 1px solid var(--line); font-size: 13.5px; font-weight: 550; }
    .tally b { font-size: 17px; font-variant-numeric: tabular-nums; }
    .tally .FREE b { color: var(--ok); } .tally .ALLOCATED b { color: var(--violet); } .tally .CLASH { background: var(--red-soft); border-color: var(--red-line); color: var(--red); }
    .desk { gap: 16px; } .who-is { display: grid; gap: 8px; justify-items: start; }
    .wide, .back { width: 100%; } .more { border-top: 1px solid var(--line); padding-top: 14px; } .more:empty { display: none; }
    .wait-row { display: flex; gap: 12px; align-items: center; width: 100%; text-align: left; font: inherit; color: inherit; background: var(--sunken); border: 1px solid var(--line); border-radius: 10px; padding: 11px 12px; cursor: pointer; }
    .wait-row:hover { border-color: var(--primary); } .grow { flex: 1; line-height: 1.35; }
    .board { display: grid; grid-template-columns: repeat(auto-fill, minmax(214px, 1fr)); gap: 12px; }
    .sub { font-size: 14px; color: var(--muted); margin-top: 6px; }
    .board.free { grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 10px; align-items: start; } .board.free .tile { min-height: 0; padding: 9px 12px; }
    .tile { display: grid; gap: 6px; align-content: start; min-height: 104px; text-align: left; font: inherit; color: inherit; background: var(--surface); border: 1px solid var(--line); border-top: 4px solid var(--ok); border-radius: 10px; padding: 12px 14px; cursor: pointer; box-shadow: var(--shadow); }
    .tile:hover, .tile.on { box-shadow: 0 0 0 2px var(--primary); }
    .name { font-size: 16px; } .state { font-size: 12.5px; font-weight: 650; color: var(--ok); }
    .then { display: inline-flex; gap: 5px; align-items: center; color: var(--violet); font-weight: 600; line-height: 1.35; }
    .use { display: flex; justify-content: space-between; align-items: center; gap: 8px; } .co { line-height: 1.35; }
    .tile.ALLOCATED { border-top: 4px dashed var(--violet); } .tile.ALLOCATED .state { color: var(--violet); }
    .tile.IN_USE { border-top-color: var(--line-strong); } .tile.IN_USE .state { color: var(--muted); }
    .tile.CLASH { border-top-color: var(--alarm); background: var(--red-soft); } .tile.CLASH .state { color: var(--red); }
    @media (max-width: 1400px) { .live { grid-template-columns: minmax(0, 1fr) 300px; } }
    @media (max-width: 1100px) { .live { grid-template-columns: minmax(0, 1fr); } }
    @media (max-width: 720px) { .board, .board.free { grid-template-columns: repeat(2, minmax(0, 1fr)); } .use { display: grid; justify-content: start; } }
  `,
})
export class YardPage {
  /** From the address, when opened from a visit or Home. */
  readonly visitParam = input<string>(undefined, { alias: 'visit' });
  protected readonly store = inject(Store);
  protected readonly names = NAMES;
  protected readonly usual = new Map(this.store.site.places.map((p) => [p.name, usualLoads(this.store.site, p.name)]));
  private readonly screen = viewChild.required<ElementRef<HTMLElement>>('screen');
  protected readonly canFill = !!document.fullscreenEnabled;

  protected readonly visitId = signal('');
  protected readonly activityId = signal('');
  protected readonly place = signal('');
  protected readonly told = signal('');
  protected readonly reason = signal('');
  protected readonly share = signal('');
  protected readonly taking = signal(false);
  protected readonly why = signal('');
  protected readonly error = signal('');

  protected readonly open = computed(() => this.store.records().openVisits());
  protected readonly board = computed(() => this.store.records().bayBoard());
  /** Bays with a vehicle first, then the free ones as a short list, so 42 bays stay easy to read. */
  protected readonly groups = computed(() => {
    const free = (b: BayState) => b.status === 'FREE';
    return [
      { title: 'In use or allocated', free: false, bays: this.board().filter((b) => !free(b)) },
      { title: 'Free', free: true, bays: this.board().filter(free) },
    ].filter((g) => g.bays.length);
  });
  protected readonly waiting = computed(() => this.store.records().awaitingBay());
  protected readonly placed = computed(() => this.open().filter((v) => !this.waiting().some((w) => w.id === v.id)));
  protected readonly visit = computed(() => this.open().find((v) => v.id === this.visitId()));
  protected readonly entries = computed(() => this.visit()?.activities.filter((a) => a.status === 'AWAITING' || a.status === 'BOOKED') ?? []);
  protected readonly now = computed(() => (this.visit() ? stageOf(this.visit()!).now : undefined));
  /** Finished at one bay and waiting to be sent to the next. */
  protected readonly onward = computed(() => !!this.at()?.activity.doneAt && this.activityId() === this.now()?.id);
  protected job = (v: VisitView) => stageOf(v).now ?? v.activities[0];
  /** True when the job in hand comes after the one the vehicle is on. */
  protected readonly later = computed(() => {
    const a = this.entries().find((x) => x.id === this.activityId());
    return !!a && !a.sentAt && !a.doneAt && a.id !== this.now()?.id;
  });
  protected readonly at = computed(() => (this.visit() ? whereIs(this.store.site, this.visit()!) : undefined));
  /** The chosen bay, when somebody else already has it. */
  protected readonly taken = computed(() => {
    const b = this.board().find((x) => x.place.name === this.place());
    return b?.place.single && b.uses.some((u) => u.visit.id !== this.visitId()) ? { ...b, uses: b.uses.filter((u) => u.visit.id !== this.visitId()) } : undefined;
  });
  protected readonly needsReason = computed(() => {
    const entry = this.entries().find((a) => a.id === this.activityId());
    return !!entry && (!!entry.reportingPoint || entry.snapshot.evaluation.fields.reportingPoint.kind === 'SUGGESTED');
  });

  constructor() {
    effect(() => {
      const id = this.visitParam();
      if (id) untracked(() => this.choose(id));
    });
  }
  protected count = (status: BayState['status']) => this.board().filter((b) => b.place.single && b.status === status).length;
  protected regs = (b: BayState) => b.uses.map((u) => u.visit.registration).join(' and ');
  protected enter = (v: VisitView) => (c: Gatehouse) => c.confirmEntry(v.id, v.rowVersion);

  protected choose(id: string) {
    const keep = this.visit() ? '' : this.place();
    this.clear();
    this.visitId.set(id);
    this.place.set(keep);
    const at = this.at();
    // An empty lorry needs its next bay. Otherwise the job it is on is the one to move.
    const now = this.now();
    this.activityId.set((now && !now.sentAt ? now : (at?.activity ?? this.entries()[0]))?.id ?? '');
  }
  protected pickBay(name: string) {
    this.error.set('');
    const b = this.board().find((x) => x.place.name === name)!;
    // With a vehicle in hand, the bay is where it goes. Otherwise an occupied bay opens the vehicle that is in it.
    if (this.visit() || !b.uses.length) this.place.set(this.place() === name ? '' : name);
    else this.choose(b.uses[0].visit.id);
    if (!this.visit() && b.uses.length) this.place.set('');
  }
  protected clear() {
    for (const s of [this.visitId, this.activityId, this.place, this.told, this.reason, this.share, this.why, this.error]) s.set('');
    this.taking.set(false);
  }
  protected freeUp() {
    this.activityId.set(this.at()!.activity.id);
    this.place.set('Holding area');
    this.reason.set('Bay needed');
  }
  protected takeBack(v: VisitView) {
    this.run((c) => c.withdrawBay(this.at()!.activity.id, v.rowVersion, this.why()), `Bay taken back from ${v.registration}`);
  }
  protected save(v: VisitView) {
    if (!this.place()) return this.error.set('Choose a bay, here or on the plan.');
    const [moving, later] = [!!this.at(), this.later()];
    const to = this.place();
    this.run((c) => c.allocateBay({ activityId: this.activityId(), rowVersion: v.rowVersion, place: to, toldBy: this.told(), reason: this.reason(), shareReason: this.share() }),
      later ? `${to} planned for ${v.registration}` : moving ? `${v.registration} moved to ${to}` : `${to} allocated to ${v.registration}`);
  }
  protected run(work: (c: Gatehouse) => VisitView, done: string) {
    const r = this.store.run(work);
    if (!r.ok) return this.error.set(r.error);
    this.store.say(done);
    // A vehicle still at the gate stays selected, because the next step is to send it in.
    if (r.value.status === 'AT_GATE') this.choose(r.value.id);
    else this.clear();
  }
  protected fill() {
    if (document.fullscreenElement) document.exitFullscreen();
    else this.screen().nativeElement.requestFullscreen();
  }
}

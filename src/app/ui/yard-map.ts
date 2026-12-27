import { afterRenderEffect, Component, computed, ElementRef, inject, input, output, signal, viewChild } from '@angular/core';
import { Drive, driveTo, Pose, STEP, TURN } from '../../core/drive';
import { placeFor, usesOf, whereIs } from '../../core/places';
import { Place, VehicleType, VisitView } from '../../core/types';
import { Store } from '../store';
import { livery } from './vehicle';

const LENGTH: Record<VehicleType, number> = { ARTIC: 60, RIGID: 44, VAN: 26, OTHER: 26 };
const SAY = { FREE: 'free', ALLOCATED: 'allocated to', IN_USE: 'in use by', CLASH: 'given to more than one vehicle:' };

interface Spot {
  visit: VisitView;
  x: number;
  y: number;
  turn: number;
  labelX: number;
  labelY: number;
  labelWidth: number;
  waiting: boolean;
  where: string;
  doing: string;
  destination?: Place;
  leaving?: boolean;
}
interface Pad {
  place: Place;
  status: 'FREE' | 'ALLOCATED' | 'IN_USE' | 'CLASH';
  label: string;
  /** Where the vehicle will stand once it goes in. */
  ghost?: { x: number; y: number; turn: number; length: number; registration: string; tagX: number; tagY: number; width: number };
}

/** A plan of the site. It shows where each vehicle was sent, which is not a tracked position. */
@Component({
  selector: 'app-yard-map',
  template: `
    <div class="frame" [class.paper]="paper()" [class.plain]="plain()">
      <svg #svg [attr.viewBox]="'0 ' + top + ' ' + yard.width + ' ' + yard.height" role="group" aria-label="Site plan">
        @for (shape of yard.shapes; track $index) { <path [attr.class]="shape.kind" [attr.d]="shape.d" /> }

        @for (b of pads(); track b.place.name) {
          <g class="pad" [attr.data-status]="b.status" [class.area]="!b.place.single" [class.chosen]="chosen() === b.place.name" [class.selectable]="selectable()"
            [attr.role]="selectable() ? 'button' : null" [attr.tabindex]="selectable() ? 0 : null" [attr.aria-label]="selectable() ? b.label : null" [attr.aria-pressed]="selectable() ? chosen() === b.place.name : null"
            (click)="selectable() && pickPlace.emit(b.place.name)" (keydown.enter)="selectable() && pickPlace.emit(b.place.name)" (keydown.space)="space($event, b.place.name)">
            <rect [attr.x]="b.place.pad![0] + 1.5" [attr.y]="b.place.pad![1] + 1" [attr.width]="b.place.pad![2] - 3" [attr.height]="b.place.pad![3] - 2" rx="3" />
          </g>
        }
        @for (l of yard.labels; track $index) {
          <text [attr.class]="l.kind + 'text'" [attr.x]="plain() ? (l.shortX ?? l.x) : l.x" [attr.y]="l.y">{{ plain() ? (l.short ?? l.text) : l.text }}</text>
        }
        <path class="barrier" [class.shut]="closed()" [attr.d]="yard.barrier" />

        @if (path(); as p) {
          <polyline class="route" [attr.points]="p.points" />
          <circle class="pin" [attr.cx]="p.end[0]" [attr.cy]="p.end[1]" [attr.r]="plain() ? 11 : 7" />
        }

        @if (!paper()) {
          @for (b of pads(); track b.place.name) {
            @if (b.ghost; as g) {
              <g class="ghost">
                <rect [attr.transform]="'translate(' + g.x + ' ' + g.y + ') rotate(' + g.turn + ')'" y="-8" [attr.width]="g.length" height="16" rx="3" />
                @if (!plain()) { <rect class="gtag" [attr.x]="g.tagX - g.width / 2" [attr.y]="g.tagY - 8" [attr.width]="g.width" height="16" rx="3" /><text [attr.x]="g.tagX" [attr.y]="g.tagY + 4.2">{{ g.registration }}</text> }
              </g>
            }
          }
        }
        @for (s of drawn(); track s.visit.id) {
          <g class="vehicle" [style.--paint]="paper() ? null : paint(s.visit.company)" [attr.data-visit]="s.visit.id" [class.waiting]="s.waiting" [class.on]="active() === s.visit.id" [class.dim]="!!focus() && focus() !== s.visit.id"
            [attr.tabindex]="still() ? null : 0" [attr.role]="still() ? null : 'link'" [attr.aria-label]="still() ? null : s.visit.registration + ', ' + s.visit.company + ', ' + s.where"
            (pointerenter)="hover.set(s.visit.id)" (pointerleave)="hover.set('')" (focus)="hover.set(s.visit.id)" (blur)="hover.set('')" (click)="pick.emit(s.visit.id)" (keydown.enter)="pick.emit(s.visit.id)">
            <g class="body-of" [attr.transform]="'translate(' + s.x + ' ' + s.y + ') rotate(' + s.turn + ')'">
              @switch (s.visit.vehicle) {
                @case ('ARTIC') { <rect class="cast" x="3" y="-5" width="60" height="16" rx="2" /><rect class="body" y="-8" width="44" height="16" rx="1.5" /><rect class="cab" x="46" y="-7" width="14" height="14" rx="3" /><rect class="glass" x="54" y="-5.5" width="3" height="11" rx="1" /> }
                @case ('RIGID') { <rect class="cast" x="3" y="-5" width="44" height="16" rx="2" /><rect class="body" y="-8" width="30" height="16" rx="1.5" /><rect class="cab" x="32" y="-7" width="12" height="14" rx="3" /><rect class="glass" x="39" y="-5.5" width="3" height="11" rx="1" /> }
                @default { <rect class="cast" x="3" y="-4" width="26" height="13" rx="3" /><rect class="cab" y="-6.5" width="26" height="13" rx="3.5" /><rect class="glass" x="18" y="-5" width="3.5" height="10" rx="1" /> }
              }
            </g>
            @if (!plain()) {
              <g class="tag-of" [attr.transform]="'translate(' + s.labelX + ' ' + s.labelY + ')'">
                <rect class="tag" [attr.x]="-s.labelWidth / 2" y="-8.5" [attr.width]="s.labelWidth" height="17" rx="3" />
                <text class="regtext" y="4.3">{{ s.visit.registration }}</text>
              </g>
            }
          </g>
        }
      </svg>
      @if (tip(); as s) {
        <div class="tip" [style.left.%]="(s.labelX / yard.width) * 100" [style.top.%]="((s.y - top) / yard.height) * 100" [class.low]="s.y < 150" [class.edge]="s.labelX > yard.width * 0.8">
          <b>{{ s.visit.company }}</b><span>{{ s.doing }}</span><span>{{ s.where }}</span><span>Here {{ store.records().elapsed(s.visit) }}</span>
        </div>
      }
    </div>
  `,
  styles: `
    :host { display: block; }
    .frame { position: relative; --t: #e9ebe4; --v: #bcd8a4; --rd: #d3d8d0; --roof: #fffdf6; --shade: #5d6f5e; --mark: #7f8d8259; --text: #55665b; --cab: #2f7d5b; --free: #2f9b5b; --given: #2b62b8; --used: #3a4a41; --wall: #d3d8c8; --baytext: #23352b; --edge: #1b2a2266; --way: #d3437a; }
    :host-context([data-theme='dark']) .frame:not(.paper) { --t: #1f2925; --v: #17251c; --rd: #26312c; --roof: #37463f; --shade: #0a100d; --mark: #ffffff3d; --text: #aebcb3; --cab: #6fcf97; --free: #3ddc84; --given: #94bcff; --used: #dfe8e2; --wall: #ffffff1f; --baytext: #eaf2ec; --edge: #0000; --way: #ffd12e; }
    svg { display: block; width: 100%; height: auto; border-radius: inherit; }
    .verge { fill: var(--v); } .tarmac { fill: var(--t); } .road { fill: var(--rd); }
    .grass { fill: var(--v); } .tree { fill: #7fae6d; stroke: #6a9a5a; } :host-context([data-theme='dark']) .tree { fill: #2b4a35; stroke: #365c42; }
    .fence { fill: none; stroke: var(--mark); stroke-width: 1.5; stroke-dasharray: 1 5; stroke-linecap: round; }
    .kerb { fill: none; stroke: var(--mark); stroke-width: 1.5; }
    .lane { fill: none; stroke: var(--mark); stroke-width: 1.5; stroke-dasharray: 10 12; }
    .marking { fill: none; stroke: var(--mark); stroke-width: 1.5; }
    .pad { outline: none; }
    .pad rect { fill: var(--free); fill-opacity: 0.16; stroke: var(--free); stroke-opacity: 0.6; stroke-width: 1.5; transition: fill 0.4s, stroke 0.4s; }
    .pad[data-status='ALLOCATED'] rect { fill: var(--given); stroke: var(--given); stroke-opacity: 1; stroke-dasharray: 5 4; }
    .pad[data-status='IN_USE'] rect { fill: var(--used); fill-opacity: 0.1; stroke: var(--used); }
    .pad[data-status='CLASH'] rect { fill: #e5483a; fill-opacity: 0.25; stroke: #e5483a; stroke-opacity: 1; stroke-width: 2.5; }
    .pad.area[data-status='FREE'] rect { fill: none; stroke: var(--mark); }
    .pad.selectable { cursor: pointer; } .pad.selectable:hover rect { fill-opacity: 0.35; stroke-opacity: 1; }
    .pad.selectable:focus-visible rect { stroke: var(--baytext); stroke-opacity: 1; stroke-width: 3; }
    .pad.chosen rect { stroke: var(--way); stroke-opacity: 1; stroke-width: 3.5; stroke-dasharray: none; fill: var(--way); fill-opacity: 0.18; }
    .ghost { pointer-events: none; }
    .ghost rect { fill: var(--given); fill-opacity: 0.12; stroke: var(--given); stroke-width: 1.5; stroke-dasharray: 4 3; }
    .ghost .gtag { fill: var(--roof); fill-opacity: 1; stroke-dasharray: none; } .ghost text { fill: var(--given); font: 700 12px 'Barlow Semi Condensed', sans-serif; }
    .ghost + .ghost { opacity: 1; }
    .shadow { fill: var(--shade); opacity: 0.22; } .roof { fill: var(--roof); stroke: var(--wall); }
    .ridge { fill: none; stroke: var(--wall); stroke-width: 1; }
    .shutter { fill: #8fa396; }
    text { font-family: inherit; text-anchor: middle; }
    .baytext { fill: var(--baytext); font-size: 12.5px; font-weight: 700; }
    .zonetext { fill: var(--text); font-size: 13px; font-weight: 600; }
    .groundtext { fill: var(--text); font-size: 11.5px; opacity: 0.85; }
    .barrier { stroke: #2f9b5b; stroke-width: 5; stroke-linecap: round; }
    .barrier.shut { stroke: #e5483a; }
    .route { fill: none; stroke: var(--way); stroke-width: 3.5; stroke-linecap: round; stroke-linejoin: round; stroke-dasharray: 1 9; }
    .pin { fill: var(--way); stroke: var(--t); stroke-width: 3; }
    .vehicle { cursor: pointer; outline: none; transition: opacity 0.15s; }
    .vehicle:not([tabindex]) { cursor: default; }
    .vehicle.dim { opacity: 0.35; }
    .cast { fill: #000; opacity: 0.18; } .body { fill: #fff; stroke: var(--edge); } .cab { fill: var(--paint, var(--cab)); } .glass { fill: #0d1014; opacity: 0.55; }
    .waiting .cab { fill: #ffab1a; }
    .tag { fill: #ffd12e; stroke: #0003; } .regtext { fill: #111; font: 700 12px 'Barlow Semi Condensed', sans-serif; letter-spacing: 0.02em; }
    .plain .route { stroke-width: 6; stroke-dasharray: 1 13; } .plain .zonetext, .plain .groundtext { display: none; } .plain .baytext { font-size: 17px; }
    .vehicle.on .tag, .vehicle:focus-visible .tag { stroke: var(--baytext); stroke-width: 2.5; }
    .tip { --across: -50%; position: absolute; width: max-content; transform: translate(var(--across), calc(-100% - 22px)); background: #fff; color: #101418; border-radius: 8px; padding: 9px 12px; font-size: 13px; line-height: 1.4; display: grid; white-space: nowrap; pointer-events: none; box-shadow: 0 8px 24px #0006; z-index: 2; }
    .tip.low { transform: translate(var(--across), 34px); } .tip.edge { --across: -85%; }
    .tip span { color: #4d5562; }
    .paper { --t: #fff; --v: #fff; --rd: #f1f2f4; --roof: #e3e6ea; --shade: #fff; --mark: #0003; --text: #333; --cab: #111; --wall: #0002; --baytext: #111; --way: #111; } .paper .grass, .paper .tree { display: none; }
    .paper .fence { stroke: #0005; } .paper .baytext { fill: #111; } .paper .shutter { fill: #555; } .paper .ridge { stroke: #0002; }
    .paper .route { stroke: #111; } .paper .pin { fill: #111; stroke: #fff; } .paper .barrier { stroke: #111; } .paper .kerb { stroke: #0003; }
    @media (prefers-reduced-motion: no-preference) {
      .route { animation: travel 1.2s linear infinite; }
      @keyframes travel { to { stroke-dashoffset: -20; } }
    }
    .paper .pad rect { fill: none; stroke: #0004; stroke-dasharray: none; } .paper .baytext { fill: #111; }
    @media print { .route { animation: none; } }
  `,
})
export class YardMap {
  readonly visits = input<VisitView[]>([]);
  /** Draws the way in to this reporting point. */
  readonly route = input('');
  /** Keeps one vehicle lit and fades the rest. */
  readonly focus = input('');
  readonly still = input(false);
  /** For small plans: hides the registrations and thickens the route. */
  readonly plain = input(false);
  readonly paper = input(false);
  /** Lets a bay or an area be chosen on the plan. */
  readonly selectable = input(false);
  readonly chosen = input('');
  readonly pick = output<string>();
  readonly pickPlace = output<string>();

  protected readonly paint = livery;
  protected readonly store = inject(Store);
  protected readonly yard = this.store.site.yard;
  protected readonly top = this.yard.top ?? 0;
  protected readonly hover = signal('');
  protected readonly closed = computed(() => !!this.store.records().activeIncident());
  protected readonly active = computed(() => this.hover() || this.focus());
  private readonly svg = viewChild.required<ElementRef<SVGSVGElement>>('svg');

  protected readonly spots = computed<Spot[]>(() => {
    const { site } = this.store;
    const taken = new Map<string, number>();
    let queue = 0;
    let unplaced = 0;
    return [...this.visits()].sort((a, b) => a.arrivedAt.localeCompare(b.arrivedAt)).map((visit) => {
      const live = visit.activities.filter((a) => a.status === 'AWAITING' || a.status === 'BOOKED');
      const at = whereIs(site, visit);
      const destination = at?.place;
      const length = LENGTH[visit.vehicle];
      const { gateQueue: g, unplaced: u } = this.yard;
      let x: number, y: number, heading: Place['heading'], where: string;
      if (visit.status === 'AT_GATE') {
        const [dx, dy] = STEP[g.heading];
        const n = queue++ * g.step + length;
        [x, y, heading, where] = [g.x - dx * n, g.y - dy * n, g.heading, destination ? `At the gate, going to ${destination.name}` : 'At the gate, route not confirmed'];
      } else if (destination) {
        const n = taken.get(destination.name) ?? 0;
        taken.set(destination.name, n + 1);
        const [dx, dy] = STEP[destination.heading];
        [x, y, heading, where] = [destination.x + dx * n * (length + 10), destination.y + dy * n * (length + 10), destination.heading, `Sent to ${destination.name}`];
      } else {
        const [dx, dy] = STEP[u.heading];
        const n = unplaced++ * u.step;
        [x, y, heading, where] = [u.x + dx * n, u.y + dy * n, u.heading, 'On site, not on the plan'];
      }
      const [dx, dy] = STEP[heading];
      const first = at?.activity ?? live[0] ?? visit.activities[0];
      return {
        visit, x, y, turn: TURN[heading], destination, where,
        labelX: dy ? x : x + (dx * length) / 2,
        labelY: dy ? y + dy * (length + 14) : y < 300 ? y + 20 : y - 20,
        labelWidth: visit.registration.length * 5.7 + 4,
        waiting: live.some((a) => a.status === 'AWAITING'),
        doing: `${first.purpose === 'COLLECTING' ? 'Collecting' : 'Delivering'} ${this.store.load(first.goods)}${first.doneAt ? ', empty now' : live.some((a) => !a.sentAt && !a.doneAt) ? ', then collecting' : ''}`,
      };
    });
  });
  /** The marked ground of every place, painted by who has been given it. */
  protected readonly pads = computed<Pad[]>(() =>
    this.store.site.places.filter((p) => p.pad).map((place) => {
      const uses = this.paper() ? [] : usesOf(this.store.site, this.visits(), place.name);
      const status = !uses.length ? 'FREE' : place.single && uses.length > 1 ? 'CLASH' : uses.some((u) => u.state === 'IN_USE') ? 'IN_USE' : 'ALLOCATED';
      const [dx, dy] = STEP[place.heading];
      const booked = uses.find((u) => u.state === 'ALLOCATED');
      const length = booked ? LENGTH[booked.visit.vehicle] : 0;
      const shift = uses.filter((u) => u.state === 'IN_USE').length * (length + 10);
      const [x, y] = [place.x + dx * shift, place.y + dy * shift];
      return {
        place, status, label: `${place.name}, ${SAY[status]}${uses.length ? ' ' + uses.map((u) => u.visit.registration).join(' and ') : ''}`,
        ghost: booked && {
          x, y, turn: TURN[place.heading], length, registration: booked.visit.registration, width: booked.visit.registration.length * 5.7 + 4,
          tagX: dy ? x : x + (dx * length) / 2, tagY: dy ? y + dy * (length + 14) : y < 300 ? y + 20 : y - 20,
        },
      };
    }),
  );
  /** Vehicles that have just left, kept until they have been drawn driving away. */
  private readonly leaving = signal<Spot[]>([]);
  protected readonly drawn = computed(() => [...this.spots(), ...this.leaving().filter((l) => !this.spots().some((s) => s.visit.id === l.visit.id))]);
  private before: Map<string, Spot> | undefined;
  private readonly running = new Map<string, number>();

  constructor() {
    // When an instruction changes, the vehicle is drawn driving to its new place. Nothing is tracked.
    afterRenderEffect(() => {
      const spots = this.spots();
      const old = this.before;
      this.before = new Map(spots.map((s) => [s.visit.id, s]));
      if (!old || this.paper() || document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const { site } = this.store;
      const { gateQueue: g, entrance } = this.yard;
      for (const s of spots) {
        const from = old.get(s.visit.id);
        const length = LENGTH[s.visit.vehicle];
        if (from && Math.hypot(from.x - s.x, from.y - s.y) < 1) continue;
        // A new arrival comes in from the edge of the plan.
        const start: Pose = from ?? { x: entrance[0][0] + length + 10, y: g.y, turn: TURN[g.heading] };
        if (!from && s.visit.status !== 'AT_GATE') continue;
        this.play(s, driveTo(site, start, length, { place: s.visit.status === 'AT_GATE' ? undefined : s.destination, end: s }));
      }
      const gone = [...old.values()].filter((o) => !spots.some((s) => s.visit.id === o.visit.id) && o.visit.status === 'ON_SITE');
      if (gone.length) {
        this.leaving.update((l) => [...l, ...gone]);
        for (const o of gone) requestAnimationFrame(() => this.play(o, driveTo(site, o, LENGTH[o.visit.vehicle], 'EXIT'), true));
      }
    });
  }
  private play(spot: Spot, drive: Drive | undefined, away = false) {
    const id = spot.visit.id;
    const done = () => away && this.leaving.update((l) => l.filter((x) => x.visit.id !== id));
    const group = this.svg().nativeElement.querySelector(`[data-visit="${id}"]`);
    if (!drive || !group) return done();
    const body = group.querySelector('.body-of')!;
    const tag = group.querySelector('.tag-of');
    const half = LENGTH[spot.visit.vehicle] / 2;
    const turn = (this.running.get(id) ?? 0) + 1;
    this.running.set(id, turn);
    let began = 0;
    const frame = (now: number) => {
      // A newer move takes over from this one.
      if (this.running.get(id) !== turn || !group.isConnected) return;
      began ||= now;
      const t = Math.min(1, (now - began) / drive.ms);
      const p = drive.at(t);
      const rad = (p.turn * Math.PI) / 180;
      body.setAttribute('transform', `translate(${p.x} ${p.y}) rotate(${p.turn})`);
      const settle = away ? 0 : Math.max(0, (t - 0.88) / 0.12);
      const [mx, my] = [p.x + Math.cos(rad) * half, p.y + Math.sin(rad) * half - 22];
      tag?.setAttribute('transform', `translate(${mx + (spot.labelX - mx) * settle} ${my + (spot.labelY - my) * settle})`);
      if (t < 1) requestAnimationFrame(frame);
      else done();
    };
    frame(performance.now());
  }

  protected readonly tip = computed(() => (this.still() ? undefined : this.spots().find((s) => s.visit.id === this.hover())));
  protected readonly path = computed(() => {
    const place = placeFor(this.store.site, this.route()) ?? this.spots().find((s) => s.visit.id === this.active())?.destination;
    if (!place) return undefined;
    const points = [...this.yard.entrance, ...place.route];
    return { points: points.map((p) => p.join(',')).join(' '), end: points.at(-1)! };
  });
  protected space(e: Event, place: string) {
    if (!this.selectable()) return;
    e.preventDefault();
    this.pickPlace.emit(place);
  }
}
